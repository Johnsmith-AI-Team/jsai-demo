"use client";
import { LimitPanel } from "../anchors/limits";
import { useState } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button } from "@ai-live/ui";
import { ChevronDown, Plus } from "lucide-react";
import {
  DataTable,
  Dialog,
  ManagementPage,
  SearchField,
  useManagement,
} from "../admin/management-ui";
import { Panel } from "../admin/controls";
import { Tabs } from "./common";
import { configure } from "./public-model";
import { editVoices } from "./store";
import {
  localized,
  type Dictionary,
  type Localized,
  type Option,
} from "./types";
import { useScenario } from "../../shared/scenario/scenario-context";
export const blank = (): Localized => ({ en: "", zh: "", ja: "" });
export function Names({
  label,
  value,
  change,
  max = 40,
}: {
  label: string;
  value: Localized;
  change: (v: Localized) => void;
  max?: number;
}) {
  const t = useTranslations("voice");
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="vm-grid vm-three">
        {(["en", "zh", "ja"] as const).map((k) => (
          <label key={k}>
            {t(k)}
            {k === "en" ? " *" : ""}
            <input
              maxLength={max}
              required={k === "en"}
              value={value[k]}
              onChange={(e) => change({ ...value, [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
function OptionEditor({
  group,
  previous,
  stale,
  reload,
  close,
}: {
  group: Dictionary | "hostStyles" | "categories";
  stale: boolean;
  reload: () => void;
  previous?: Option;
  close: () => void;
}) {
  const { id } = useManagement(),
    t = useTranslations("voice"),
    { notify } = useScenario();
  const [value, set] = useState<Option>(
      previous ?? {
        name: blank(),
        code: "",
        weight: 0,
        enabled: false,
        script: "",
        samples: ["", "", ""],
      },
    ),
    [error, fail] = useState("");
  const update = (patch: Partial<Option>) => {
    fail("");
    set({ ...value, ...patch });
  };
  return (
    <Dialog
      wide
      title={t(previous ? "edit" : "add") + " · " + t(group + "Tab")}
      close={close}
      error={stale ? t("draftConflict") : error && t(error)}
      disabled={stale}
      footer={
        stale && (
          <button type="button" className="mg-link" onClick={reload}>
            {t("reloadVoice")}
          </button>
        )
      }
      save={async () => {
        const result = await editVoices((s) =>
          configure(s, id, group, value, previous),
        );
        if (result) return fail(result);
        close();
        notify(t("saved"));
      }}
    >
      <div className="vm-stack">
        <div className="vm-grid">
          <label>
            {t("code")} *
            <input
              required
              readOnly={!!previous}
              maxLength={32}
              value={value.code}
              onChange={(e) => update({ code: e.target.value.trim() })}
            />
          </label>
          <label>
            {t("weight")}
            <input
              type="number"
              step={1}
              value={value.weight}
              onChange={(e) => update({ weight: +e.target.value })}
            />
          </label>
        </div>
        <Names
          value={value.name}
          change={(name) => update({ name })}
          label={t("displayName")}
        />
        <label className="vm-check">
          <input
            type="checkbox"
            checked={value.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
          />
          {t("enabled")}
        </label>
        {group === "languages" && (
          <>
            <label>
              {t("script")} · 10–300
              <textarea
                required={value.enabled}
                maxLength={300}
                value={value.script}
                onChange={(e) => update({ script: e.target.value })}
              />
            </label>
            <small>{t("scriptHelp")}</small>
            <b>{t("samples")}</b>
            {value.samples.map((text, i) => (
              <div className="vm-line" key={i}>
                <input
                  aria-label={t("samples") + " " + (i + 1)}
                  required={value.enabled}
                  maxLength={150}
                  value={text}
                  onChange={(e) =>
                    update({
                      samples: value.samples.map((x, j) =>
                        j === i ? e.target.value : x,
                      ),
                    })
                  }
                />
                {value.samples.length > 3 && (
                  <button
                    type="button"
                    className="mg-link"
                    onClick={() =>
                      update({
                        samples: value.samples.filter((_, j) => j !== i),
                      })
                    }
                  >
                    {t("remove")}
                  </button>
                )}
              </div>
            ))}
            {value.samples.length < 5 && (
              <button
                type="button"
                className="mg-link"
                onClick={() => update({ samples: [...value.samples, ""] })}
              >
                {t("addSample")}
              </button>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
export function VoiceSettings() {
  const { data, id } = useManagement(),
    t = useTranslations("voice"),
    locale = useLocale(),
    { notify } = useScenario();
  const [group, set] = useState<
      Dictionary | "hostStyles" | "categories" | "limits"
    >("languages"),
    [editing, edit] = useState<Option | "new">();
  const [query, setQuery] = useState("");
  const list =
    group === "hostStyles"
      ? data.anchors.styles
      : group === "categories"
        ? data.anchors.categories
        : group === "limits"
          ? []
          : data.voices[group];
  const voiceDictionary =
    group === "languages" || group === "styles" || group === "regions";
  const term = query.trim().toLowerCase();
  const visible =
    voiceDictionary && term
      ? list.filter((o) =>
          [o.code, ...Object.values(o.name)].some((value) =>
            value.toLowerCase().includes(term),
          ),
        )
      : list;
  const latest =
    editing && editing !== "new"
      ? list.find((o) => o.code === editing.code)
      : undefined;
  return (
    <ManagementPage
      page="voice-settings"
      action={
        group !== "limits" && (
          <Button onClick={() => edit("new")}>
            <Plus size={15} />
            {t("add")} · {t(group)}
          </Button>
        )
      }
    >
      <Panel>
        <div className="vm-tabs">
          <Tabs
            label={t("settings")}
            active={group}
            choose={(next) => {
              set(next);
              setQuery("");
            }}
            items={(
              [
                "languages",
                "styles",
                "regions",
                "hostStyles",
                "categories",
                "limits",
              ] as const
            ).map((k) => ({
              id: k,
              label: t(k + "Tab"),
            }))}
          />
        </div>
        {voiceDictionary && (
          <div className="mg-tools mc-tools vm-tools vm-dictionary-tools">
            <SearchField
              label={t("findOption")}
              value={query}
              onChange={setQuery}
            />
            <small role="status">
              {t("dictionaryCount", {
                n: visible.length,
                active: visible.filter((o) => o.enabled).length,
              })}
            </small>
          </div>
        )}
        {group === "limits" ? (
          <LimitPanel />
        ) : (
          <div className="vm-table vm-config" data-voice-dictionary={voiceDictionary} key={group}>
            <DataTable
              label={t(group)}
              cols={[
                "code",
                "displayName",
                ...(group === "languages" ? ["script", "samplesShort"] : []),
                "weight",
                "enabled",
                "operations",
              ].map((k) => t(k))}
              rows={[...visible]
                .sort((a, b) => b.weight - a.weight)
                .map((o) => ({
                  id: o.code,
                  cells: [
                    o.code,
                    localized(o.name, locale),
                    ...(group === "languages"
                      ? [
                          o.script ? (
                            <details key="text" className="vm-dict-script">
                              <summary
                                aria-label={
                                  t("expandScript") +
                                  " · " +
                                  localized(o.name, locale)
                                }
                              >
                                <span className="vm-script-collapsed">
                                  {o.script}
                                </span>
                                <span className="vm-script-expanded">
                                  {t("script")}
                                </span>
                                <ChevronDown size={13} />
                              </summary>
                              <p>{o.script}</p>
                            </details>
                          ) : (
                            "—"
                          ),
                          o.samples.filter(Boolean).length,
                        ]
                      : []),
                    o.weight,
                    <input
                      key="enabled"
                      type="checkbox"
                      className="mg-switch"
                      role="switch"
                      aria-label={t("enabled") + " " + o.code}
                      checked={o.enabled}
                      onChange={async () => {
                        const result = await editVoices((s) =>
                          configure(
                            s,
                            id,
                            group,
                            { ...o, enabled: !o.enabled },
                            o,
                          ),
                        );
                        if (result) {
                          notify(t(result));
                          edit(o);
                        }
                      }}
                    />,
                    <button
                      key="edit"
                      className="mg-link"
                      onClick={() => edit(o)}
                    >
                      {t("edit")}
                    </button>,
                  ],
                }))}
            />
          </div>
        )}
      </Panel>
      {editing && group !== "limits" && (
        <OptionEditor
          key={JSON.stringify(editing)}
          stale={
            editing !== "new" &&
            JSON.stringify(editing) !== JSON.stringify(latest)
          }
          reload={() => edit(latest)}
          previous={editing === "new" ? undefined : editing}
          group={group}
          close={() => edit(undefined)}
        />
      )}
    </ManagementPage>
  );
}
