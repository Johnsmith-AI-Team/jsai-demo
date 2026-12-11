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
const scopeRank: Record<Scope, number> = {
  room: 1,
  organization: 2,
  global: 3,
};
const durationRank: Record<Duration, number> = {
  session: 1,
  "1h": 2,
  "24h": 3,
  "7d": 4,
  permanent: 5,
};
export function commentSpecificity(
  r: Pick<Comment, "platforms" | "language">,
) {
  return (r.platforms.length > 0 ? 1 : 0) + (r.language ? 1 : 0);
}
export function compareCommentRules(a: Comment, b: Comment) {
  return (
    Number(b.auto) - Number(a.auto) ||
    (a.auto && b.auto
      ? scopeRank[b.scope] - scopeRank[a.scope] ||
        durationRank[b.duration] - durationRank[a.duration]
      : 0) ||
    commentSpecificity(b) - commentSpecificity(a) ||
    b.updated - a.updated ||
    a.id.localeCompare(b.id)
  );
}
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
  matches.sort((a, b) => compareCommentRules(a.rule, b.rule));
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
