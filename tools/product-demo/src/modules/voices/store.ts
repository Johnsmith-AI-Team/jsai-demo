"use client";
import { useEffect, useEffectEvent } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { useScenario } from "../../shared/scenario/scenario-context";
import { anchorDeadline, advanceAnchors } from "../anchors/model";
import { nextDeadline } from "./previews";
import {
  useAccess,
  writeAssetTransaction,
} from "../../shared/scenario/admin-access-store";
import { advance } from "./model";
export async function editVoices(
  reduce: Parameters<typeof writeAssetTransaction>[0],
) {
  const result = await writeAssetTransaction(reduce);
  return result.ok
    ? null
    : result.error === "saveFailed"
      ? "storageError"
      : result.error;
}
export function useTrainingClock() {
  const data = useAccess();
  const due = Math.min(nextDeadline(data.voices), anchorDeadline(data));
  const t = useTranslations("voice"),
    { notify } = useScenario();
  const onError = useEffectEvent(() => notify(t("clockPaused")));
  useEffect(() => {
    if (!Number.isFinite(due)) return;
    let gone = false,
      working = false,
      backoff = 0;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(tick, Math.max(backoff, due - Date.now() + 20));
    };
    async function tick() {
      if (gone || working) return;
      if (Date.now() < due) return schedule();
      working = true;
      const problem = await editVoices((s) => {
        const now = Date.now();
        // Another window may have already processed this deadline.
        if (Math.min(nextDeadline(s.voices), anchorDeadline(s)) > now) return "alreadyHandled";
        advanceAnchors(s, now);
        return nextDeadline(s.voices) <= now ? advance(s, now) : null;
      });
      working = false;
      if (gone || !problem || problem === "alreadyHandled") return;
      if (!backoff) onError();
      backoff = Math.min(30000, backoff * 2 || 1500);
      schedule();
    }
    schedule();
    window.addEventListener("focus", tick);
    return () => {
      gone = true;
      clearTimeout(timer);
      window.removeEventListener("focus", tick);
    };
  }, [due]);
}
