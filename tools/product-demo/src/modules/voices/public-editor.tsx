"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { commitRecording } from "./files";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { CustomerPicker, Dialog, useManagement } from "../admin/management-ui";
import { Users } from "lucide-react";
import { audience } from "./access";
import { Checks } from "../admin/controls";
import { useScenario } from "../../shared/scenario/scenario-context";
import { Source, UploadClip, useDictionary } from "./audio-ui";
import { savePublic, trainPublic } from "./public-model";
import { normalized } from "./model";
import { editVoices } from "./store";
import type { PublicFields, PublicTrainFields, PublicVoice } from "./types";

const editSections = ["infoSection", "tagsSection", "scope"] as const;

function SectionNav() {
  const t = useTranslations("voice");
  const bar = useRef<HTMLElement>(null);
  const [active, set] = useState(0);
  useLayoutEffect(() => {
    const node = bar.current!,
      body = node.parentElement!;
    const targets = Array.from(
      body.querySelectorAll<HTMLElement>("[data-editor-section]"),
    );
    const measure = () => {
      const top = node.getBoundingClientRect().bottom;
      const bottom = body.getBoundingClientRect().bottom;
      const field = document.activeElement;
      if (field) {
        const bounds = field.getBoundingClientRect();
        const focused = targets.findIndex((section) => section.contains(field));
        if (
          focused >= 0 &&
          bounds.top >= top - 1 &&
          bounds.top < bottom &&
          (field === targets[focused] || bounds.bottom <= bottom + 1)
        ) {
          set(focused);
          return;
        }
      }
      const end =
        body.scrollTop > 0 &&
        body.scrollHeight - body.clientHeight - body.scrollTop < 2;
      const visible = targets.filter(
        (el) => el.getBoundingClientRect().top <= top + 22,
      );
      set(end ? targets.length - 1 : Math.max(0, visible.length - 1));
    };
    const observer = new ResizeObserver(measure);
    for (const el of [body, ...targets]) observer.observe(el);
    body.addEventListener("focusin", measure);
    body.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      body.removeEventListener("focusin", measure);
      body.removeEventListener("scroll", measure);
    };
  }, []);
  return (
    <nav
      ref={bar}
      aria-label={t("editorNavigation")}
      className="vm-section-nav"
    >
      {editSections.map((key, i) => (
        <button
          type="button"
          key={key}
          aria-current={active === i ? "location" : undefined}
          onClick={() => {
            const node = bar.current;
            const body = node?.parentElement;
            const target = body?.querySelectorAll<HTMLElement>(
              "[data-editor-section]",
            )[i];
            if (!node || !body || !target) return;
            target.focus({ preventScroll: true });
            set(i);
            body.scrollTo({
              top:
                body.scrollTop +
                target.getBoundingClientRect().top -
                node.getBoundingClientRect().bottom -
                8,
              behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth",
            });
          }}
        >
          {t(key)}
        </button>
      ))}
    </nav>
  );
}

// Stage 1: Lightweight upload-to-train dialog (name, gender, original language, clip).
function TrainPublicDialog({ close }: { close: () => void }) {
  const { id } = useManagement(),
    { notify } = useScenario(),
    t = useTranslations("voice"),
    dict = useDictionary();
  const languages = dict.choices("languages");
  const [d, set] = useState<PublicTrainFields>(() => ({
    name: "",
    gender: "female",
    lang: languages[0]?.id ?? "",
    clip: undefined,
  }));
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [fault, simulate] = useState(false);
  const update = (patch: Partial<PublicTrainFields>) => {
    fail("");
    set((old) => ({ ...old, ...patch }));
  };
  const langReady = languages.some((o) => o.id === d.lang);
  const canSubmit =
    !busy && !!normalized(d.name) && d.name.trim().length <= 40 && langReady && !!d.clip;
  return (
    <Dialog
      wide
      title={t("addPublic")}
      submit={t("submitTrain")}
      close={close}
      dirty={!!d.name.trim() || !!d.clip}
      disabled={!canSubmit}
      error={error && t(error)}
      save={async () => {
        const result = await commitRecording(d.clip, () =>
          editVoices((s) => trainPublic(s, id, d, fault)),
        );
        if (result) return fail(result);
        close();
        notify(t("trainSubmitted"));
      }}
    >
      <div className="vm-stack vm-editor">
        <p className="vm-note">{t("trainPublicIntro")}</p>
        {!languages.length && <p className="vm-warn">{t("noLanguages")}</p>}
        <label>
          {t("name")} *
          <input
            data-initial-focus
            required
            maxLength={40}
            placeholder={t("publicNamePlaceholder")}
            value={d.name}
            onChange={(e) => update({ name: e.target.value })}
          />
          <small>{t("properNameHint")}</small>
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
                    name="public-gender"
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
          </label>
        </div>
        <fieldset className="vm-stack">
          <legend>{t("sourceAudio")} *</legend>
          <UploadClip
            clip={d.clip}
            lang={d.lang}
            change={(clip, loading) => {
              update({ clip });
              wait(!!loading);
            }}
          />
        </fieldset>
        <details>
          <summary>{t("simulation")}</summary>
          <label className="vm-check">
            <input
              type="checkbox"
              checked={fault}
              onChange={(e) => simulate(e.target.checked)}
            />
            {t("trainingError")}
          </label>
        </details>
      </div>
    </Dialog>
  );
}

// Stage 2: Publishing & metadata editor for an existing public voice.
export function PublicEditor({
  previous,
  close,
  readonly,
  stale,
  reload,
}: {
  stale: boolean;
  reload?: () => void;
  previous?: PublicVoice;
  close: () => void;
  readonly: boolean;
}) {
  if (!previous) return <TrainPublicDialog close={close} />;
  return (
    <EditPublicDialog
      previous={previous}
      close={close}
      readonly={readonly}
      stale={stale}
      reload={reload}
    />
  );
}

function EditPublicDialog({
  previous,
  close,
  readonly,
  stale,
  reload,
}: {
  stale: boolean;
  reload?: () => void;
  previous: PublicVoice;
  close: () => void;
  readonly: boolean;
}) {
  const { data, id } = useManagement(),
    { notify } = useScenario(),
    t = useTranslations("voice"),
    dict = useDictionary();
  const [d, set] = useState<PublicFields>(() => ({
    name: previous.name,
    note: previous.note ?? "",
    accent: previous.accent ?? "",
    styles: [...previous.styles],
    languages: [...previous.languages],
    customers: [...previous.customers],
    groups: [...previous.groups],
    limited: previous.limited,
    weight: previous.weight,
    clip: previous.clip,
    lang: previous.lang,
    gender: previous.gender,
    providerId: previous.providerId,
  }));
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [fault, simulate] = useState(false),
    [failLang, simulateLang] = useState("");
  const recipients = audience(data, d);
  const emptyScope = d.limited && !d.customers.length && !d.groups.length;
  const clipChanged = JSON.stringify(d.clip) !== JSON.stringify(previous.clip);
  const update = (patch: Partial<PublicFields>) => {
    fail("");
    set((old) => ({ ...old, ...patch }));
  };
  const retained = (key: "styles" | "languages", ids: string[]) =>
    ids
      .filter((code) => !dict.choices(key).some((o) => o.id === code))
      .map((code) => ({
        id: code,
        name: dict.label(key, code),
        disabled: true,
      }));
  const keep = (key: "styles" | "languages" | "accents", code: string) =>
    !code ||
    dict.choices(key).some((x) => x.id === code) ||
    (key === "accents"
      ? previous.accent === code
      : previous[key].includes(code));
  const validLanguages = d.languages.filter((k) => keep("languages", k));
  const validStyles = d.styles.filter((k) => keep("styles", k));
  const validGroups = d.groups.filter((gid) =>
    data.groups.some((g) => g.id === gid),
  );
  const validCustomers = d.customers.filter((cid) =>
    data.customers.some((c) => !c.voided && c.id === cid),
  );
  const invalid =
    !keep("accents", d.accent) ||
    !validLanguages.includes(d.lang) ||
    validLanguages.length !== d.languages.length ||
    validStyles.length !== d.styles.length ||
    (d.limited &&
      (validGroups.length !== d.groups.length ||
        validCustomers.length !== d.customers.length));
  function repair() {
    update({
      languages: [...new Set([d.lang, ...validLanguages])],
      styles: validStyles,
      groups: validGroups,
      customers: validCustomers,
      accent: keep("accents", d.accent) ? d.accent : "",
    });
  }
  const missingClip = previous.status === "failed" && !!previous.clip && !d.clip;
  return (
    <Dialog
      wide
      title={previous.id + " · " + t(readonly ? "details" : "edit")}
      close={close}
      dirty={
        !readonly &&
        (clipChanged ||
          d.name !== previous.name ||
          d.note !== (previous.note ?? "") ||
          d.accent !== (previous.accent ?? "") ||
          d.gender !== previous.gender ||
          d.weight !== previous.weight ||
          d.limited !== previous.limited ||
          JSON.stringify(d.languages) !== JSON.stringify(previous.languages) ||
          JSON.stringify(d.styles) !== JSON.stringify(previous.styles) ||
          JSON.stringify(d.groups) !== JSON.stringify(previous.groups) ||
          JSON.stringify(d.customers) !== JSON.stringify(previous.customers))
      }
      disabled={
        busy ||
        stale ||
        invalid ||
        emptyScope ||
        missingClip ||
        !normalized(d.name)
      }
      error={stale ? t("draftConflict") : error && t(error)}
      footer={
        stale &&
        reload && (
          <button type="button" className="mg-link" onClick={reload}>
            {t("reloadVoice")}
          </button>
        )
      }
      save={
        readonly
          ? undefined
          : async () => {
              const result = await commitRecording(
                previous.status === "failed" && clipChanged
                  ? d.clip
                  : undefined,
                () =>
                  editVoices((s) =>
                    savePublic(s, id, d, previous, failLang, fault),
                  ),
              );
              if (result) return fail(result);
              close();
              notify(t("saved"));
            }
      }
    >
      <SectionNav />
      <fieldset disabled={readonly} className="vm-stack vm-editor">
        <section
          data-editor-section=""
          className="vm-stack"
          tabIndex={-1}
          aria-label={t("infoSection")}
        >
          {invalid && !readonly && (
            <div className="vm-warn" role="alert">
              {t("invalidSelection")}{" "}
              <button type="button" className="mg-link" onClick={repair}>
                {t("clearUnavailable")}
              </button>
            </div>
          )}
          <div className="vm-line">
            <span className="v-badge" data-status={previous.status}>
              {t("public_" + previous.status)}
            </span>
            <span
              className="v-badge"
              data-status={
                previous.publish === "published" ? "ready" : previous.publish
              }
            >
              {t(previous.publish)}
            </span>
            <small>
              {t("minimax")}
              {previous.providerId ? " · " + previous.providerId : ""}
            </small>
            {previous.error && (
              <span className="vm-red">{t(previous.error)}</span>
            )}
          </div>
          {previous.reason && (
            <p className="vm-alert">
              {previous.reason} · {t("offlineHint")}
            </p>
          )}
          {previous.clip &&
            !readonly &&
            (previous.status === "failed" ? (
              <UploadClip
                clip={d.clip}
                lang={d.lang}
                change={(clip, loading) => {
                  update({ clip });
                  wait(!!loading);
                }}
              />
            ) : (
              <Source clip={previous.clip} />
            ))}
          <div className="vm-grid">
            <label>
              {t("name")} *
              <input
                data-initial-focus={!readonly ? true : undefined}
                required
                maxLength={40}
                value={d.name}
                onChange={(e) => update({ name: e.target.value })}
              />
              <small>{t("properNameHint")}</small>
            </label>
            <label>
              {t("weight")}
              <input
                type="number"
                min={0}
                max={9999}
                step={1}
                value={d.weight}
                onChange={(e) => update({ weight: +e.target.value })}
              />
            </label>
            <label>
              {t("gender")} *
              <DemoSelect
                value={d.gender}
                onChange={(e) =>
                  update({ gender: e.target.value as PublicFields["gender"] })
                }
              >
                <option value="female">{t("female")}</option>
                <option value="male">{t("male")}</option>
              </DemoSelect>
            </label>
            <label>
              {t("lang")}
              <DemoSelect disabled value={d.lang}>
                {dict.options("languages", d.lang)}
              </DemoSelect>
            </label>
          </div>
          <label>
            {t("internal")} · {d.note.length}/200
            <textarea
              rows={2}
              maxLength={200}
              placeholder={t("internalNoteHint")}
              value={d.note}
              onChange={(e) => update({ note: e.target.value })}
            />
            <small>{t("internalNoteHint")}</small>
          </label>
        </section>
        <section
          className="vm-stack"
          tabIndex={-1}
          data-editor-section=""
          aria-label={t("tagsSection")}
        >
          <fieldset>
            <legend>{t("applicable")} *</legend>
            <small>{t("applicableHint")}</small>
            <Checks
              items={[
                ...dict
                  .choices("languages")
                  .map((x) => ({ ...x, disabled: x.id === d.lang })),
                ...retained("languages", d.languages),
              ]}
              ids={d.languages}
              change={(languages) => update({ languages })}
            />
          </fieldset>
          <label>
            {t("accents")}
            <DemoSelect
              value={d.accent}
              onChange={(e) => update({ accent: e.target.value })}
            >
              <option value="">{t("noAccent")}</option>
              {dict.options("accents", d.accent || undefined)}
            </DemoSelect>
            <small>{t("accentHint")}</small>
          </label>
          <fieldset>
            <legend>
              {t("styles")} · {d.styles.length}/3
            </legend>
            <Checks
              items={[
                ...dict.choices("styles").map((x) => ({
                  ...x,
                  disabled: d.styles.length >= 3 && !d.styles.includes(x.id),
                })),
                ...retained("styles", d.styles),
              ]}
              ids={d.styles}
              change={(styles) => update({ styles })}
            />
          </fieldset>
        </section>
        <section
          className="vm-stack"
          tabIndex={-1}
          data-editor-section=""
          aria-label={t("scope")}
        >
          <div className="vm-between">
            <b>{t("scope")}</b>
            <span className="vm-reach" role="status">
              <Users size={15} />
              {t("reach", { n: recipients.length })}
            </span>
          </div>
          <div className="vm-line">
            {[false, true].map((b) => (
              <label key={String(b)}>
                <input
                  type="radio"
                  name="scope"
                  checked={d.limited === b}
                  onChange={() => update({ limited: b })}
                />
                {t(b ? "limited" : "allCustomers")}
              </label>
            ))}
          </div>
          {d.limited && !readonly && (
            <div className="vm-stack vm-audience">
              <small
                className={
                  emptyScope || !recipients.length ? "vm-red" : undefined
                }
              >
                {t(
                  emptyScope
                    ? "scopeRequired"
                    : !recipients.length
                      ? "emptyScope"
                      : "scopeHelp",
                )}
              </small>
              <fieldset>
                <legend>{t("groups")}</legend>
                <Checks
                  items={data.groups}
                  ids={d.groups}
                  change={(groups) => update({ groups })}
                />
              </fieldset>
              <fieldset
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    e.target instanceof HTMLInputElement &&
                    e.target.type === "search"
                  )
                    e.preventDefault();
                }}
              >
                <legend>{t("org")}</legend>
                <CustomerPicker
                  pool={data.customers
                    .filter((c) => !c.voided)
                    .map((c) => c.id)}
                  ids={d.customers}
                  onChange={(customers) => update({ customers })}
                />
              </fieldset>
              {recipients.length > 0 && (
                <details className="vm-recipient-list">
                  <summary>{t("reach", { n: recipients.length })}</summary>
                  <ul className="scroll-area">
                    {recipients.map((c) => (
                      <li key={c.id}>
                        {c.name} · {c.id}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          {!readonly && (
            <details>
              <summary>{t("simulation")}</summary>
              {previous.status === "failed" && clipChanged && (
                <label className="vm-check">
                  <input
                    type="checkbox"
                    checked={fault}
                    onChange={(e) => simulate(e.target.checked)}
                  />
                  {t("trainingError")}
                </label>
              )}
              <label>
                {t("simulatePreview")}
                <DemoSelect
                  value={failLang}
                  onChange={(e) => simulateLang(e.target.value)}
                >
                  <option value="">{t("none")}</option>
                  {d.languages.map((k) => (
                    <option value={k} key={k}>
                      {dict.lang(k)}
                    </option>
                  ))}
                </DemoSelect>
              </label>
            </details>
          )}
        </section>
      </fieldset>
      {readonly && previous.clip && <Source clip={previous.clip} />}
    </Dialog>
  );
}
