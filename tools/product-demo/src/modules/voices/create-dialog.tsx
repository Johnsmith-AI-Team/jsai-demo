"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { useScenario } from "../../shared/scenario/scenario-context";
import { useFrame } from "../../shared/components/frame-context";
import { commitRecording } from "./files";
import { Dialog } from "../admin/management-ui";
import { UploadClip, useDictionary } from "./audio-ui";
import { defaultLanguage, type Application, type Workspace } from "./types";
import { duplicate, normalized, orgCredits, submit, type Draft } from "./model";
import { editVoices } from "./store";
export function CreateDialog({
  w,
  original,
  open,
  close,
}: {
  w: Workspace;
  original?: Application;
  open: (id: string) => void;
  close: () => void;
}) {
  const s = useAccess(),
    { notify } = useScenario(),
    { caseId } = useFrame(),
    t = useTranslations("voice"),
    dict = useDictionary();
  const [d, change] = useState<Draft>(() => ({
    name: original?.name ?? "",
    description: original?.description ?? "",
    gender: original?.gender ?? "",
    lang:
      original?.lang ??
      defaultLanguage(s.voices, s.customers.find((x) => x.id === w.org)!.lang),
    authorized: false,
    clip: original?.clip,
    retryId: original?.id,
    fault: caseId === "voice-timeout" ? "timeout" : undefined,
  }));
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const update = (patch: Partial<Draft>) => {
    change((old) => ({ ...old, ...patch }));
    fail("");
  };
  const clash = duplicate(s, w.org, d.name, original?.voice),
    left = orgCredits(s, w.org);
  const languages = dict.choices("languages");
  const languageReady = languages.some((o) => o.id === d.lang);
  const missing = [
    (!normalized(d.name) || clash) && "name",
    !d.gender && "gender",
    !languageReady && "lang",
    !d.clip && "sourceAudio",
    !d.authorized && "agreeShort",
  ].filter((k): k is string => !!k);
  const valid = !missing.length && left > 0;
  const first = missing[0];
  const selectors: Record<string, string> = {
    name: "[data-initial-focus]",
    gender: 'input[type="radio"]',
    lang: "select",
    sourceAudio: ".vm-drop button",
    agreeShort: ".vm-check input",
  };

  return (
    <Dialog
      wide
      title={t(original ? "reapply" : "create")}
      close={close}
      dirty={d.clip !== original?.clip}
      disabled={!valid || busy}
      submit={t("submit")}
      footer={
        <div role="status" className="vm-field-hint">
          {!left ? (
            <span className="vm-red">{t("noCredit")}</span>
          ) : busy ? (
            t("checking")
          ) : first ? (
            <button
              type="button"
              className="mg-link"
              title={t("jumpToMissing")}
              onClick={(e) => {
                const target = e.currentTarget.form?.querySelector<HTMLElement>(
                  selectors[first]!,
                );
                target?.focus({ preventScroll: true });
                target?.scrollIntoView({
                  block: "center",
                  behavior: matchMedia("(prefers-reduced-motion: reduce)")
                    .matches
                    ? "instant"
                    : "smooth",
                });
              }}
            >
              {t("missingFields")} · {t(first)} ↑
            </button>
          ) : (
            <span>{t("cost")}</span>
          )}
        </div>
      }
      error={error && t(error)}
      save={async () => {
        const id = "VT-" + crypto.randomUUID().slice(0, 8).toUpperCase();
        const result = await commitRecording(d.clip, () =>
          editVoices((draft) => submit(draft, w, d, id, Date.now())),
        );
        if (result) return fail(result);
        close();
        open(id);
        notify(t("submitted"));
      }}
    >
      <div className="vm-stack vm-create">
        <div className="vm-between vm-create-meta">
          <span>{t("createHint")}</span>
          <span className="vm-slot" data-empty={!left}>
            {t("remaining", { n: left })}
          </span>
        </div>
        <section className="vm-form-section vm-stack">
          <h3>{t("info")}</h3>
          <label>
            {t("name")} *
            <input
              data-initial-focus
              placeholder={t("namePlaceholder")}
              required
              maxLength={40}
              value={d.name}
              aria-invalid={clash}
              onChange={(e) => update({ name: e.target.value })}
            />
            {clash && (
              <small role="alert" className="vm-red">
                {t("duplicate")}
              </small>
            )}
          </label>
          <div className="vm-grid">
            <fieldset>
              <legend>{t("gender")} *</legend>
              <div className="vm-line">
                {(["female", "male"] as const).map((k) => (
                  <label key={k}>
                    <input
                      required
                      type="radio"
                      name="gender"
                      checked={d.gender === k}
                      onChange={() => update({ gender: k })}
                    />
                    {t(k)}
                  </label>
                ))}
              </div>
            </fieldset>
            <label>
              {t("lang")} *
              <DemoSelect
                searchable
                required
                value={d.lang}
                onChange={(e) => update({ lang: e.target.value })}
              >
                {dict.options("languages", d.lang)}
              </DemoSelect>
              {!languageReady && (
                <small className="vm-red" role="alert">
                  {t(languages.length ? "pickNewLang" : "noLanguages")}
                </small>
              )}
            </label>
          </div>
          <label>
            {t("description")} · {d.description.length}/100
            <input
              maxLength={100}
              value={d.description}
              onChange={(e) => update({ description: e.target.value })}
            />
          </label>
        </section>
        <section className="vm-form-section vm-stack">
          <h3>{t("sourceAudio")} *</h3>
          <UploadClip
            lang={d.lang}
            clip={d.clip}
            change={(clip, loading) => {
              update({ clip, authorized: false });
              wait(!!loading);
            }}
          />
        </section>
        <label className="vm-check">
          <input
            type="checkbox"
            required
            disabled={busy}
            checked={d.authorized}
            onChange={(e) => update({ authorized: e.target.checked })}
          />
          {t("authorization")}
        </label>
      </div>
    </Dialog>
  );
}
