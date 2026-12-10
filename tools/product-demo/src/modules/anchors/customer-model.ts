import type { AccessData } from "../../shared/scenario/admin-access-model";
import { balance } from "../../shared/scenario/entitlements";
import { normalized } from "../voices/model";
import { defaultLanguage, type Workspace } from "../voices/types";
import { userScope } from "./access";
import { audit, refund, reserve, operationsAlert } from "./events";
import { blankClone } from "./seed";
import {
  active,
  available,
  effective,
  locked,
  sku,
  skuMatches,
  validateMedia,
  validPhoto,
} from "./rules";
import type { Batch, Clip, Clone, Config } from "./types";
export type CustomerCommand =
  | { op: "create" | "copy" | "rename"; name: string; note?: string }
  | { op: "delete" | "matchSku" }
  | { op: "toggle" | "pin"; expected: boolean }
  | { op: "withdraw"; batch: string }
  | { op: "upload"; clips: Clip[]; replace?: string; lease?: string }
  | { op: "remove"; ids: string[] }
  | { op: "common" | "retryAsr"; clip: string }
  | { op: "renameClip"; clip: string; name: string }
  | { op: "bind"; clip: string; products: string[] }
  | { op: "submit"; ids: string[]; consent: boolean; config: Config };
export function customerAction(
  s: AccessData,
  w: Workspace,
  id: string,
  cmd: CustomerCommand,
  at = Date.now(),
): string | null {
  const u = userScope(s, w);
  if (!u?.manage) return "denied";
  const all = s.anchors.clones,
    a = all.find((x) => x.id === id && x.org === w.org);
  const limits = effective(s.anchors, w.org);
  if (cmd.op === "create" || cmd.op === "copy" || cmd.op === "rename") {
    const name = cmd.name.trim(),
      note = cmd.note?.trim() ?? "";
    if (
      !name ||
      name.length > 40 ||
      note.length > 200 ||
      all.some(
        (x) =>
          x.org === w.org &&
          (cmd.op !== "rename" || x.id !== id) &&
          normalized(x.name) === normalized(name),
      )
    )
      return "invalidName";
    if (cmd.op !== "rename" && !balance(s, w.org, "cloned_anchor_slots"))
      return "noSlots";
    if (cmd.op === "create" || cmd.op === "copy") {
      const next = blankClone(
        w.org,
        name,
        "CA-" + crypto.randomUUID().slice(0, 8),
        at,
      );
      next.config.language = defaultLanguage(s.voices, u.customer.lang);
      next.note = note;
      if (cmd.op === "copy") {
        if (
          !a ||
          a.blocked ||
          (a.uploadLease?.until ?? 0) > at ||
          a.batches.some(active) ||
          !a.clips.some(available)
        )
          return "copyBlocked";
        const clips = structuredClone(a.clips.filter(available)),
          ids = new Map(clips.map((c) => [c.id, crypto.randomUUID()]));
        for (const c of clips) c.id = ids.get(c.id)!;
        next.clips = clips;
        next.poster = a.poster;
        next.common = ids.get(a.common) ?? "";
        next.config = {
          ...structuredClone(a.config),
          main: ids.get(a.config.main) ?? "",
        };
        next.note = cmd.note ?? a.note;
      }
      all.unshift(next);
      audit(
        s,
        u.actor,
        cmd.op,
        w.org,
        cmd.op === "copy" ? [id] : [],
        [next.id, name],
        "",
        at,
        true,
      );
      return null;
    }
  }
  if (!a) return "denied";
  const busy = a.batches.some(active),
    b = a.batches[0],
    before = [a.id, a.name, b?.status ?? "", String(a.clips.length)],
    after: string[] = [];
  if (
    a.uploadLease &&
    a.uploadLease.until > at &&
    (cmd.op !== "upload" || cmd.lease !== a.uploadLease.id)
  )
    return "uploadBusy";
  if (a.blocked && cmd.op !== "delete") return "blocked";
  switch (cmd.op) {
    case "rename":
      a.name = cmd.name.trim();
      a.note = cmd.note?.trim() ?? "";
      break;
    case "pin":
      if (a.pinned !== cmd.expected) return "stale";
      before.push(String(a.pinned));
      after.push(String(!a.pinned));
      a.pinned = !a.pinned;
      break;
    case "toggle":
      if (a.disabled !== cmd.expected) return "stale";
      before.push(String(a.disabled));
      after.push(String(!a.disabled));
      a.disabled = !a.disabled;
      break;
    case "delete":
      if (busy || a.live) return "busy";
      all.splice(all.indexOf(a), 1);
      break;
    case "upload": {
      if (
        cmd.lease &&
        (!a.uploadLease ||
          a.uploadLease.id !== cmd.lease ||
          a.uploadLease.until <= at)
      )
        return "uploadBusy";
      if (busy) return "busy";
      const old = cmd.replace
        ? a.clips.find((c) => c.id === cmd.replace)
        : undefined;
      if (
        cmd.replace &&
        (!old ||
          old.status === "ready" ||
          cmd.clips.length !== 1 ||
          (locked(a) && old.id === a.config.main))
      )
        return "locked";
      const rest = a.clips.filter((c) => c !== old),
        err = validateMedia(rest, cmd.clips, limits);
      if (err) return err;
      const incoming = structuredClone(cmd.clips).map((c) => ({
        ...c,
        review: "pending" as const,
        status: "draft" as const,
        model: "",
        mask: undefined,
        reason: "",
        asr: "none" as const,
        products: old?.products ?? [],
      }));
      a.clips = [...rest, ...incoming];
      if (old?.id === a.config.main) a.config.main = "";
      after.push(...incoming.map((c) => c.file));
      break;
    }
    case "remove": {
      if (a.live && cmd.ids.some((k) => a.liveClips?.includes(k)))
        return "liveClip";
      if (
        busy ||
        !cmd.ids.length ||
        cmd.ids.some((i) => !a.clips.some((c) => c.id === i))
      )
        return "busy";
      if (locked(a) && cmd.ids.includes(a.config.main)) return "lockedMain";
      if (cmd.ids.includes(a.common)) return "protectCommon";
      a.clips = a.clips.filter((c) => !cmd.ids.includes(c.id));
      if (cmd.ids.includes(a.config.main)) a.config.main = "";
      after.push(...cmd.ids);
      break;
    }
    case "common":
      if (!a.clips.some((c) => c.id === cmd.clip && available(c)))
        return "unavailable";
      a.common = cmd.clip;
      after.push(cmd.clip);
      break;
    case "renameClip": {
      const c = a.clips.find((c) => c.id === cmd.clip);
      if (!c || busy || !cmd.name.trim() || cmd.name.trim().length > 60)
        return "invalid";
      before.push(c.id, c.name);
      c.name = cmd.name.trim();
      after.push(c.id, c.name);
      break;
    }
    case "bind": {
      const c = a.clips.find((c) => c.id === cmd.clip);
      if (
        !c ||
        cmd.products.some(
          (key) => !u.customer.products.some((p) => sku(p) === key),
        )
      )
        return "denied";
      c.products = [...new Set(cmd.products)];
      after.push(c.id, ...c.products);
      break;
    }
    case "matchSku":
      for (const c of a.clips) {
        const hits = u.customer.products
          .map(sku)
          .filter((key) => skuMatches(c.file, key));
        c.products = [...new Set([...c.products, ...hits])];
        if (hits.length) after.push(c.file, ...hits);
      }
      break;
    case "retryAsr": {
      const c = a.clips.find((c) => c.id === cmd.clip);
      if (c?.asr !== "error") return "invalid";
      c.asr = "extracting";
      c.asrRetry = true;
      c.asrDue = at + 2500;
      after.push(c.id);
      break;
    }
    case "withdraw":
      if (b?.id !== cmd.batch) return "stale";
      if (b?.status !== "pending_review") return "busy";
      b.status = "withdrawn";
      b.updated = at;
      b.snapshot = structuredClone(
        a.clips.filter((c) => b.clips.includes(c.id)),
      );
      refund(s, a, b, u.actor, at);
      break;
    case "submit": {
      if (busy || a.disabled) return "busy";
      const ids = [...new Set(cmd.ids)],
        clips = a.clips.filter((c) => ids.includes(c.id));
      if (!cmd.consent) return "consentRequired";
      if (
        b?.status === "rejected" &&
        a.clips.some((c) => b.clips.includes(c.id) && c.review === "rejected")
      )
        return "fixClips";
      if (
        !ids.length ||
        ids.length !== clips.length ||
        clips.some((c) => available(c) || c.review === "rejected")
      )
        return "fixClips";
      const trained = a.clips.filter(available).length,
        initial = !a.paid;
      if (trained + ids.length > limits.train) return "trainLimit";
      const baseline = locked(a),
        config = structuredClone(baseline ? a.config : cmd.config);
      if (!baseline) {
        config.main =
          clips.find(
            (c) => c.id === config.main && c.seconds >= limits.mainSeconds,
          )?.id ??
          clips.find((c) => c.seconds >= limits.mainSeconds)?.id ??
          "";
        config.faceFeatureId = "";
        if (!config.main) return "shortMain";
      }
      if (config.multiFace && !validPhoto(config.photo)) return "invalidPhoto";
      if (
        config.asr &&
        !s.voices.languages.some((l) => l.code === config.language && l.enabled)
      )
        return "languageRequired";
      const batch: Batch = {
        id: "AB-" + crypto.randomUUID().slice(0, 8),
        initial,
        clips: ids,
        author: u.actor,
        at,
        updated: at,
        consentAt: at,
        config,
        slot: "none",
        jobs: [],
        fault: "normal",
        reason: "",
        status: clips.every((c) => c.review === "approved")
          ? "ready_to_train"
          : "pending_review",
      };
      if (initial && !reserve(s, a, batch)) return "noSlots";
      a.config = structuredClone(config);
      a.batches.unshift(batch);
      operationsAlert(s, a, batch, batch.status, at);
      after.push(batch.id);
      break;
    }
  }
  a.updated = at;
  audit(
    s,
    u.actor,
    cmd.op,
    w.org,
    before,
    [
      ...after,
      a.id,
      a.name,
      a.batches[0]?.status ?? "",
      String(a.clips.length),
    ],
    "",
    at,
    true,
  );
  return null;
}
export function finishBatch(a: Clone, b: Batch, at: number) {
  b.updated = a.updated = at;
  delete b.due;
  b.snapshot = structuredClone(a.clips.filter((c) => b.clips.includes(c.id)));
}

// A crashed or closed tab cannot retain the upload lock indefinitely.
export function uploadLease(
  s: AccessData,
  w: Workspace,
  id: string,
  token: string,
  files: number,
) {
  const u = userScope(s, w),
    a = s.anchors.clones.find((c) => c.id === id && c.org === w.org);
  if (!u?.manage || !a) return "denied";
  if (!files) {
    if (a.uploadLease?.id === token) delete a.uploadLease;
    return null;
  }
  if (
    a.blocked ||
    a.batches.some(active) ||
    (a.uploadLease && a.uploadLease.until > Date.now())
  )
    return "uploadBusy";
  a.uploadLease = { id: token, until: Date.now() + 30000 + files * 6500 };
  return null;
}
