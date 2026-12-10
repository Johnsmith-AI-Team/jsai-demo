import type { AccessData, CustomerAccount } from "./admin-access-model";

export const kinds = [
  "live_concurrency",
  "live_duration",
  "custom_voice_slots",
  "cloned_anchor_slots",
] as const;
export type Kind = (typeof kinds)[number];
export type Lot = {
  org: string;
  from: string;
  kind: Kind;
  left: number;
  until: string;
  at: string;
  sourceExpiry?: string;
};
export type Movement = {
  type: "quota";
  to: string;
  action: "grant" | "allocate" | "adjust" | "reclaim";
  kind: Kind;
  amount: number;
  until: string;
  reason: string;
  expected: number;
  expectedLots?: string;
};
export type LedgerRow = Omit<
  Movement,
  "action" | "type" | "expected" | "expectedLots"
> & {
  id: string;
  actor: string;
  at: string;
  from: string;
  batchAt?: string;
  sourceExpiry?: string;
  reservation?: string;
  voiceRequest?: string;
  anchorBatch?: string;
  before: number;
  after: number;
  action: Movement["action"] | "consume" | "reserve" | "refund" | "expire";
};
export const dayMs = 86400000;
export const dateFrom = (at: string, n: number) =>
  new Date(Date.parse(at) + n * dayMs).toISOString();
export const today = () => new Date().toISOString().slice(0, 10);
export const current = (until: string, date = today()) =>
  !until || until >= date;
export const validDate = (s: string) =>
  !s ||
  (/^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s);
export function lots(
  s: AccessData,
  org: string,
  kind: Kind,
  from?: string,
  date = today(),
) {
  return s.lots
    .filter(
      (l) =>
        l.org === org &&
        l.kind === kind &&
        l.left > 0 &&
        (!from || l.from === from) &&
        current(l.until, date),
    )
    .sort(
      (a, b) =>
        Number(!a.until) - Number(!b.until) ||
        a.until.localeCompare(b.until) ||
        a.at.localeCompare(b.at),
    );
}
export const balance = (
  s: AccessData,
  org: string,
  k: Kind,
  from?: string,
  date = today(),
) => lots(s, org, k, from, date).reduce((sum, l) => sum + l.left, 0);
export const expiry = (
  s: AccessData,
  org: string,
  k: Kind,
  from?: string,
  date = today(),
) => lots(s, org, k, from, date)[0]?.until ?? "";
export const assigned = (s: AccessData, org: string, date = today()) =>
  s.lots.reduce(
    (sum, l) =>
      sum +
      (l.from === org && l.kind === "live_concurrency" && current(l.until, date)
        ? l.left
        : 0),
    0,
  );
export const serviceStates = [
  "activeService",
  "soonService",
  "pending",
  "unopened",
  "ended",
  "disabled",
] as const;
export function service(s: AccessData, c: CustomerAccount, date = today()) {
  if (c.disabled) return "disabled";
  if (!c.activated) return "pending";
  if (
    !balance(s, c.id, "live_duration", undefined, date) ||
    !balance(s, c.id, "live_concurrency", undefined, date)
  )
    return c.hadRights ? "ended" : "unopened";
  return kinds.slice(0, 2).some((k) => {
    const d = expiry(s, c.id, k, undefined, date);
    return d && Date.parse(d) - Date.parse(date) <= 7 * dayMs;
  })
    ? "soonService"
    : "activeService";
}
export function startBlock(s: AccessData, c: CustomerAccount, org?: string) {
  const state = service(s, c);
  if (!["activeService", "soonService"].includes(state)) return state + "Block";
  if (c.live >= balance(s, c.id, "live_concurrency")) return "capacityBlock";
  if (org && org !== "platform") {
    const used = s.customers.reduce(
      (sum, x) => sum + x.streams.filter((o) => o === org).length,
      0,
    );
    if (
      used >= assigned(s, org) + balance(s, org, "live_concurrency") ||
      c.streams.filter((o) => o === org).length >=
        balance(s, c.id, "live_concurrency", org)
    )
      return "capacityBlock";
  }
  return "";
}
export function take(pool: Lot[], amount: number) {
  const parts: Lot[] = [];
  for (const l of pool) {
    if (!amount) break;
    const left = Math.min(amount, l.left);
    l.left -= left;
    amount -= left;
    parts.push({ ...l, left });
  }
  return parts;
}
// Include expiry and source provenance. Equal totals can hide a replaced lot.
export const movementVersion = (
  s: AccessData,
  org: string,
  to: string,
  kind: Kind,
  date = today(),
) =>
  JSON.stringify(
    s.lots.filter(
      (l) =>
        l.kind === kind &&
        l.left > 0 &&
        current(l.until, date) &&
        (l.org === to ||
          l.org === org ||
          (kind === "live_concurrency" && l.from === to)),
    ),
  );
// Called on the transaction draft. Preserve the source expiry through a round trip.
export function move(
  s: AccessData,
  org: string,
  actor: string,
  cmd: Movement,
  at: string,
  id: string,
) {
  const { action, to, kind, amount, until, reason } = cmd,
    date = at.slice(0, 10);
  const direct = org === "platform",
    adjust = action === "adjust",
    reclaim = action === "reclaim";
  if (
    !reason.trim() ||
    !Number.isSafeInteger(amount) ||
    amount < (adjust ? 0 : 1) ||
    !kinds.includes(kind) ||
    (!reclaim &&
      (!validDate(until) ||
        !current(until, date) ||
        (kind === "live_duration" && !until)))
  )
    return "invalidQuota";
  if (
    (adjust && (!direct || kind !== "live_concurrency")) ||
    (!reclaim && !adjust && action !== (direct ? "grant" : "allocate"))
  )
    return "denied";
  if (
    cmd.expectedLots !== undefined &&
    movementVersion(s, org, to, kind, date) !== cmd.expectedLots
  )
    return "quotaChanged";
  const pool = lots(s, to, kind, org, date);
  const allocated =
    kind === "live_concurrency" && direct ? assigned(s, to, date) : 0;
  const before = balance(s, to, kind, org, date) + allocated;
  if (before !== cmd.expected) return "stale";
  const after = adjust ? amount : before + (reclaim ? -amount : amount);
  if (after < allocated || !Number.isSafeInteger(after)) return "overdraft";
  if (
    !Number.isSafeInteger(
      balance(s, to, kind, undefined, date) - before + after + allocated,
    )
  )
    return "invalidQuota";
  if (adjust) {
    if (
      until &&
      s.lots.some(
        (l) =>
          l.from === to &&
          l.kind === kind &&
          l.left &&
          (!l.until || l.until > until),
      )
    )
      return "tooLate";
    for (const l of pool) l.left = 0;
    s.lots.push({
      org: to,
      from: org,
      kind,
      left: amount - allocated,
      until,
      at,
    });
  } else if (reclaim) {
    for (const part of take(pool, amount))
      if (!direct)
        s.lots.push({
          org,
          from: "platform",
          kind,
          left: part.left,
          until: part.sourceExpiry ?? part.until,
          at,
        });
  } else if (direct)
    s.lots.push({ org: to, from: org, kind, left: amount, until, at });
  else {
    if (amount > balance(s, org, kind, undefined, date)) return "overdraft";
    const source = lots(s, org, kind, undefined, date).filter(
      (l) => !l.until || (!!until && until <= l.until),
    );
    if (source.reduce((n, l) => n + l.left, 0) < amount) return "tooLate";
    for (const part of take(source, amount))
      s.lots.push({
        org: to,
        from: org,
        kind,
        left: part.left,
        until,
        at,
        sourceExpiry: part.until,
      });
  }
  const c = s.customers.find((x) => x.id === to);
  if (
    c &&
    balance(s, to, "live_duration", undefined, date) &&
    balance(s, to, "live_concurrency", undefined, date)
  )
    c.hadRights = true;
  s.ledger.unshift({
    id,
    actor,
    at,
    from: org,
    to,
    action,
    kind,
    amount: after - before,
    until,
    reason,
    before,
    after,
  });
  return "";
}

// Expirations happen at the next UTC midnight. Rebuilding a static preview
// from the same stored lots must not add another row for the same expiry.
export function settleExpiries(data: AccessData, date = today()): AccessData {
  const expired = data.lots
    .map((l, index) => ({ l, index }))
    .filter(({ l }) => l.left > 0 && !!l.until && l.until < date)
    .sort((a, b) => a.l.until.localeCompare(b.l.until) || a.index - b.index);
  if (!expired.length) return data;
  const next = structuredClone(data);
  for (const { l, index } of expired) {
    const id = "expiry-" + index + "-" + l.at;
    const at = dateFrom(l.until, 1);
    const before = balance(next, l.org, l.kind, l.from, l.until);
    const after = before - l.left;
    next.lots[index]!.left = 0;
    next.ledger.push({
      id,
      actor: "system",
      at,
      from: l.from,
      to: l.org,
      kind: l.kind,
      action: "expire",
      amount: -l.left,
      before,
      after,
      until: l.until,
      reason: "",
    });
    next.log.push({
      id,
      actor: "system",
      actorName: "system",
      org: l.from,
      action: "expire",
      target: l.org,
      at,
      before: [l.kind, String(before)],
      after: [l.kind, String(after)],
      reason: "",
      result: "success",
    });
  }
  for (const rows of [next.ledger, next.log])
    rows.sort((a, b) => b.at.localeCompare(a.at));
  return next;
}
