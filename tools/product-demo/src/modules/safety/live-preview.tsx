"use client";
import { useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import type { SafetyData } from "./data";
import type { Context } from "./engine";
import { resolveLiveReply } from "./live-reply";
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
    [condition, setCondition] = useState("localSnapshot");
  const [open, setOpen] = useState(false);
  const result =
    open &&
    resolveLiveReply(condition === "noSnapshot" ? null : data, ctx, text, {
      text: rewrite,
      elapsedMs: condition === "rewriteTimeout" ? 1501 : 100,
    });
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t("livePreview")}</summary>
      {result && (
        <div className="sf-results">
          <Select
            label={t("simulationState")}
            value={condition}
            set={setCondition}
            items={["localSnapshot", "rewriteTimeout", "noSnapshot"]}
            name={t}
          />
          <label>
            {t("rewriteCandidate")}
            <textarea
              rows={2}
              maxLength={5000}
              value={rewrite}
              onChange={(e) => setRewrite(e.target.value)}
            />
          </label>
          <strong role="status">{t(result.decision)}</strong>
          {result.text && <p className="sf-script">{result.text}</p>}
        </div>
      )}
    </details>
  );
}
