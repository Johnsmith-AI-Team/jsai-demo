import {
  activePerson,
  type AccessData,
} from "../../shared/scenario/admin-access-model";
import {
  balance,
  current,
  lots,
  take,
} from "../../shared/scenario/entitlements";
import {
  canReview,
  canView as canAccessOrg,
  isAdmin,
  latestVoices,
  selfReview,
  staff,
  workspace,
  visible,
} from "./access";
import {
  checkClip,
  provider,
  system,
  type Operator,
  type Application,
  type Workspace,
  type Clip,
  type Gender,
  type Status,
} from "./types";
import { attempt, fill, previewEnabled, quotaKey } from "./previews";
export const slot = "custom_voice_slots";
export const orgCredits = (s: AccessData, org: string) => balance(s, org, slot);
export const returned = (status: Status) =>
  ["rejected", "withdrawn", "failed"].includes(status);
export const normalized = (n: string) =>
  n
    .normalize("NFKC")
    .replace(/[\u200B\uFEFF]/gu, "")
    .trim()
    .toLowerCase();
export function duplicate(
  s: AccessData,
  org: string,
  name: string,
  voice?: string,
) {
  return latestVoices(s.voices, org).some(
    (r) =>
      r.status !== "closed" &&
      r.voice !== voice &&
      normalized(r.name) === normalized(name),
  );
}
export function audit(
  s: AccessData,
  who: Operator,
  action: string,
  target: string,
  before: string[],
  after: string[],
  at: number,
  reason = "",
  web = false,
) {
  s.log.unshift({
    id: crypto.randomUUID(),
    at: new Date(at).toISOString(),
    actor: who.id,
    actorName: who.name,
    org: who.org,
    action: "voice_" + action,
    target,
    before,
    after,
    reason,
    result: "success",
    web,
  });
}
function notice(s: AccessData, r: Application, message: string) {
  const recipients = s.customers
    .find((c) => c.id === r.org)!
    .members.filter((m) => !m.disabled && !s.blocked.includes(m.email))
    .map((m) => m.email);
  s.voices.notices.unshift({
    id: r.id + "-" + r.events.length,
    request: r.id,
    org: r.org,
    name: r.name,
    message: r.expiredReturn ? "noticeExpired" : message,
    at: r.updated,
    recipients,
  });
}
function reserve(s: AccessData, r: Application) {
  const at = new Date(r.at).toISOString(),
    date = at.slice(0, 10);
  const before = balance(s, r.org, slot, undefined, date);
  const part = take(lots(s, r.org, slot, undefined, date), 1)[0];
  if (!part) return false;
  s.ledger.unshift({
    id: "slot-" + r.id,
    voiceRequest: r.id,
    actor: r.author.id,
    from: part.from,
    to: r.org,
    at,
    kind: slot,
    action: "reserve",
    batchAt: part.at,
    until: part.until,
    sourceExpiry: part.sourceExpiry,
    amount: -1,
    before,
    after: before - 1,
    reason: [r.name, r.voice, r.id].join(" · "),
  });
  return true;
}
export function reservationExpired(
  s: AccessData,
  request: string,
  date?: string,
) {
  const entry = s.ledger.find(
    (x) => x.voiceRequest === request && x.action === "reserve",
  );
  return !!entry?.until && !current(entry.until, date);
}
function refund(s: AccessData, r: Application, by: Operator, when: number) {
  const row = s.ledger.find(
    (x) => x.voiceRequest === r.id && x.action === "reserve",
  );
  if (!row || s.ledger.some((x) => x.reservation === row.id)) return false;
  const batch = s.lots.find(
    (l) =>
      l.kind === slot &&
      l.org === r.org &&
      l.from === row.from &&
      l.at === row.batchAt &&
      l.until === row.until &&
      l.sourceExpiry === row.sourceExpiry,
  );
  if (!batch) return false;
  const at = new Date(when).toISOString(),
    date = at.slice(0, 10),
    before = balance(s, r.org, slot, undefined, date);
  const amount = Number(current(batch.until, date));
  batch.left += amount;
  if (!amount) r.expiredReturn = true;
  s.ledger.unshift({
    ...row,
    id: "refund-" + r.id,
    actor: by.id,
    at,
    action: amount ? "refund" : "expire",
    amount,
    before,
    after: before + amount,
    reservation: row.id,
  });
  return true;
}
export type Draft = {
  name: string;
  gender: Gender | "";
  lang: string;
  description: string;
  clip?: Clip;
  authorized: boolean;
  retryId?: string;
  fault?: Application["fault"];
};
export function submit(
  s: AccessData,
  w: Workspace,
  d: Draft,
  id: string,
  at: number,
) {
  const user = workspace(s, w);
  if (!user?.manage) return "forbidden";
  if (!normalized(d.name) || d.name.trim().length > 40) return "missingName";
  if (
    !d.authorized ||
    !["female", "male"].includes(d.gender) ||
    d.description.length > 100 ||
    !s.voices.languages.some((o) => o.code === d.lang && o.enabled)
  )
    return "invalidFields";
  const original = latestVoices(s.voices, w.org).find(
    (r) => r.id === d.retryId,
  );
  if (
    (d.retryId && (!original || !returned(original.status))) ||
    s.voices.requests.some((r) => r.id === id)
  )
    return "stale";
  if (duplicate(s, w.org, d.name, original?.voice)) return "duplicate";
  const invalid = checkClip(d.clip);
  if (invalid) return invalid;
  const r: Application = {
    id,
    voice: original?.voice ?? id,
    org: w.org,
    name: d.name.trim(),
    description: d.description.trim(),
    gender: d.gender as Gender,
    lang: d.lang,
    author: user.actor,
    at,
    updated: at,
    clip: d.clip!,
    status: "pending",
    events: [{ at, by: user.actor, kind: "pending" }],
    fault: d.fault,
    retries: 0,
    previews: {},
    provider,
    providerId: "",
  };
  if (!reserve(s, r)) return "noCredit";
  user.customer.used = true;
  s.voices.requests.unshift(r);
  audit(
    s,
    user.actor,
    original ? "resubmit" : "submit",
    w.org,
    original ? [original.name, original.id, original.status] : [],
    [r.id, r.name, r.gender, r.lang, r.clip.name, r.status],
    at,
    "",
    true,
  );
  return null;
}
const transitions = {
  approve: ["pending", "queued"],
  reject: ["pending", "rejected"],
  withdraw: ["pending", "withdrawn"],
  retry: ["exception", "queued"],
  fail: ["exception", "failed"],
  disable: ["ready", "disabled"],
  resume: ["disabled", "ready"],
  block: ["ready", "blocked"],
  unblock: ["blocked", "ready"],
  closeRecord: ["returned", "closed"],
} as const;
export type Action = keyof typeof transitions;
export function decide(
  s: AccessData,
  who: string | Workspace,
  id: string,
  action: Action,
  reason: string,
  at: number,
) {
  const r = latestVoices(s.voices).find((x) => x.id === id);
  if (!r) return "stale";
  const customer = ["withdraw", "disable", "resume", "closeRecord"].includes(
    action,
  );
  let actor: Operator,
    privileged = false;
  if (typeof who !== "string") {
    const user = workspace(s, who);
    if (!customer || r.org !== who.org || !user?.manage) return "forbidden";
    actor = user.actor;
  } else {
    if (
      customer ||
      !(["block", "unblock"].includes(action)
        ? isAdmin(s, who) && canAccessOrg(s, who, r.org)
        : canReview(s, who, r.org))
    )
      return "forbidden";
    actor = staff(s, who)!;
    if (["approve", "reject"].includes(action) && selfReview(s, who, r)) {
      privileged =
        action === "approve" && activePerson(s, who)?.role === "super";
      if (!privileged) return "noSelf";
    }
  }
  const [from, to] = transitions[action];
  if (from === "returned" ? !returned(r.status) : r.status !== from)
    return "stale";
  const note = reason.trim();
  if (
    (["reject", "fail", "block", "unblock"].includes(action) && !note) ||
    note.length > 500
  )
    return "reasonRequired";
  if (returned(to) && !refund(s, r, actor, at)) return "stale";
  audit(
    s,
    actor,
    privileged ? "privileged" : action,
    r.org,
    [r.id, r.name, r.status],
    [r.id, r.name, to],
    at,
    note,
    customer,
  );
  r.status = to;
  r.updated = at;
  r.events.push({
    kind:
      action === "retry" || action === "resume" || action === "unblock"
        ? action
        : to,
    at,
    by: actor,
    ...(action === "approve" ? { internal: note } : { reason: note }),
  });
  if (action === "retry") {
    r.retries++;
    delete r.fault;
  }
  if (to === "queued") r.due = at + 1500;
  const msg = (
    {
      block: "noticeBlocked",
      unblock: "noticeRestored",
      reject: "noticeRejected",
      fail: "noticeFailed",
    } as Partial<Record<Action, string>>
  )[action];
  if (msg) notice(s, r, msg);
  return null;
}
export function generate(
  s: AccessData,
  w: Workspace,
  id: string,
  lang: string,
  at: number,
  fault = false,
) {
  const user = workspace(s, w),
    r = latestVoices(s.voices, w.org).find((x) => x.id === id);
  if (!user || !r) return "forbidden";
  if (
    r.status !== "ready" ||
    !s.voices.languages.some((o) => o.code === lang && o.enabled)
  )
    return "stale";
  const old = r.previews[lang];
  if (old?.src) return null;
  if (old?.state === "stopped" || old?.due) return "stale";
  const key = quotaKey(w.org, at, user.customer.zone),
    used = s.voices.daily[key] ?? 0;
  if (used >= 100) return "limit";
  attempt(s.voices, r, lang, at, fault, false);
  if (r.previews[lang]?.state === "success") s.voices.daily[key] = used + 1;
  return null;
}
export function favorite(
  s: AccessData,
  w: Workspace,
  id: string,
  selected?: boolean,
) {
  if (
    !workspace(s, w) ||
    !s.voices.public.some((v) => v.id === id && visible(s, v, w.org))
  )
    return "forbidden";
  const list = s.voices.favorites[w.org] ?? [];
  const desired = selected ?? !list.includes(id);
  if (list.includes(id) !== desired)
    s.voices.favorites[w.org] = desired
      ? [...list, id]
      : list.filter((x) => x !== id);
  return null;
}
export function advance(s: AccessData, at: number) {
  const data = s.voices;
  for (const r of data.requests) {
    if (!r.due || r.due > at) continue;
    if (r.status === "queued") {
      r.status = "training";
      r.updated = r.due;
      r.events.push({ kind: "training", by: system, at: r.due });
      r.due += 3000;
    }
    if (r.status === "training" && r.due <= at) {
      const time = r.due;
      r.status =
        r.fault === "timeout"
          ? "exception"
          : r.fault === "fatal"
            ? "failed"
            : "ready";
      r.updated = time;
      delete r.due;
      r.events.push({ kind: r.status, by: system, at: time });
      if (r.status === "ready") {
        r.providerId = "demo_" + r.id;
        fill(
          r,
          [
            r.lang,
            ...(data.languages.some((o) => o.code === "en" && o.enabled)
              ? ["en"]
              : []),
          ],
          time,
        );
        notice(s, r, "noticeReady");
      } else if (r.status === "failed") {
        if (!refund(s, r, system, time)) return "stale";
        notice(s, r, "noticeFailed");
      }
      audit(
        s,
        system,
        r.status,
        r.org,
        [r.id, r.name, "training"],
        [r.id, r.name, r.status],
        time,
      );
    }
  }
  for (const v of data.public) {
    if (!v.due || v.due > at) continue;
    const time = v.due;
    if (v.status === "pending" && v.clip) {
      v.status = "training";
      v.updated = time;
      v.due += 3000;
      if (v.due > at) continue;
    }
    v.updated = v.due;
    delete v.due;
    if (v.fault || /fail|invalid/i.test(v.providerId)) {
      v.status = "failed";
      v.error = v.clip ? "trainingError" : "invalidId";
    } else {
      v.status = "ready";
      v.providerId ||= "demo_" + v.id;
      fill(v, v.languages, v.updated, v.failLang);
      if (!v.clip && v.failLang !== v.lang)
        attempt(data, v, v.lang, v.updated, false, true);
    }
  }
  for (const v of [...data.public, ...data.requests]) {
    for (const [lang, p] of Object.entries(v.previews)) {
      if (!p.due || p.due > at || !previewEnabled(data, v, lang)) continue;
      // Catch up after a suspended tab. A failed language can never consume more than five attempts.
      for (let i = 0; i < 5; i++) {
        const job = v.previews[lang];
        if (!job?.due || job.due > at || job.state === "stopped") break;
        attempt(data, v, lang, job.due, !!job.fault, true);
      }
    }
  }
  return null;
}
