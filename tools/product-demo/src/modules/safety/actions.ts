import {
  activePerson,
  allChannelIds,
  can,
  platform,
  scopeIds,
  type AccessData,
  type Entry,
  type Permission,
} from "../../shared/scenario/admin-access-model";
import { workspace } from "../voices/access";
import type { Workspace } from "../voices/types";
import {
  banStatus,
  conflict,
  decide,
  hitHistory,
  durations,
  expiry,
  sameViewer,
  type Incoming,
} from "./inbound";
import {
  categories,
  type Ban,
  type BanSource,
  type Category,
  type OrgWord,
  type Rule,
  type SafetyData,
} from "./data";
import {
  canonicalRule,
  inspectRules,
  orgError,
  ruleError,
  ruleKey,
  type Row,
} from "./validation";
import { replacementConflicts } from "./engine";

export const permitted = (s: AccessData, id: string, key: Permission) =>
  activePerson(s, id)?.org === platform &&
  can(s, id, "safety.view") &&
  can(s, id, key);
export function visibleBans(s: AccessData, id: string) {
  if (!permitted(s, id, "safety.view")) return [];
  const orgs = scopeIds(s, id);
  return s.safety.bans.filter(
    (b) => b.scope === "global" || orgs.includes(b.org),
  );
}
export function canChangeBan(s: AccessData, id: string, b: Ban) {
  return b.scope === "global"
    ? permitted(s, id, "safety.global_ban")
    : permitted(s, id, "safety.ban_manage") && scopeIds(s, id).includes(b.org);
}
export const banSource = (b: Ban): BanSource =>
  b.source ?? (b.ruleId ? "automatic" : "manual");
export function upsertAutoBan(
  safety: SafetyData,
  incoming: Ban,
  now: number,
): { ban: Ban; merged: boolean } {
  const existing = conflict(safety, incoming, now);
  if (!existing) {
    safety.bans.unshift(incoming);
    return { ban: incoming, merged: false };
  }
  const keepExistingExpiry =
    existing.expires === null ||
    (incoming.expires !== null && existing.expires >= incoming.expires);
  existing.expires = keepExistingExpiry ? existing.expires : incoming.expires;
  if (!keepExistingExpiry) existing.duration = incoming.duration;
  existing.revision = (existing.revision ?? 0) + 1;
  if (incoming.evidence) existing.evidence = incoming.evidence;
  if (!existing.ruleId && incoming.ruleId) existing.ruleId = incoming.ruleId;
  existing.source = existing.source ?? incoming.source ?? "automatic";
  return { ban: existing, merged: true };
}
export function history(s: AccessData, id: string, ban: Ban, now: number) {
  const visible = new Set(visibleBans(s, id).map((r) => r.id));
  if (!visible.has(ban.id)) return [];
  return s.safety.bans
    .filter((b) => sameViewer(b, ban))
    .sort((a, b) => b.at - a.at)
    .map((b) => ({
      at: b.at,
      duration: b.duration,
      status: banStatus(s.safety, b, now),
      automatic: !!b.ruleId,
      record: visible.has(b.id) ? b : null,
    }));
}
export type Subject = "words" | "comments" | "bans";
export type Command =
  | { type: "receive"; input: Incoming }
  | { type: "saveRule"; rule: Rule; confirmed?: boolean }
  | {
      type: "batchRules";
      subject: "words" | "comments";
      ids: string[];
      versions?: Record<string, number>;
      operation: "enable" | "disable" | "delete" | "classify";
      category?: Category;
      reason: string;
    }
  | {
      type: "importRules";
      subject: "words" | "comments";
      rows: Row<Rule>[];
      filename: string;
      paste: boolean;
      confirmed: boolean;
    }
  | {
      type: "ban";
      ban: Ban;
      overwrite?: Pick<Ban, "id" | "at" | "revision">;
      editing?: Pick<Ban, "id" | "at" | "revision">;
    }
  | {
      type: "release";
      ids: string[];
      versions?: Record<string, number>;
      reason: string;
    }
  | { type: "export"; subject: Subject; ids: string[] }
  | {
      type: "orgWords";
      w: Workspace;
      operation: "add" | "edit" | "delete" | "paste";
      rows: OrgWord[];
      original?: OrgWord;
    };
export type Outcome = {
  error?: string;
  detail?: string;
  count?: number;
  skipped?: number;
  failed?: number;
};
type Actor = { id: string; name: string; org: string };
const snapshot = (rows: unknown[]) => rows.map((r) => JSON.stringify(r));
export function applySafety(
  s: AccessData,
  id: string,
  cmd: Command,
  now: number,
  uid: () => string,
): Outcome {
  const staff = activePerson(s, id);
  let actor: Actor = staff ?? { id, name: id, org: platform };
  let target: string = "subject" in cmd ? cmd.subject : "",
    managed = false;
  let action: string = cmd.type;
  function audit(
    before: unknown[],
    after: unknown[],
    reason = "",
    result: Entry["result"] = "success",
  ) {
    s.log.unshift({
      id: uid(),
      at: new Date(now).toISOString(),
      actor: actor.id,
      actorName: actor.name,
      org: actor.org,
      action: "safety_" + action,
      target,
      before: snapshot(before),
      after: snapshot(after),
      reason,
      result,
      web: cmd.type === "orgWords",
      managed,
    });
  }
  function denied(): Outcome {
    audit([], [], "", "refused");
    return { error: "denied" };
  }
  function put(r: Rule) {
    if (r.kind === "word") s.safety.words.unshift(r);
    else s.safety.comments.unshift(r);
  }
  if (cmd.type === "orgWords") {
    const user = workspace(s, cmd.w);
    target = cmd.w.org;
    if (
      !user ||
      (cmd.w.source === "member" ? cmd.w.email : cmd.w.source) !== id
    )
      return denied();
    actor = user.actor;
    managed = cmd.w.source !== "member";
    action = "org_" + cmd.operation;
    const before: OrgWord[] = [],
      after: OrgWord[] = [];
    let skipped = 0,
      failed = 0;
    if (
      (cmd.operation !== "paste" && cmd.rows.length !== 1) ||
      cmd.rows.length > 500
    )
      return { error: "rowLimit" };
    if (cmd.rows.some((r) => r.org !== target)) return denied();
    if (["add", "paste"].includes(cmd.operation) && cmd.rows.some((r) => r.id))
      return { error: "stale" };
    for (const input of cmd.rows) {
      const old = s.safety.orgWords.find(
        (r) => r.id === input.id && r.org === target,
      );
      if (cmd.operation === "edit" || cmd.operation === "delete") {
        const expected = cmd.original;
        if (
          !old ||
          !expected ||
          expected.id !== old.id ||
          expected.text !== old.text ||
          expected.kind !== old.kind ||
          expected.detail !== old.detail
        )
          return { error: "stale" };
      }
      const row: OrgWord = {
        ...input,
        id: old?.id ?? uid(),
        text: input.text.trim(),
        detail: input.detail.trim(),
        updatedAt: now,
        updatedBy: actor.id,
      };
      if (cmd.operation !== "delete") {
        const error = orgError(s.safety.orgWords, row);
        if (error) {
          if (cmd.operation !== "paste") return { error };
          if (error === "duplicate") skipped++;
          else failed++;
          continue;
        }
      }
      if (old) {
        before.push(old);
        s.safety.orgWords = s.safety.orgWords.filter((r) => r !== old);
      }
      if (cmd.operation !== "delete") {
        s.safety.orgWords.unshift(row);
        after.push(row);
      }
    }
    if (managed)
      audit(
        before,
        after,
        cmd.operation === "paste"
          ? JSON.stringify({ added: after.length, skipped, failed })
          : "",
      );
    return { count: Math.max(before.length, after.length), skipped, failed };
  }
  if (!permitted(s, id, "safety.view")) return denied();
  if (cmd.type === "receive") {
    const input = { ...cmd.input, viewer: cmd.input.viewer.trim() };
    target = input.org;
    if (
      !permitted(s, id, "safety.ban_manage") ||
      !scopeIds(s, id).includes(input.org)
    )
      return denied();
    if (
      !s.customers.some((c) => c.id === input.org && !c.disabled && !c.voided)
    )
      return { error: "disabledOrg" };
    if (
      !input.viewer.trim() ||
      input.viewer.length > 100 ||
      !allChannelIds(s).includes(input.platform)
    )
      return { error: "badBan" };
    if (!s.voices.languages.some((l) => l.enabled && l.code === input.language))
      return { error: "badLanguage" };
    if (!input.text.trim() || input.text.length > 5000)
      return { error: "invalidComment" };
    if (
      input.room &&
      !s.safety.rooms.some(
        (r) => r.id === input.room && r.org === input.org && !r.ended,
      )
    )
      return { error: "endedRoom" };
    const result = decide(s.safety, input, now),
      r = result.winner;
    if (!r) return { count: 0 };
    const hits = [
      ...hitHistory(r).filter((h) => h.at > now - 7 * 86400000),
      { at: now, count: 1 },
    ];
    if (!r.auto) {
      r.hits = hits;
      return { count: 1 };
    }
    if (
      !durations(r.scope, true).includes(r.duration) ||
      !["room", "organization"].includes(r.scope)
    )
      return { error: "badDuration" };
    if (
      r.scope === "room" &&
      !s.safety.rooms.some(
        (room) =>
          room.id === input.room && room.org === input.org && !room.ended,
      )
    )
      return { error: "endedRoom" };
    const b: Ban = {
      id: uid(),
      by: "system",
      ruleId: r.id,
      source: "automatic",
      at: now,
      expires: expiry(r.duration, now),
      scope: r.scope,
      duration: r.duration,
      org: input.org,
      room: r.scope === "room" ? input.room : "",
      platform: input.platform,
      viewer: input.viewer,
      nickname: "",
      evidence: input.text,
      reason: r.name,
    };
    actor = { id: "system", name: "system", org: platform };
    action = "automatic";
    const { ban: savedBan } = upsertAutoBan(s.safety, b, now);
    r.hits = hits;
    audit([], [savedBan], r.id);
    return { count: 1 };
  }
  if (cmd.type === "export") {
    const canExport =
      cmd.subject === "bans"
        ? permitted(s, id, "safety.ban_manage") ||
          permitted(s, id, "safety.global_ban")
        : permitted(s, id, "safety.rules_manage");
    if (!canExport) return denied();
    const pool =
      cmd.subject === "bans"
        ? visibleBans(s, id)
        : s.safety[cmd.subject].filter((r) => !r.deleted);
    const ids = new Set(pool.map((r) => r.id));
    if (!cmd.ids.every((k) => ids.has(k))) return denied();
    action = "export_" + target;
    audit([], cmd.ids);
    return { count: cmd.ids.length };
  }
  if (cmd.type === "release") {
    action = cmd.ids.length > 1 ? "bulkRelease" : "release";
    target = "bans";
    const reason = cmd.reason.trim();
    if (reason.length < 2 || reason.length > 200)
      return { error: "releaseReason" };
    const rows = visibleBans(s, id).filter(
      (b) =>
        cmd.ids.includes(b.id) &&
        banStatus(s.safety, b, now) === "active" &&
        canChangeBan(s, id, b),
    );
    if (!rows.length) {
      if (
        visibleBans(s, id).some(
          (b) => cmd.ids.includes(b.id) && canChangeBan(s, id, b),
        )
      )
        return { error: "stale" };
      return denied();
    }
    const current = rows.filter(
      (b) => !cmd.versions || cmd.versions[b.id] === (b.revision ?? 0),
    );
    if (!current.length) return { error: "stale" };
    for (const b of current) {
      target = b.org || b.id;
      const old = { ...b };
      b.release = { at: now, by: id, reason };
      audit([old], [b], reason);
    }
    return { count: current.length, skipped: cmd.ids.length - current.length };
  }
  if (cmd.type === "ban") {
    const b = {
      ...cmd.ban,
      viewer: cmd.ban.viewer.trim(),
      reason: cmd.ban.reason.trim(),
    };
    target = b.org || "bans";
    if (!canChangeBan(s, id, b)) return denied();
    if (
      !allChannelIds(s).includes(b.platform) ||
      !b.viewer ||
      b.viewer.length > 100 ||
      b.nickname.length > 100 ||
      b.evidence.length > 500 ||
      b.reason.length < 2 ||
      b.reason.length > 300
    )
      return { error: "badBan" };
    if (!durations(b.scope).includes(b.duration))
      return { error: "badDuration" };
    if (
      b.scope !== "global" &&
      !s.customers.some((c) => c.id === b.org && !c.disabled && !c.voided)
    )
      return { error: "disabledOrg" };
    if (
      b.scope === "room" &&
      !s.safety.rooms.some(
        (r) => r.id === b.room && r.org === b.org && !r.ended,
      )
    )
      return { error: "endedRoom" };
    if (b.scope === "global") b.org = "";
    if (b.scope !== "room") b.room = "";
    const old = conflict(s.safety, b, now);
    const isCurrent = (expected: typeof cmd.overwrite) =>
      old &&
      expected &&
      old.id === expected.id &&
      old.at === expected.at &&
      (old.revision ?? 0) === (expected.revision ?? 0);
    if (cmd.editing && !isCurrent(cmd.editing)) return { error: "stale" };
    if (old && !isCurrent(cmd.overwrite)) return { error: "conflict" };
    if (!old && cmd.overwrite) return { error: "stale" };
    const next: Ban = {
      ...b,
      id: old?.id ?? uid(),
      by: id,
      revision: (old?.revision ?? 0) + 1,
      at: now,
      expires: expiry(b.duration, now),
      ruleId: old?.ruleId ?? "",
      source: old?.source ?? "manual",
      release: undefined,
    };
    action = old ? "overwrite" : "ban";
    s.safety.bans = [next, ...s.safety.bans.filter((r) => r.id !== old?.id)];
    audit(old ? [old] : [], [next], b.reason);
    return { count: 1 };
  }
  if (!permitted(s, id, "safety.rules_manage")) return denied();
  if (cmd.type === "saveRule") {
    const r = canonicalRule(s, cmd.rule),
      list = r.kind === "word" ? s.safety.words : s.safety.comments;
    const old = list.find((v) => v.id === r.id && !v.deleted);
    if (r.id && (!old || old.updated !== r.updated)) return { error: "stale" };
    const error = ruleError(s, r, old);
    if (error) return { error };
    const key = ruleKey(r);
    const duplicate = list.find(
      (v) => !v.deleted && v.id !== r.id && ruleKey(v) === key,
    );
    if (duplicate) return { error: "duplicate", detail: duplicate.id };
    const collisions =
      r.kind === "word" ? replacementConflicts(r, s.safety.words) : [];
    if (collisions.length && !cmd.confirmed)
      return {
        error: "collision",
        detail: collisions.map((v) => v.text).join(", "),
      };
    const next = {
      ...r,
      id: old?.id ?? uid(),
      text: r.mode === "regex" ? r.text : r.text.trim(),
      updated: old ? Math.max(now, old.updated + 1) : now,
      by: id,
    };
    target = next.id;
    action = (old ? "edit_" : "add_") + r.kind;
    if (old) {
      if (old.kind === "comment" && next.kind === "comment")
        next.hits = old.hits;
      audit([old], [next]);
      Object.assign(old, next);
    } else {
      put(next);
      audit([], [next]);
    }
    return { count: 1 };
  }
  if (cmd.type === "batchRules") {
    const rows = s.safety[cmd.subject].filter(
      (r) => !r.deleted && cmd.ids.includes(r.id),
    );
    if (!rows.length) return { error: "stale" };
    if (
      cmd.operation === "classify" &&
      (cmd.subject !== "words" || !categories.includes(cmd.category!))
    )
      return { error: "badCategory" };
    const current = rows.filter(
      (r) => !cmd.versions || cmd.versions[r.id] === r.updated,
    );
    if (!current.length) return { error: "stale" };
    const changed = current.filter((r) => {
      if (cmd.operation === "delete") return true;
      if (cmd.operation === "classify")
        return r.kind === "word" && r.category !== cmd.category;
      return r.enabled !== (cmd.operation === "enable");
    });
    const before = structuredClone(changed);
    for (const r of changed) {
      if (cmd.operation === "delete") r.deleted = true;
      else if (cmd.operation === "classify" && r.kind === "word")
        r.category = cmd.category!;
      else r.enabled = cmd.operation === "enable";
      r.updated = Math.max(now, r.updated + 1);
      r.by = id;
    }
    action = cmd.operation + "_" + cmd.subject;
    if (changed.length) audit(before, changed, cmd.reason);
    return { count: changed.length, skipped: cmd.ids.length - changed.length };
  }
  const limit = cmd.paste ? 500 : cmd.subject === "words" ? 5000 : 1000;
  if (
    cmd.rows.length > limit ||
    cmd.rows.some(
      (row) => (row.value.kind === "word") !== (cmd.subject === "words"),
    )
  )
    return { error: "rowLimit" };
  const checked = inspectRules(s, cmd.rows),
    good = checked
      .filter((x) => !x.issue)
      .map((x) => ({ ...x.value, id: uid(), updated: now, by: id }));
  if (!cmd.confirmed) {
    const words = [...s.safety.words, ...good.filter((r) => r.kind === "word")];
    const hits = good.flatMap((r) =>
      r.kind === "word" ? replacementConflicts(r, words) : [],
    );
    if (hits.length)
      return {
        error: "collision",
        detail: [...new Set(hits.map((r) => r.text))].join(", "),
      };
  }
  good.forEach(put);
  const skipped = checked.filter((r) => r.duplicate).length,
    failed = checked.length - good.length - skipped;
  action = (cmd.paste ? "paste_" : "import_") + cmd.subject;
  audit(
    [],
    good,
    JSON.stringify({ file: cmd.filename, added: good.length, skipped, failed }),
  );
  return { count: good.length, skipped, failed };
}
