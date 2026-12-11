"use client";
import { useMemo, useState } from "react";
import { RefreshCw, Sparkles } from "lucide-react";
import { useTranslations } from "@ai-live/i18n/react";
import type { SafetyData } from "./data";
import type { Context } from "./engine";
import { promptGuardTerms, resolveLiveReply } from "./live-reply";
import { Select } from "./ui";
export function LivePreview({
  data,
  ctx,
  text,
}: {
  data: SafetyData;
  ctx: Context;
  text: string;
}) {
  const t = useTranslations("safety"),
    [rewrite, setRewrite] = useState(""),
    [condition, setCondition] = useState("localSnapshot"),
    [fallbackMode, setFallbackMode] = useState<"pool" | "drop">("pool"),
    [fallbackIndex, setFallbackIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const guardTerms = useMemo(
    () => (open ? promptGuardTerms(data, ctx, 10) : []),
    [open, data, ctx],
  );
  const result =
    open &&
    resolveLiveReply(
      condition === "noSnapshot" ? null : data,
      ctx,
      text,
      {
        text: rewrite,
        elapsedMs: condition === "rewriteTimeout" ? 1001 : 100,
      },
      { fallbackMode, fallbackIndex },
    );
  const tone = !result
    ? "pass"
    : result.decision === "replyPassed" ||
        result.decision === "replyReplaced" ||
        result.decision === "replyRewritten"
      ? "pass"
      : result.decision === "replyFallback"
        ? "fallback"
        : "drop";
  return (
    <details
      className="sf-disclosure"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{t("livePreview")}</summary>
      {result && (
        <div className="sf-results">
          {guardTerms.length > 0 && (
            <div className="sf-prompt-guard">
              <div className="sf-prompt-guard-head">
                <Sparkles size={14} aria-hidden="true" />
                <strong>{t("promptGuard", { n: guardTerms.length })}</strong>
              </div>
              <small>{t("promptGuardHint")}</small>
              <div className="sf-prompt-chips">
                {guardTerms.map((term) => (
                  <span key={term}>{term}</span>
                ))}
              </div>
            </div>
          )}
          <div className="sf-grid">
            <Select
              label={t("simulationState")}
              value={condition}
              set={setCondition}
              items={["localSnapshot", "rewriteTimeout", "noSnapshot"]}
              name={t}
            />
            <Select
              label={t("fallbackMode")}
              value={fallbackMode}
              set={(v) => setFallbackMode(v as "pool" | "drop")}
              items={["pool", "drop"]}
              name={(k) => t(k === "pool" ? "fallbackPool" : "fallbackDrop")}
            />
          </div>
          <label>
            {t("rewriteCandidate")}
            <textarea
              rows={2}
              maxLength={5000}
              value={rewrite}
              onChange={(e) => setRewrite(e.target.value)}
            />
          </label>
          <div className="sf-fallback-row">
            <strong
              className="sf-live-decision"
              data-tone={tone}
              role="status"
            >
              {t(result.decision)}
            </strong>
            {result.decision === "replyFallback" && (
              <button
                type="button"
                className="sf-rotate-btn"
                onClick={() => setFallbackIndex((i) => i + 1)}
              >
                <RefreshCw size={13} aria-hidden="true" />
                {t("rotateFallback")}
              </button>
            )}
          </div>
          {result.text && <p className="sf-script">{result.text}</p>}
        </div>
      )}
    </details>
  );
}
