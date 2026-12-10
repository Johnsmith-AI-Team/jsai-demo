"use client";
import { useState } from "react";
import { customerChannels } from "../../shared/data/fixtures";
import { Dialog } from "../admin/management-ui";
import { Checks } from "../admin/controls";
import { categories, type Rule } from "./data";
import { regexError, termError } from "./engine";
import { durations } from "./inbound";
import { countries } from "./validation";
import { LinkButton, Select, type SafetyUI } from "./ui";
export function RuleFields({
  ui,
  r,
  set,
  batch = false,
}: {
  ui: SafetyUI;
  r: Rule;
  set: (r: Rule) => void;
  batch?: boolean;
}) {
  const { t, languages, langName, countryName } = ui;
  const [manualMode, setManualMode] = useState(!!r.id);
  const patternIssue =
    !batch && r.mode === "regex" && r.text ? regexError(r.text) : "";
  const update = (values: Partial<Rule>) => set({ ...r, ...values } as Rule);
  return (
    <>
      {r.kind === "comment" && (
        <label>
          {t("name")}
          <input
            required
            maxLength={60}
            value={r.name}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
      )}
      {!batch && (
        <label>
          {t(r.kind === "word" ? "text" : "pattern")}
          <input
            required
            maxLength={r.mode === "regex" || r.kind === "comment" ? 200 : 100}
            value={r.text}
            onChange={(e) => update({ text: e.target.value })}
          />
        </label>
      )}
      <fieldset>
        <legend>{t("platform")}</legend>
        <Checks
          items={customerChannels.map((id) => ({ id, name: id }))}
          ids={r.platforms}
          change={(platforms) => update({ platforms })}
        />
      </fieldset>
      {r.kind === "word" && (
        <fieldset>
          <legend>{t("country")}</legend>
          <Checks
            items={countries.map((id) => ({ id, name: countryName(id) }))}
            ids={r.countries}
            change={(countries) => update({ countries })}
          />
        </fieldset>
      )}
      <div className="sf-grid">
        <Select
          searchable label={t("language")}
          value={r.language}
          items={
            r.language && !languages.includes(r.language)
              ? [...languages, r.language]
              : languages
          }
          name={langName}
          empty={t("allLanguages")}
          set={(language) =>
            update(
              r.kind === "word"
                ? {
                    language,
                    mode: manualMode
                      ? r.mode
                      : /^(zh|ja|th)(-|$)/.test(language)
                        ? "contains"
                        : "whole_word",
                  }
                : { language },
            )
          }
        />
        <Select
          label={t("mode")}
          value={r.mode}
          items={
            r.kind === "word"
              ? ["whole_word", "contains", "regex"]
              : ["contains", "exact", "regex"]
          }
          name={t}
          set={(mode) => {
            setManualMode(true);
            update({ mode: mode as Rule["mode"] });
          }}
        />
      </div>
      {r.mode === "regex" && (
        <>
          <small>{t("regexHint")}</small>
          {patternIssue && <p className="mg-error">{t(patternIssue)}</p>}
        </>
      )}
      {r.kind === "word" ? (
        <>
          <Select
            label={t("category")}
            value={r.category}
            empty={t("choose")}
            items={categories}
            name={t}
            set={(category) =>
              set({ ...r, category: category as typeof r.category })
            }
          />
          {!batch && (
            <label>
              {t("replacement")}
              <input
                maxLength={100}
                value={r.replacement}
                onChange={(e) => update({ replacement: e.target.value })}
              />
            </label>
          )}
        </>
      ) : (
        <>
          <small>
            {t("languageHint")} {t("widthHint")}
          </small>
          <div className="sf-grid">
            <Select
              label={t("action")}
              items={["filterOnly", "autoBan"]}
              name={t}
              value={r.auto ? "autoBan" : "filterOnly"}
              set={(v) => update({ auto: v === "autoBan" })}
            />
            <label>
              {t("priority")}
              <input
                required
                type="number"
                min={1}
                max={999}
                value={r.priority || ""}
                onChange={(e) => update({ priority: Number(e.target.value) })}
              />
            </label>
          </div>
          {r.auto && (
            <div className="sf-grid">
              <Select
                label={t("scopeBan")}
                value={r.scope}
                items={["room", "organization"]}
                name={t}
                set={(v) =>
                  update({
                    scope: v as typeof r.scope,
                    duration: v === "room" ? "session" : "24h",
                  })
                }
              />
              <Select
                label={t("duration")}
                value={r.duration}
                items={durations(r.scope, true)}
                name={t}
                set={(duration) =>
                  update({ duration: duration as typeof r.duration })
                }
              />
            </div>
          )}
        </>
      )}
      <label>
        {t("note")}
        <textarea
          rows={2}
          maxLength={300}
          value={r.note}
          onChange={(e) => update({ note: e.target.value })}
        />
      </label>
      <Select
        label={t("state")}
        items={["enabled", "disabled"]}
        name={t}
        value={r.enabled ? "enabled" : "disabled"}
        set={(v) => update({ enabled: v === "enabled" })}
      />
    </>
  );
}
export function RuleEditor({
  ui,
  initial,
  close,
}: {
  ui: SafetyUI;
  initial: Rule;
  close: () => void;
}) {
  const { t } = ui,
    [r, set] = useState(initial),
    [error, fail] = useState(""),
    [confirm, ask] = useState(false),
    [collision, acknowledgeCollision] = useState(false);
  const current =
    initial.id &&
    ui.data.safety[initial.kind === "word" ? "words" : "comments"].find(
      (v) => v.id === initial.id && !v.deleted,
    );
  const stale = !!initial.id && (!current || r.updated !== current.updated);
  return (
    <Dialog
      wide
      title={t(
        initial.id ? "edit" : r.kind === "word" ? "addWord" : "addComment",
      )}
      close={close}
      error={stale ? t(current ? "changedDraft" : "stale") : error}
      disabled={stale}
      submit={t(confirm ? "confirm" : "save")}
      save={async () => {
        if (
          r.kind === "word" &&
          r.mode !== "regex" &&
          !termError(r.text) &&
          [...r.text.trim().normalize("NFC")].length === 1 &&
          /[^\x00-\x7F]/u.test(r.text) &&
          !confirm
        ) {
          ask(true);
          fail(t("oneChar"));
          return;
        }
        const result = await ui.run({
          type: "saveRule",
          rule: r,
          confirmed: collision,
        });
        if (result.error) {
          fail(ui.errorText(result));
          ask(result.error === "collision");
          acknowledgeCollision(result.error === "collision");
        } else close();
      }}
    >
      {stale && current && (
        <LinkButton
          onClick={() => {
            set(current);
            fail("");
            ask(false);
            acknowledgeCollision(false);
          }}
        >
          {t("loadLatest")}
        </LinkButton>
      )}
      <RuleFields
        ui={ui}
        r={r}
        set={(next) => {
          set(next);
          fail("");
          ask(false);
          acknowledgeCollision(false);
        }}
      />
    </Dialog>
  );
}
