import { defaultFallbackPool, type SafetyData } from "./data";
import { detect, inDimension, normalize, type Context } from "./engine";
export type Rewrite = { text: string; elapsedMs: number };
export type LiveReplyOptions = {
  fallbackMode?: "drop" | "pool";
  fallbackIndex?: number;
  fallbackPool?: string[];
};

export function fallbackPoolForLanguage(language: string): string[] {
  const base = language.split("-")[0]?.toLowerCase() ?? "en";
  return defaultFallbackPool[base] ?? defaultFallbackPool.en!;
}

export function promptGuardTerms(
  snapshot: SafetyData,
  ctx: Context,
  limit = 12,
): string[] {
  const orgRows = snapshot.orgWords.filter((r) => r.org === ctx.org);
  const allowedKeys = new Set(
    orgRows.filter((r) => r.kind === "allowed").map((r) => normalize(r.text)),
  );
  const orgBanned = orgRows
    .filter((r) => r.kind === "banned")
    .map((r) => r.text);
  const platformTerms = snapshot.words
    .filter(
      (r) =>
        r.enabled &&
        !r.deleted &&
        r.mode !== "regex" &&
        inDimension(r.platforms, ctx.platform) &&
        inDimension(r.countries, ctx.country) &&
        (!r.language || r.language === ctx.language) &&
        !allowedKeys.has(normalize(r.text)),
    )
    .sort((a, b) => {
      const sa = [a.platforms.length, a.countries.length, a.language].filter(
        Boolean,
      ).length;
      const sb = [b.platforms.length, b.countries.length, b.language].filter(
        Boolean,
      ).length;
      return sb - sa || b.updated - a.updated;
    })
    .map((r) => r.text);
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const term of [...orgBanned, ...platformTerms]) {
    const key = normalize(term);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
    if (terms.length >= limit) break;
  }
  return terms;
}

// A supplied rewrite models the result of the bounded AI call. The demo never
// requests a model or sends a candidate to TTS. A null snapshot fails closed.
export function resolveLiveReply(
  snapshot: SafetyData | null,
  ctx: Context,
  original: string,
  rewrite?: Rewrite,
  options?: LiveReplyOptions,
) {
  const drop = { decision: "replyDropped", text: "" } as const;
  const fallback = () => {
    if (options?.fallbackMode === "pool" && original.trim()) {
      const pool = options.fallbackPool?.length
        ? options.fallbackPool
        : fallbackPoolForLanguage(ctx.language);
      const idx =
        (((options.fallbackIndex ?? 0) % pool.length) + pool.length) %
        pool.length;
      return { decision: "replyFallback", text: pool[idx]! } as const;
    }
    return drop;
  };
  if (!snapshot || !original.trim()) return fallback();
  const check = (text: string) => detect(snapshot, ctx, text);
  const first = check(original);
  if (first.status === "passed")
    return { decision: "replyPassed", text: original } as const;
  if (
    first.matched_rules.every((r) => r.exempt || !!r.replacement.trim()) &&
    first.highlights.every(
      (h) => !h.has_regex_hit && h.suggested_replacement,
    ) &&
    check(first.preview).status === "passed"
  )
    return { decision: "replyReplaced", text: first.preview } as const;
  if (
    rewrite?.text.trim() &&
    rewrite.elapsedMs >= 0 &&
    rewrite.elapsedMs <= 1000 &&
    check(rewrite.text).status === "passed"
  )
    return { decision: "replyRewritten", text: rewrite.text } as const;
  return fallback();
}
