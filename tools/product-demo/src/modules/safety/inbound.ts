import type { Ban, Comment, Duration, SafetyData, Scope } from "./data";
import { inDimension, matcher } from "./engine";

export function hitHistory(rule: Comment) {
  const legacy = rule as Comment & { hits7d?: number };
  return rule.hits ?? [{ at: rule.updated, count: legacy.hits7d ?? 0 }];
}
export function recentHits(rule: Comment, now: number) {
  return hitHistory(rule)
    .filter((h) => h.at > now - 7 * 86400000)
    .reduce((sum, h) => sum + h.count, 0);
}
export function durations(scope: Scope, automatic = false): Duration[] {
  if (scope === "room") return ["session", "1h", "24h"];
  return automatic ? ["1h", "24h", "7d"] : ["1h", "24h", "7d", "permanent"];
}
export function expiry(duration: Duration, now: number) {
  const hours = { "1h": 1, "24h": 24, "7d": 168 };
  return duration === "session" || duration === "permanent"
    ? null
    : now + hours[duration] * 3600000;
}
export function banStatus(data: SafetyData, b: Ban, now: number) {
  if (b.release) return "released";
  if (
    (b.expires !== null && b.expires <= now) ||
    (b.scope === "room" &&
      data.rooms.some((r) => r.id === b.room && r.org === b.org && r.ended))
  )
    return "expired";
  return "active";
}
export const sameViewer = (
  a: Pick<Ban, "viewer" | "platform">,
  b: Pick<Ban, "viewer" | "platform">,
) => a.platform === b.platform && a.viewer.trim() === b.viewer.trim();
export function conflict(data: SafetyData, b: Ban, now: number) {
  return data.bans.find(
    (r) =>
      sameViewer(r, b) &&
      r.scope === b.scope &&
      r.org === b.org &&
      r.room === b.room &&
      banStatus(data, r, now) === "active",
  );
}
export type Incoming = {
  platform: string;
  language: string;
  org: string;
  room: string;
  viewer: string;
  text: string;
};
export function decide(data: SafetyData, input: Incoming, now: number) {
  const ban = data.bans.find(
    (b) =>
      sameViewer(b, input) &&
      banStatus(data, b, now) === "active" &&
      (b.scope === "global" ||
        (b.org === input.org &&
          (b.scope === "organization" || b.room === input.room))),
  );
  const find = matcher(input.text, true);
  const matches: { rule: Comment; spans: ReturnType<typeof find> }[] = [];
  if (!ban)
    for (const r of data.comments) {
      if (
        r.deleted ||
        !r.enabled ||
        !inDimension(r.platforms, input.platform) ||
        (r.language && r.language !== input.language)
      )
        continue;
      const spans = find(r.text, r.mode);
      if (spans.length) matches.push({ rule: r, spans });
    }
  matches.sort(
    (a, b) =>
      b.rule.priority - a.rule.priority ||
      Number(b.rule.auto) - Number(a.rule.auto) ||
      b.rule.updated - a.rule.updated ||
      a.rule.id.localeCompare(b.rule.id),
  );
  const winner = matches[0]?.rule;
  return {
    action: ban
      ? "banHit"
      : winner?.auto
        ? "autoBan"
        : winner
          ? "filterOnly"
          : "pass",
    ban,
    winner,
    matches,
  } as const;
}
