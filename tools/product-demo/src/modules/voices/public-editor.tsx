"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { commitRecording } from "./files";
import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { CustomerPicker, Dialog, useManagement } from "../admin/management-ui";
import { AudioLines, Fingerprint, Users } from "lucide-react";
import { audience } from "./access";
import { Checks } from "../admin/controls";
import { useScenario } from "../../shared/scenario/scenario-context";
import { Names, blank } from "./settings-page";
import { Source, UploadClip, useDictionary } from "./audio-ui";
import { providerTaken, savePublic } from "./public-model";
import { editVoices } from "./store";
import type { PublicFields, PublicVoice } from "./types";
const sections = [
  "originSection",
  "infoSection",
  "tagsSection",
  "scope",
] as const;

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
      // Expanding a short section can move the scroll boundary while a field stays in view.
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
      {sections.map((key, i) => (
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
  const { data, id } = useManagement(),
    { notify } = useScenario(),
    t = useTranslations("voice"),
    dict = useDictionary();
  const lang = dict.choices("languages")[0]?.id ?? "";
  const [d, set] = useState<PublicFields>(() =>
    previous
      ? { ...previous }
      : {
          name: blank(),
          description: blank(),
          region: dict.choices("regions")[0]?.id ?? "",
          styles: [],
          languages: lang ? [lang] : [],
          lang,
          gender: "female",
          customers: [],
          groups: [],
          limited: false,
          weight: 0,
          providerId: "",
        },
  );
  const [upload, toggle] = useState(!!previous?.clip),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [fault, simulate] = useState(false),
    [failLang, simulateLang] = useState("");
  const recipients = audience(data, d);
  const duplicateId =
    !upload && providerTaken(data.voices, d.providerId, previous?.id);
  const emptyScope = d.limited && !d.customers.length && !d.groups.length;
  const fixed = previous && previous.publish !== "unpublished";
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
  // Disabled values already persisted on this voice stay visible. A new, invalid selection must be removable.
  const keep = (key: "styles" | "languages" | "regions", code: string) =>
    dict.choices(key).some((x) => x.id === code) ||
    (key === "regions"
      ? previous?.region === code
      : previous?.[key].includes(code));
  const validLanguages = d.languages.filter((k) => keep("languages", k));
  const validStyles = d.styles.filter((k) => keep("styles", k));
  const validGroups = d.groups.filter((id) =>
    data.groups.some((g) => g.id === id),
  );
  const validCustomers = d.customers.filter((id) =>
    data.customers.some((c) => !c.voided && c.id === id),
  );
  const invalid =
    !keep("regions", d.region) ||
    !validLanguages.includes(d.lang) ||
    validLanguages.length !== d.languages.length ||
    validStyles.length !== d.styles.length ||
    (d.limited &&
      (validGroups.length !== d.groups.length ||
        validCustomers.length !== d.customers.length));
  function repair() {
    const original = validLanguages.includes(d.lang) ? d.lang : lang;
    update({
      lang: original,
      languages: original
        ? [...new Set([original, ...validLanguages])]
        : validLanguages,
      styles: validStyles,
      groups: validGroups,
      customers: validCustomers,
      region: keep("regions", d.region)
        ? d.region
        : (dict.choices("regions")[0]?.id ?? ""),
    });
  }
  return (
    <Dialog
      wide
      title={
        previous
          ? previous.id + " · " + t(readonly ? "details" : "edit")
          : t("addPublic")
      }
      close={close}
      dirty={
        !readonly &&
        (d.clip !== previous?.clip ||
          JSON.stringify(d.customers) !==
            JSON.stringify(previous?.customers ?? []))
      }
      disabled={
        busy ||
        stale ||
        invalid ||
        duplicateId ||
        emptyScope ||
        (upload && !d.clip)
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
              const fields = { ...d, clip: upload ? d.clip : undefined };
              const result = await commitRecording(
                !previous || previous.status === "failed"
                  ? fields.clip
                  : undefined,
                () =>
                  editVoices((s) =>
                    savePublic(
                      s,
                      id,
                      fields,
                      previous,
                      failLang,
                      upload && fault,
                    ),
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
          aria-label={t("originSection")}
        >
          {!dict.choices("languages").length && (
            <p className="vm-warn">{t("noLanguages")}</p>
          )}
          {invalid && !readonly && (
            <div className="vm-warn" role="alert">
              {t("invalidSelection")}{" "}
              <button type="button" className="mg-link" onClick={repair}>
                {t("clearUnavailable")}
              </button>
            </div>
          )}
          {previous && (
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
              {previous.error && (
                <span className="vm-red">{t(previous.error)}</span>
              )}
              {previous.reason && (
                <p className="vm-alert">
                  {previous.reason} · {t("offlineHint")}
                </p>
              )}
            </div>
          )}
          {!previous && (
            <div className="vm-line vm-mode">
              {[false, true].map((b) => (
                <label key={String(b)}>
                  <input
                    type="radio"
                    name="mode"
                    disabled={busy}
                    checked={upload === b}
                    onChange={() => {
                      toggle(b);
                      fail("");
                    }}
                  />
                  {b ? <AudioLines size={16} /> : <Fingerprint size={16} />}
                  {t(b ? "trainPublic" : "importPublic")}
                </label>
              ))}
            </div>
          )}
          <div className="vm-grid">
            <label>
              {t("provider")}
              <DemoSelect disabled>
                <option>{t("minimax")}</option>
              </DemoSelect>
            </label>
            {(!upload || previous?.providerId) && (
              <label>
                {t("providerId")} *
                <input
                  data-initial-focus={
                    !fixed && !upload && !readonly ? true : undefined
                  }
                  aria-invalid={duplicateId}
                  readOnly={fixed || upload}
                  required
                  maxLength={128}
                  value={d.providerId}
                  onChange={(e) => update({ providerId: e.target.value })}
                />
                {duplicateId && (
                  <small role="alert" className="vm-red">
                    {t("duplicateId")}
                  </small>
                )}
              </label>
            )}
          </div>
          {readonly && upload ? null : upload ? (
            previous && previous.status !== "failed" ? (
              <Source clip={previous.clip!} />
            ) : (
              <UploadClip
                clip={d.clip}
                lang={d.lang}
                change={(clip, loading) => {
                  update({ clip });
                  wait(!!loading);
                }}
              />
            )
          ) : (
            !fixed && <small>{t("idHint")}</small>
          )}
        </section>
        <section
          className="vm-stack"
          tabIndex={-1}
          data-editor-section=""
          aria-label={t("infoSection")}
        >
          <Names
            label={t("displayName")}
            value={d.name}
            max={60}
            change={(name) => update({ name })}
          />
          <Names
            label={t("description")}
            value={d.description}
            max={200}
            change={(description) => update({ description })}
          />
        </section>
        <section
          className="vm-stack"
          tabIndex={-1}
          data-editor-section=""
          aria-label={t("tagsSection")}
        >
          <div className="vm-grid">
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
              {t("lang")} *
              <DemoSelect
                required
                value={d.lang}
                disabled={fixed || !!previous?.clip}
                onChange={(e) =>
                  update({
                    lang: e.target.value,
                    languages: [...new Set([...d.languages, e.target.value])],
                  })
                }
              >
                {dict.options("languages", d.lang)}
              </DemoSelect>
            </label>
            <label>
              {t("regions")} *
              <DemoSelect
                required
                value={d.region}
                onChange={(e) => update({ region: e.target.value })}
              >
                {dict.options("regions", d.region)}
              </DemoSelect>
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
          </div>
          <fieldset>
            <legend>{t("applicable")} *</legend>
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
          <fieldset>
            <legend>
              {t("styles")} · {d.styles.length}/5
            </legend>
            <Checks
              items={[
                ...dict.choices("styles").map((x) => ({
                  ...x,
                  disabled: d.styles.length >= 5 && !d.styles.includes(x.id),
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
              {upload && (!previous || previous.status === "failed") && (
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
      {readonly && previous?.clip && <Source clip={previous.clip} />}
    </Dialog>
  );
}
