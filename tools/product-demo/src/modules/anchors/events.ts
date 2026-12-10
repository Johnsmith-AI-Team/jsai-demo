import type { AccessData } from "../../shared/scenario/admin-access-model";
import {
  balance,
  current,
  lots,
  take,
} from "../../shared/scenario/entitlements";
import type { Operator } from "../voices/types";
import type { Batch, Clone, PublicAnchor } from "./types";
export function audit(
  s: AccessData,
  who: Operator,
  action: string,
  target: string,
  before: string[],
  after: string[],
  reason = "",
  at = Date.now(),
  web = false,
) {
  s.log.unshift({
    id: crypto.randomUUID(),
    at: new Date(at).toISOString(),
    actor: who.id,
    actorName: who.name,
    org: who.org,
    target,
    action: "anchor_" + action,
    before,
    after,
    reason,
    result: "success",
    web,
  });
}
export function notify(
  s: AccessData,
  a: Clone,
  b: Batch | undefined,
  message: string,
  count = 0,
  at = Date.now(),
) {
  const id = b ? b.id + "-" + message : crypto.randomUUID();
  if (s.anchors.notices.some((n) => n.id === id)) return;
  const recipients =
    s.customers
      .find((c) => c.id === a.org)
      ?.members.filter((m) => !m.disabled && !s.blocked.includes(m.email))
      .map((m) => m.email) ?? [];
  s.anchors.notices.unshift({
    id,
    org: a.org,
    request: a.id,
    batch: b?.id ?? "",
    name: a.name,
    message,
    count,
    refunded: b?.slot === "returned",
    expired: b?.slot === "expired",
    at,
    recipients,
  });
}
export function reserve(s: AccessData, a: Clone, b: Batch) {
  const kind = "cloned_anchor_slots",
    at = new Date(b.at).toISOString(),
    date = at.slice(0, 10);
  const before = balance(s, a.org, kind, undefined, date),
    lot = take(lots(s, a.org, kind, undefined, date), 1)[0];
  if (!lot) return false;
  s.ledger.unshift({
    id: b.id + "-hold",
    actor: b.author.id,
    at,
    to: a.org,
    from: lot.from,
    kind,
    amount: -1,
    before,
    after: before - 1,
    reason: a.id,
    action: "reserve",
    anchorBatch: b.id,
    batchAt: lot.at,
    sourceExpiry: lot.sourceExpiry,
    until: lot.until,
  });
  b.slot = "held";
  return true;
}
export function refund(
  s: AccessData,
  a: Clone,
  b: Batch,
  who: Operator,
  now: number,
) {
  if (b.slot !== "held") return;
  const row = s.ledger.find(
    (r) => r.anchorBatch === b.id && r.action === "reserve",
  );
  if (!row) return;
  const at = new Date(now).toISOString(),
    date = at.slice(0, 10),
    before = balance(s, a.org, row.kind, undefined, date),
    alive = current(row.until, date);
  if (alive)
    s.lots.push({
      org: a.org,
      from: row.from,
      kind: row.kind,
      left: 1,
      until: row.until,
      at: row.batchAt ?? row.at,
      sourceExpiry: row.sourceExpiry,
    });
  s.ledger.unshift({
    ...row,
    id: b.id + "-return",
    at,
    actor: who.id,
    action: alive ? "refund" : "expire",
    before,
    after: before + Number(alive),
    amount: Number(alive),
    reservation: row.id,
  });
  b.slot = alive ? "returned" : "expired";
}

export function operationsAlert(
  s: AccessData,
  a: Clone | PublicAnchor,
  b: Batch | undefined,
  status: string,
  at: number,
  jobs = b?.jobs ?? ("jobs" in a ? a.jobs : []),
) {
  const org = "org" in a ? a.org : "platform",
    name = typeof a.name === "string" ? a.name : a.name.en;
  const failures = jobs.filter((j) => j.status === "failed");
  const events = (s.anchors.alerts ??= []);
  events.unshift({
    id: crypto.randomUUID(),
    at,
    anchor: a.id,
    name,
    org,
    agency: s.agencies
      .filter((x) => x.ids.includes(org))
      .map((x) => x.name)
      .join(", "),
    batch: b?.id ?? jobs[0]?.id ?? a.id,
    initial: b?.initial ?? !("ever" in a && a.ever),
    status,
    count: b?.clips.length ?? jobs.reduce((n, j) => n + j.clips.length, 0),
    author: b?.author.name ?? "",
    failures: failures.length,
    error: failures[0]?.error ?? "",
    slot: b?.slot ?? "none",
  });
}
