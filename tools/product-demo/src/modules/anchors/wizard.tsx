"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Image as ImageIcon, ScanLine } from "lucide-react";
import { useLocale } from "@ai-live/i18n/react";
import { DesignLayer } from "../../shared/components/design-layer";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { balance } from "../../shared/scenario/entitlements";
import { timecode } from "../voices/common";
import { enabled, localized, type Workspace } from "../voices/types";
import { effective, available, locked, validPhoto } from "./rules";
import {
  State,
  Action,
  Select,
  Tick,
  Confirm,
  useText,
  useWrite,
} from "./common";
import { FaceInput } from "./media-ui";
import { customerAction } from "./customer-model";
import type { Clone } from "./types";
export function Wizard({
  a,
  w,
  close,
}: {
  a: Clone;
  w: Workspace;
  close: () => void;
}) {
  const t = useText(),
    s = useAccess(),
    locale = useLocale(),
    write = useWrite(),
    pool = a.clips.filter((c) => !available(c) && c.review !== "rejected");
  const [step, set] = useState(1),
    [ids, select] = useState(pool.map((c) => c.id)),
    [cfg, config] = useState(structuredClone(a.config)),
    [consent, agree] = useState(false),
    [discard, askDiscard] = useState(false),
    [submitting, setSubmitting] = useState(false);
  const lock = useRef(false),
    heading = useRef<HTMLHeadingElement>(null),
    lastStep = useRef(step);
  useEffect(() => {
    if (lastStep.current !== step)
      heading.current?.focus({ preventScroll: true });
    lastStep.current = step;
  }, [step]);
  const dirty =
    step !== 1 ||
    consent ||
    JSON.stringify(cfg) !== JSON.stringify(a.config) ||
    ids.length !== pool.length;
  function dismiss() {
    if (!lock.current) {
      if (dirty) askDiscard(true);
      else close();
    }
  }
  const limits = effective(s.anchors, w.org),
    chosen = pool.filter((c) => ids.includes(c.id)),
    main =
      chosen.find(
        (c) => c.id === cfg.main && c.seconds >= limits.mainSeconds,
      ) ?? chosen.find((c) => c.seconds >= limits.mainSeconds),
    slots = balance(s, w.org, "cloned_anchor_slots"),
    total = a.clips.filter(available).length + chosen.length;
  const first =
      !!chosen.length &&
      ids.length === chosen.length &&
      (locked(a) || !!main) &&
      total <= limits.train,
    langOk =
      !cfg.asr ||
      enabled(s.voices.languages).some((l) => l.code === cfg.language),
    second = (!cfg.multiFace || validPhoto(cfg.photo)) && langOk;
  return (
    <DesignLayer
      kind="drawer"
      name="anchor-wizard"
      title={t("wizard")}
      close={dismiss}
    >
      <div className="an-wizard">
        <header className="an-step-header">
          <strong>{a.name}</strong>
          <ol className="an-steps" aria-label={t("wizard")}>
            {["stepSelect", "stepSetup", "stepConsent"].map((label, i) => (
              <li
                key={label}
                aria-current={i + 1 === step ? "step" : undefined}
                data-done={i + 1 < step}
              >
                <span aria-hidden="true">
                  {i + 1 < step ? <Check size={13} /> : i + 1}
                </span>
                {t(label)}
              </li>
            ))}
          </ol>
        </header>
        <div className="an-step-body an-stack scroll-area" key={step}>
          <h3 tabIndex={-1} ref={heading}>
            {t("step" + step)}
          </h3>
          {step === 1 && (
            <>
              {!locked(a) && (
                <p className={!main ? "mc-danger" : ""}>
                  {t(main && chosen.length === 1 ? "mainReady" : "mainHint", {
                    n: limits.mainSeconds,
                  })}
                </p>
              )}
              {chosen.length > 0 &&
                chosen.every((c) => c.review === "approved") && (
                  <p>{t("skipReview")}</p>
                )}
              {ids.length !== chosen.length && (
                <div className="an-alert" role="alert">
                  {t("selectionChanged")}{" "}
                  <Action
                    label="reviewRemaining"
                    onClick={() => select(chosen.map((c) => c.id))}
                  />
                </div>
              )}
              {pool.length > 1 && (
                <div className="an-row">
                  <small>{t("selectedCount", { n: chosen.length })}</small>
                  <Action
                    label={
                      chosen.length === pool.length
                        ? "clearSelection"
                        : "selectAll"
                    }
                    onClick={() =>
                      select(
                        chosen.length === pool.length
                          ? []
                          : pool.map((c) => c.id),
                      )
                    }
                  />
                </div>
              )}
              {pool.map((c) => (
                <label
                  key={c.id}
                  className="an-clip an-clip-choice"
                  data-selected={ids.includes(c.id)}
                >
                  <input
                    type="checkbox"
                    checked={ids.includes(c.id)}
                    onChange={(e) =>
                      select(
                        e.target.checked
                          ? [...ids, c.id]
                          : ids.filter((x) => x !== c.id),
                      )
                    }
                  />
                  {c.file}
                  <small>
                    {timecode(c.seconds)}
                    {c.id === main?.id && <> · {t("main")}</>}
                  </small>
                  <State value={c.review} />
                </label>
              ))}
              {total > limits.train && (
                <p className="mc-danger">{t("trainLimit")}</p>
              )}
            </>
          )}
          {step === 2 && (
            <fieldset className="an-stack" disabled={locked(a)}>
              {locked(a) && (
                <p>
                  {t("locked")} · {cfg.faceFeatureId}
                </p>
              )}
              {locked(a) ? (
                <p className="an-slot">
                  {t("background")} · {t(cfg.mode)}
                </p>
              ) : (
                <fieldset className="an-backdrops">
                  <legend>{t("chooseBackdrop")}</legend>
                  {(["scene", "green"] as const).map((mode) => {
                    const Icon = mode === "scene" ? ImageIcon : ScanLine;
                    return (
                      <label key={mode} data-active={cfg.mode === mode}>
                        <input
                          type="radio"
                          name="anchor-backdrop"
                          value={mode}
                          checked={cfg.mode === mode}
                          onChange={() => config({ ...cfg, mode })}
                        />
                        <Icon aria-hidden="true" size={19} />
                        <span>
                          <strong>
                            {t(mode === "scene" ? "scene" : "transparent")}
                          </strong>
                          <small>
                            {t(
                              mode === "scene"
                                ? "keepSceneHelp"
                                : "useGreenHelp",
                            )}
                          </small>
                        </span>
                      </label>
                    );
                  })}
                </fieldset>
              )}
              <FaceInput config={cfg} change={config} />
              <Tick
                label="asr"
                value={cfg.asr}
                change={(v) => config({ ...cfg, asr: v })}
              />
              <small>{t("asrHelp")}</small>
              {cfg.asr && (
                <Select
                  label="language"
                  value={cfg.language}
                  values={enabled(s.voices.languages).map((x) => x.code)}
                  display={(key) =>
                    localized(
                      s.voices.languages.find((x) => x.code === key)!.name,
                      locale,
                    )
                  }
                  change={(language) => config({ ...cfg, language })}
                />
              )}
            </fieldset>
          )}
          {step === 3 && (
            <>
              <p>
                {t(a.paid ? "expandCost" : "initialCost", {
                  n: a.paid ? total : slots,
                  max: limits.train,
                })}
              </p>
              <Tick label="legal" value={consent} change={agree} />
              {!a.paid && !slots && <p className="mc-danger">{t("noSlots")}</p>}
            </>
          )}
          {step > 1 && !first && (
            <p className="an-alert" role="alert">
              {t("checkSelection")}
            </p>
          )}
          {step >= 2 && !langOk && (
            <p className="an-alert" role="alert">
              {t("languageRequired")}
            </p>
          )}
        </div>
        <div className="an-wizard-footer">
          {step > 1 && (
            <Action
              label="previous"
              disabled={submitting}
              onClick={() => set(step - 1)}
            />
          )}
          {step < 3 ? (
            <Action
              label="next"
              primary
              disabled={!first || (step === 2 && !second)}
              onClick={() => set(step + 1)}
            />
          ) : (
            <Action
              label={submitting ? "submitting" : "submit"}
              primary
              disabled={
                submitting ||
                !consent ||
                !first ||
                !second ||
                (!a.paid && !slots)
              }
              onClick={async () => {
                if (lock.current) return;
                lock.current = true;
                setSubmitting(true);
                try {
                  if (
                    await write(
                      (d) =>
                        customerAction(d, w, a.id, {
                          op: "submit",
                          ids,
                          consent,
                          config: { ...cfg, main: main?.id ?? cfg.main },
                        }),
                      "submitted",
                    )
                  )
                    close();
                } finally {
                  lock.current = false;
                  setSubmitting(false);
                }
              }}
            />
          )}
        </div>
      </div>
      {discard && (
        <Confirm
          label="discardWizard"
          close={() => askDiscard(false)}
          run={async () => {
            close();
            return true;
          }}
        >
          {t("discardWizardHint")}
        </Confirm>
      )}
    </DesignLayer>
  );
}
