"use client";
import { useRef, useState } from "react";
import { Button } from "@ai-live/ui";
import { Dialog } from "../admin/management-ui";
import { DesignLayer } from "../../shared/components/design-layer";
import { localized } from "../voices/types";
import { available, pairedVoice, partners } from "./validation";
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
  const [m, set] = useState(() => structuredClone(row.meta)),
    [lang, language] = useState("en"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [initial] = useState(() => JSON.stringify(row.meta));
  const [discard, setDiscard] = useState(false);
  const saveLock = useRef(false);
  const { t, dict } = ui;
  const dirty = JSON.stringify(m) !== initial;
  const stale = row.revision !== expected;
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
        <Select
          searchable
          label={t("contentLanguage")}
          items={[
            ...new Set([
              "en",
              "zh",
              "ja",
              ...dict.languages.filter((o) => o.enabled).map((o) => o.code),
              ...Object.keys(m.names),
            ]),
          ]}
          value={lang}
          set={language}
          display={(k) =>
            new Intl.DisplayNames(ui.locale, { type: "language" }).of(k) ?? k
          }
        />
        <Field label={t("name")}>
          <input
            value={m.names[lang] ?? ""}
            maxLength={80}
            required={lang === "en"}
            onChange={(e) =>
              set({ ...m, names: { ...m.names, [lang]: e.target.value } })
            }
          />
        </Field>
        <Field label={t("description")}>
          <textarea
            value={m.descriptions[lang] ?? ""}
            maxLength={200}
            onChange={(e) =>
              set({
                ...m,
                descriptions: { ...m.descriptions, [lang]: e.target.value },
              })
            }
          />
        </Field>
        {ui.data.templates.items.some(
          (r) => r.id !== row.id && r.meta.names.en === m.names.en,
        ) && <small className="tpl-warn">{t("duplicateName")}</small>}
        {(
          ["platforms", "categories", "styles", "regions", "languages"] as const
        ).map((k) => (
          <fieldset key={k} className="tpl-checks">
            <legend>{t(k)}</legend>
            {(k === "platforms"
              ? ["Shopee", "TikTok Shop"]
              : dict[k].filter((o) => o.enabled).map((o) => o.code)
            ).map((v) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={m[k].includes(v)}
                  onChange={() => toggle(k, v)}
                />
                {k === "platforms" ? v : ui.option(dict[k], v)}
              </label>
            ))}
          </fieldset>
        ))}
        {(["anchor", "voice"] as const).map((k) => {
          const items = (
            k === "anchor" ? ui.data.anchors.public : ui.data.voices.public
          ).filter(available);
          return (
            <div key={k} className="tpl-stack">
              <Select
                searchable
                label={t(k)}
                empty={t("unset")}
                items={items.map((o) => o.id)}
                value={m[k]}
                display={(id) =>
                  localized(items.find((x) => x.id === id)!.name, ui.locale)
                }
                set={(v) =>
                  set(
                    k === "anchor"
                      ? {
                          ...m,
                          anchor: v,
                          voice: pairedVoice(ui.data, v, m.voice),
                        }
                      : { ...m, voice: v },
                  )
                }
              />
              {m[k] && !items.some((x) => x.id === m[k]) && (
                <button type="button" onClick={() => set({ ...m, [k]: "" })}>
                  {t("clearPartner", { type: t(k) })}
                </button>
              )}
            </div>
          );
        })}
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
