"use client";
import { useRef, useState } from "react";
import { Button } from "@ai-live/ui";
import { Dialog } from "../admin/management-ui";
import { DesignLayer } from "../../shared/components/design-layer";
import { localized } from "../voices/types";
import {
  availableAnchor,
  availableVoice,
  pairedVoice,
  partners,
} from "./validation";
import { Field, Partners, Select, type UI } from "./ui";
import type { Template } from "./types";
export function MetadataDrawer({
  ui,
  row,
  expected,
  close,
  saved,
}: {
  ui: UI;
  row: Template;
  expected: number;
  close: () => void;
  saved: (v: number) => void;
}) {
  const [m, set] = useState(() => ({
      ...structuredClone(row.meta),
      internalNote: row.meta.internalNote ?? "",
    })),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [initial] = useState(() =>
    JSON.stringify({
      ...row.meta,
      internalNote: row.meta.internalNote ?? "",
    }),
  );
  const [discard, setDiscard] = useState(false);
  const saveLock = useRef(false);
  const { t, dict } = ui;
  const dirty = JSON.stringify(m) !== initial;
  const stale = row.revision !== expected;
  const isAllPlatforms = m.platforms.length === 0;
  function requestClose() {
    if (saveLock.current) return;
    if (dirty) setDiscard(true);
    else close();
  }
  const toggle = (k: "platforms" | keyof typeof dict, v: string) =>
    set({
      ...m,
      [k]: m[k].includes(v) ? m[k].filter((x) => x !== v) : [...m[k], v],
    });
  const categoryOptions = dict.categories.filter(
    (o) =>
      o.enabled ||
      row.meta.categories.includes(o.code) ||
      m.categories.includes(o.code),
  );
  const validAnchors = ui.data.anchors.public.filter(availableAnchor);
  const validVoices = ui.data.voices.public.filter(availableVoice);
  return (
    <DesignLayer
      kind="drawer"
      title={t("metadata")}
      close={requestClose}
      eyebrow={row.code}
    >
      <form
        className="tpl-form scroll-area"
        onSubmit={async (e) => {
          e.preventDefault();
          if (saveLock.current || stale) return;
          saveLock.current = true;
          wait(true);
          const r = await ui.run({
            op: "metadata",
            id: row.id,
            expected,
            meta: m,
          });
          saveLock.current = false;
          wait(false);
          if (r.error) fail(ui.label(r.error));
          else {
            saved(r.revision!);
            close();
          }
        }}
      >
        <p className="tpl-note">{t("immediate")}</p>
        {stale && (
          <p role="alert" className="tpl-warn">
            {t("conflictError")}
          </p>
        )}
        <Field label={t("englishName")}>
          <input
            value={m.names.en ?? ""}
            maxLength={80}
            required
            onChange={(e) =>
              set({ ...m, names: { ...m.names, en: e.target.value } })
            }
          />
        </Field>
        {ui.data.templates.items.some(
          (r) =>
            r.id !== row.id &&
            (r.meta.names.en ?? "").trim().toLowerCase() ===
              (m.names.en ?? "").trim().toLowerCase() &&
            !!(m.names.en ?? "").trim(),
        ) && <small className="tpl-warn">{t("duplicateName")}</small>}
        <Field label={t("chineseName")}>
          <input
            value={m.names.zh ?? ""}
            maxLength={80}
            onChange={(e) =>
              set({ ...m, names: { ...m.names, zh: e.target.value } })
            }
          />
        </Field>
        <div className="tpl-note-field">
          <Field label={t("internalNote")}>
            <textarea
              rows={3}
              value={m.internalNote}
              maxLength={300}
              placeholder={t("internalNotePlaceholder")}
              onChange={(e) => set({ ...m, internalNote: e.target.value })}
            />
          </Field>
          <span className="tpl-field-counter">
            {m.internalNote.length} / 300
          </span>
        </div>
        <fieldset className="tpl-platform-fieldset">
          <legend>{t("platformMode")}</legend>
          <div
            className="tpl-platform-mode"
            role="group"
            aria-label={t("platformMode")}
          >
            <button
              type="button"
              aria-pressed={isAllPlatforms}
              onClick={() => set({ ...m, platforms: [] })}
            >
              {t("allPlatforms")}
            </button>
            <button
              type="button"
              aria-pressed={!isAllPlatforms}
              onClick={() => {
                if (isAllPlatforms)
                  set({ ...m, platforms: [...ui.channels] });
              }}
            >
              {t("specifiedPlatforms")}
            </button>
          </div>
          {isAllPlatforms ? (
            <p className="tpl-info-tip">{t("allPlatformsHint")}</p>
          ) : (
            <div className="tpl-checks">
              {ui.channels.map((p) => (
                <label key={p}>
                  <input
                    type="checkbox"
                    checked={m.platforms.includes(p)}
                    onChange={() => toggle("platforms", p)}
                  />
                  {ui.channelName(p)}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <fieldset className="tpl-checks">
          <legend>{t("categories")}</legend>
          {categoryOptions.map((o) => (
            <label key={o.code}>
              <input
                type="checkbox"
                checked={m.categories.includes(o.code)}
                onChange={() => toggle("categories", o.code)}
              />
              {localized(o.name, ui.locale)}
              {!o.enabled && (
                <em className="tpl-disabled-chip">{t("disabledTag")}</em>
              )}
            </label>
          ))}
        </fieldset>
        <fieldset className="tpl-checks">
          <legend>{t("styles")}</legend>
          {dict.styles
            .filter((o) => o.enabled)
            .map((o) => (
              <label key={o.code}>
                <input
                  type="checkbox"
                  checked={m.styles.includes(o.code)}
                  onChange={() => toggle("styles", o.code)}
                />
                {localized(o.name, ui.locale)}
              </label>
            ))}
        </fieldset>
        <fieldset className="tpl-checks">
          <legend>{t("regions")}</legend>
          {ui.countries.map((code) => (
            <label key={code}>
              <input
                type="checkbox"
                checked={m.regions.includes(code)}
                onChange={() => toggle("regions", code)}
              />
              {ui.countryName(code)} ({code})
            </label>
          ))}
        </fieldset>
        <fieldset className="tpl-checks">
          <legend>{t("languages")}</legend>
          {dict.languages
            .filter((o) => o.enabled)
            .map((o) => (
              <label key={o.code}>
                <input
                  type="checkbox"
                  checked={m.languages.includes(o.code)}
                  onChange={() => toggle("languages", o.code)}
                />
                {localized(o.name, ui.locale)}
              </label>
            ))}
        </fieldset>
        <div className="tpl-stack">
          <Select
            searchable
            label={t("anchor")}
            empty={t("unset")}
            items={validAnchors.map((o) => o.id)}
            value={m.anchor}
            display={(id) => {
              const a = validAnchors.find((x) => x.id === id);
              if (!a) return id;
              const framing = a.framingMeta?.framingType
                ? " · " + ui.label(a.framingMeta.framingType)
                : "";
              return localized(a.name, ui.locale) + framing;
            }}
            set={(v) =>
              set({
                ...m,
                anchor: v,
                voice: pairedVoice(ui.data, v, m.voice),
              })
            }
          />
          <p className="tpl-note">{t("anchorFilterHint")}</p>
          {m.anchor && !validAnchors.some((x) => x.id === m.anchor) && (
            <button type="button" onClick={() => set({ ...m, anchor: "" })}>
              {t("clearPartner", { type: t("anchor") })}
            </button>
          )}
        </div>
        <div className="tpl-stack">
          <Select
            searchable
            label={t("voice")}
            empty={t("unset")}
            items={validVoices.map((o) => o.id)}
            value={m.voice}
            display={(id) => {
              const v = validVoices.find((x) => x.id === id);
              return v ? localized(v.name, ui.locale) : id;
            }}
            set={(v) => set({ ...m, voice: v })}
          />
          {m.voice && !validVoices.some((x) => x.id === m.voice) && (
            <button type="button" onClick={() => set({ ...m, voice: "" })}>
              {t("clearPartner", { type: t("voice") })}
            </button>
          )}
        </div>
        <Partners ui={ui} meta={m} />
        {partners(ui.data, m).mismatch && (
          <p className="tpl-warn">{t("mismatch")}</p>
        )}
        <Select
          label={t("interaction")}
          items={["off", "qa", "qa_ai", "ai"]}
          empty={t("unset")}
          value={m.interaction}
          set={(v) => set({ ...m, interaction: v })}
          display={ui.label}
        />
        <Select
          label={t("badge")}
          items={["recommended", "hot", "newBadge"]}
          empty={t("unset")}
          value={m.badge}
          set={(v) => set({ ...m, badge: v })}
          display={ui.label}
        />
        <Field label={t("weight")}>
          <input
            type="number"
            min={0}
            max={9999}
            value={m.weight}
            onChange={(e) => set({ ...m, weight: Number(e.target.value) })}
          />
        </Field>
        {error && (
          <p role="alert" className="tpl-warn">
            {error}
          </p>
        )}
        <Button disabled={busy || stale || !dirty} type="submit">
          {t("saveMeta")}
        </Button>
      </form>
      {discard && (
        <Dialog
          title={t("discardMeta")}
          close={() => setDiscard(false)}
          submit={t("confirm")}
          save={async () => close()}
        >
          <p>{t("discardMetaNote")}</p>
        </Dialog>
      )}
    </DesignLayer>
  );
}
