"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { customerChannels } from "../../shared/data/fixtures";
import { Dialog } from "../admin/management-ui";
import { Checks } from "../admin/controls";
import { categories, type Rule } from "./data";
import { regexError, termError } from "./engine";
import { durations } from "./inbound";
import { countries } from "./validation";
import { LinkButton, Select, type SafetyUI } from "./ui";
function ScopePicker({
  ui,
  label,
  all,
  items,
  selected,
  change,
}: {
  ui: SafetyUI;
  label: string;
  all: string;
  items: { id: string; name: string }[];
  selected: string[];
  change: (ids: string[]) => void;
}) {
  const { t } = ui;
  const root = useRef<HTMLDetailsElement>(null);
  const [query, search] = useState("");
  const [open, show] = useState(false);
  const term = query.trim().normalize("NFKC").toLowerCase();
  const visible = items.filter((item) =>
    (item.name + " " + item.id).normalize("NFKC").toLowerCase().includes(term),
  );
  const names = selected.map(
    (id) => items.find((item) => item.id === id)?.name ?? id,
  );
  const selection =
    names.length > 1
      ? t("scopeSelection", { first: names[0]!, n: names.length - 1 })
      : (names[0] ?? all);
  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (
        event.target instanceof Node &&
        root.current &&
        !root.current.contains(event.target)
      )
        root.current.open = false;
    };
    document.addEventListener("click", outside);
    return () => document.removeEventListener("click", outside);
  }, [open]);
  return (
    <div className="sf-scope-field">
      <span>{label}</span>
      <details
        ref={root}
        className="sf-scope-picker"
        onToggle={(e) => {
          show(e.currentTarget.open);
          if (!e.currentTarget.open) search("");
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Escape" &&
            e.currentTarget.open &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault();
            e.stopPropagation();
            e.currentTarget.open = false;
            e.currentTarget.querySelector("summary")?.focus();
          }
        }}
      >
        <summary aria-label={label + " · " + (names.join(", ") || all)}>
          <span title={names.join(" · ") || all}>{selection}</span>
          <ChevronDown size={14} />
        </summary>
        <div className="sf-scope-options">
          {items.length > 4 && (
            <input
              type="search"
              aria-label={label + " · " + t("search")}
              placeholder={t("search")}
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          )}
          <Checks items={visible} ids={selected} change={change} />
          {!visible.length && <small>{t("noResults")}</small>}
          {selected.length > 0 && (
            <LinkButton onClick={() => change([])}>
              {t("clearChoices")}
            </LinkButton>
          )}
        </div>
      </details>
    </div>
  );
}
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
    <div className="sf-rule-fields">
      <h3 className="sf-section-title">{t("ruleDefinition")}</h3>
      {r.kind === "comment" && (
        <label>
          {t("name")}
          <input
            data-initial-focus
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
            data-initial-focus={r.kind === "word" || undefined}
            required
            maxLength={r.mode === "regex" || r.kind === "comment" ? 200 : 100}
            value={r.text}
            onChange={(e) => update({ text: e.target.value })}
          />
        </label>
      )}
      <fieldset className="sf-mode-group">
        <legend>{t("mode")}</legend>
        <div className="sf-modes">
          {(r.kind === "word"
            ? (["whole_word", "contains", "regex"] as const)
            : (["contains", "exact", "regex"] as const)
          ).map((mode) => (
            <label key={mode}>
              <input
                type="radio"
                name="safety-match-mode"
                checked={r.mode === mode}
                onChange={() => {
                  setManualMode(true);
                  update({ mode });
                }}
              />
              {t(mode)}
            </label>
          ))}
        </div>
      </fieldset>
      {r.mode === "regex" && (
        <>
          <small>{t("regexHint")}</small>
          {patternIssue && <p className="mg-error">{t(patternIssue)}</p>}
        </>
      )}
      <section className="sf-form-section">
        <header>
          <h3>{t("scope")}</h3>
          <small>{t("scopeGuide")}</small>
        </header>
        <div className="sf-grid">
          <ScopePicker
            ui={ui}
            label={t("platform")}
            all={t("allPlatforms")}
            items={customerChannels.map((id) => ({ id, name: id }))}
            selected={r.platforms}
            change={(platforms) => update({ platforms })}
          />
          {r.kind === "word" && (
            <ScopePicker
              ui={ui}
              label={t("country")}
              all={t("allCountries")}
              items={countries.map((id) => ({ id, name: countryName(id) }))}
              selected={r.countries}
              change={(countries) => update({ countries })}
            />
          )}
          <Select
            searchable
            label={t("language")}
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
        </div>
      </section>
      <h3 className="sf-section-title">{t("disposition")}</h3>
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
      <label className="sf-rule-switch mg-switch">
        <span>{t("state")}</span>
        <input
          role="switch"
          type="checkbox"
          checked={r.enabled}
          onChange={(e) => update({ enabled: e.target.checked })}
        />
        {t(r.enabled ? "enabled" : "disabled")}
      </label>
    </div>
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
      dirty={r !== initial && r !== current}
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
