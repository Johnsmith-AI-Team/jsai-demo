import type { SafetyData } from "./data";
import { detect, type Context } from "./engine";
export type Rewrite = { text: string; elapsedMs: number };
// A supplied rewrite models the result of the bounded AI call. The demo never
// requests a model or sends a candidate to TTS. A null snapshot fails closed.
export function resolveLiveReply(
  snapshot: SafetyData | null,
  ctx: Context,
  original: string,
  rewrite?: Rewrite,
) {
  const fallback = { decision: "replyDropped", text: "" } as const;
  if (!snapshot || !original.trim()) return fallback;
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
    rewrite.elapsedMs <= 1500 &&
    check(rewrite.text).status === "passed"
  )
    return { decision: "replyRewritten", text: rewrite.text } as const;
  return fallback;
}
