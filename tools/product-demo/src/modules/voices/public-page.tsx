"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button } from "@ai-live/ui";
import {
  AudioLines,
  CircleAlert,
  Copy,
  Layers,
  Plus,
  Upload,
} from "lucide-react";
import { useScenario } from "../../shared/scenario/scenario-context";
import {
  DataTable,
  Dialog,
  ManagementPage,
  SearchField,
  useManagement,
} from "../admin/management-ui";
import { Filter, FilterSummary, options, Panel } from "../admin/controls";
import {
  PreviewSummary,
  QuickPlay,
  TestDrawer,
  previewTrack,
  useDictionary,
} from "./audio-ui";
import { MoreFilters } from "./common";
import { PublicEditor } from "./public-editor";
import { changePublic, publishable, type PublicAction } from "./public-model";
import { localized, type PublicVoice } from "./types";
import { audience, canManage } from "./access";
import { forgetRecordings } from "./files";
import { editVoices } from "./store";

export function PublicVoices() {
  const { data, id, time } = useManagement(),
    { notify } = useScenario(),
    t = useTranslations("voice"),
    dict = useDictionary(),
    locale = useLocale(),
    manage = canManage(data, id);
  const [selectedFilters, set] = useState<Record<string, string>>({}),
    [editing, edit] = useState<PublicVoice | "new">(),
    [test, show] = useState(""),
    [dialog, ask] = useState<{ v: PublicVoice; action: PublicAction }>(),
    [reason, write] = useState(""),
    [error, fail] = useState("");
  const filters = dict.activeFilters(selectedFilters);
  const put = (k: string, v: string) => set({ ...filters, [k]: v });
  const list = data.voices.public,
    testing = list.find((v) => v.id === test);
  const candidates = list.filter(
    (v) =>
      [v.id, v.providerId, ...Object.values(v.name)].some((x) =>
        x.toLowerCase().includes(filters.search?.trim().toLowerCase() ?? ""),
      ) &&
      (!filters.provider || v.provider === filters.provider) &&
      (!filters.gender || v.gender === filters.gender) &&
      (!filters.languages || v.languages.includes(filters.languages)) &&
      (!filters.regions || v.region === filters.regions) &&
      (!filters.styles || v.styles.includes(filters.styles)) &&
      (!filters.scope || v.limited === (filters.scope === "limited")),
  );
  function matches(voice: PublicVoice, f: Record<string, string>) {
    if (f.readiness && f.readiness !== "public_" + voice.status) return false;
    if (f.publication && f.publication !== voice.publish) return false;
    if (!f.preview) return true;
    if (f.preview === "previewIssues")
      return voice.languages.some((code) => !!voice.previews[code]?.error);
    return (
      voice.languages.every(
        (code) => voice.previews[code]?.state === "success",
      ) ===
      (f.preview === "complete")
    );
  }
  const shortcuts = [
    {
      label: "allVoices",
      icon: Layers,
      readiness: "",
      publication: "",
      preview: "",
    },
    {
      label: "readyUnpublished",
      icon: Upload,
      readiness: "public_ready",
      publication: "unpublished",
      preview: "",
    },
    {
      label: "previewIssues",
      icon: AudioLines,
      readiness: "",
      publication: "",
      preview: "previewIssues",
    },
    {
      label: "public_failed",
      icon: CircleAlert,
      readiness: "public_failed",
      publication: "",
      preview: "",
    },
  ];
  const rows = candidates
    .filter((voice) => matches(voice, filters))
    .sort((a, b) => b.weight - a.weight || b.updated - a.updated);
  const choices: Record<string, string[]> = {
    provider: ["softsugar_minimax"],
    gender: ["female", "male"],
    readiness: [
      "public_pending",
      "public_training",
      "public_ready",
      "public_failed",
    ],
    publication: ["unpublished", "published", "offline"],
    scope: ["allCustomers", "limited"],
    preview: ["complete", "incomplete", "previewIssues"],
  };
  function confirm(v: PublicVoice, action: PublicAction) {
    write("");
    fail("");
    ask({ v, action });
  }
  const primary = ["languages", "readiness", "publication"] as const;
  const secondary = [
    "provider",
    "gender",
    "regions",
    "styles",
    "scope",
    "preview",
  ] as const;
  function renderFilter(
    k: (typeof primary)[number] | (typeof secondary)[number],
  ) {
    return (
      <Filter
        key={k}
        value={filters[k] ?? ""}
        label={t(k)}
        set={(v) => put(k, v)}
      >
        {k === "languages" || k === "regions" || k === "styles"
          ? dict.options(k)
          : options(choices[k]!, (v) =>
              t(v === "softsugar_minimax" ? "minimax" : v),
            )}
      </Filter>
    );
  }
  const action = dialog?.action;
  const latest =
    editing && editing !== "new"
      ? list.find((v) => v.id === editing.id)
      : undefined;
  const changed =
    editing && editing !== "new" && latest?.updated !== editing.updated;
  return (
    <ManagementPage
      page="publicVoices"
      action={
        manage && (
          <Button onClick={() => edit("new")}>
            <Plus size={15} />
            {t("addPublic")}
          </Button>
        )
      }
    >
      <Panel>
        <div className="vm-view-strip" role="group" aria-label={t("filter")}>
          {shortcuts.map(
            ({ label, icon: Icon, readiness, publication, preview }) => {
              const criteria = { readiness, publication, preview };
              const active = Object.entries(criteria).every(
                ([key, val]) => (filters[key] ?? "") === val,
              );
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => set({ ...filters, ...criteria })}
                >
                  <Icon size={15} />
                  {t(label)}
                  <span>
                    {
                      candidates.filter((voice) => matches(voice, criteria))
                        .length
                    }
                  </span>
                </button>
              );
            },
          )}
        </div>
        <div className="mg-tools mc-tools vm-tools vm-public-filters">
          <SearchField
            label={t("publicSearch")}
            value={filters.search ?? ""}
            onChange={(v) => put("search", v)}
          />
          <div className="vm-primary-filters">{primary.map(renderFilter)}</div>
          <MoreFilters
            desktop
            count={secondary.filter((k) => !!filters[k]).length}
          >
            {secondary.map(renderFilter)}
          </MoreFilters>
          {Object.values(filters).some(Boolean) && (
            <FilterSummary count={rows.length} clear={() => set({})} />
          )}
        </div>
        <div className="vm-table v-admin vm-public-table">
          <DataTable
            label={t("library")}
            cols={[
              "name",
              "provider",
              "properties",
              "overview",
              "readiness",
              "publication",
              "scope",
              "updated",
              "operations",
            ].map((k) => t(k))}
            rows={rows.map((v) => {
              const name = localized(v.name, locale),
                codes = v.languages.map(dict.lang),
                live = v.publish === "published";
              return {
                id: v.id,
                open: () => edit(v),
                cells: [
                  <div key="name" className="vm-line">
                    <QuickPlay
                      key={v.lang}
                      track={previewTrack(v, v.lang, name)}
                    />
                    <span className="vm-pair">
                      <button className="mg-link" onClick={() => edit(v)}>
                        {name}
                      </button>
                      <small>{v.id}</small>
                    </span>
                  </div>,
                  <span key="provider" className="vm-pair">
                    {t("minimax")}
                    <button
                      className="vm-copy"
                      title={v.providerId}
                      disabled={!v.providerId}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(v.providerId);
                          notify(t("copied"));
                        } catch {
                          notify(v.providerId);
                        }
                      }}
                    >
                      <small>{v.providerId || "—"}</small>
                      {v.providerId && <Copy size={12} />}
                    </button>
                  </span>,
                  <span
                    className="vm-pair"
                    key="tags"
                    title={codes.join(" / ")}
                  >
                    {t(v.gender)} · {dict.lang(v.lang)} ·{" "}
                    {dict.label("regions", v.region)}
                    <small>
                      {codes.slice(0, 2).join(" / ")}
                      {codes.length > 2 ? " +" + (codes.length - 2) : ""}
                    </small>
                    <small>
                      {v.styles.map((k) => dict.label("styles", k)).join(" · ")}
                    </small>
                  </span>,
                  <button
                    key="preview"
                    disabled={v.status !== "ready"}
                    onClick={() => show(v.id)}
                  >
                    <PreviewSummary v={v} codes={v.languages} />
                  </button>,
                  <span key="status" className="vm-pair">
                    <span
                      key={v.status}
                      role="status"
                      className="v-badge"
                      data-status={v.status}
                    >
                      {t("public_" + v.status)}
                    </span>
                    {v.error && <small className="vm-red">{t(v.error)}</small>}
                  </span>,
                  <span
                    key={v.publish}
                    className="v-badge"
                    title={v.reason}
                    data-status={live ? "ready" : v.publish}
                  >
                    {t(v.publish)}
                  </span>,
                  v.limited ? (
                    <span className="vm-pair" key="scope">
                      {t("reach", { n: audience(data, v).length })}
                      <small>
                        {t("scopeCount", {
                          n: v.customers.length,
                          g: v.groups.length,
                        })}
                      </small>
                    </span>
                  ) : (
                    t("allCustomers")
                  ),
                  <span key="time" className="vm-pair">
                    {t("weight")} {v.weight}
                    <small>{time(new Date(v.updated).toISOString())}</small>
                  </span>,
                  <div key="tools" className="vm-actions">
                    <button className="mg-link" onClick={() => edit(v)}>
                      {t(manage ? "edit" : "details")}
                    </button>
                    {v.status === "ready" && (
                      <button className="mg-link" onClick={() => show(v.id)}>
                        {t("test")}
                      </button>
                    )}
                    {manage && (
                      <>
                        <button
                          className="mg-link"
                          disabled={!live && !publishable(v)}
                          title={
                            !live && !publishable(v)
                              ? t(
                                  v.status === "ready"
                                    ? "noPreviewYet"
                                    : "notReady",
                                )
                              : undefined
                          }
                          onClick={() =>
                            confirm(v, live ? "offline" : "publish")
                          }
                        >
                          {t(live ? "takeDown" : "publish")}
                        </button>
                        {v.status === "failed" && (
                          <button
                            className="mg-link"
                            onClick={() => confirm(v, "retryPublic")}
                          >
                            {t("retryPublic")}
                          </button>
                        )}
                        {v.publish === "unpublished" && (
                          <button
                            className="mg-link vm-red"
                            onClick={() => confirm(v, "remove")}
                          >
                            {t("remove")}
                          </button>
                        )}
                      </>
                    )}
                  </div>,
                ],
              };
            })}
          />
        </div>
      </Panel>
      {editing && (
        <PublicEditor
          key={editing === "new" ? editing : editing.id + editing.updated}
          stale={!!changed}
          reload={latest ? () => edit(latest) : undefined}
          previous={editing === "new" ? undefined : editing}
          readonly={!manage}
          close={() => edit(undefined)}
        />
      )}
      {testing?.status === "ready" && (
        <TestDrawer v={testing} close={() => show("")} />
      )}
      {dialog && action && manage && (
        <Dialog
          title={
            t(action === "offline" ? "takeDown" : action) +
            " · " +
            localized(dialog.v.name, locale)
          }
          submit={t(action === "offline" ? "takeDown" : action)}
          danger={action === "offline" || action === "remove"}
          disabled={
            list.find((v) => v.id === dialog.v.id)?.updated !==
              dialog.v.updated ||
            (action === "offline" && !reason.trim())
          }
          error={
            list.find((v) => v.id === dialog.v.id)?.updated !== dialog.v.updated
              ? t("draftConflict")
              : error && t(error)
          }
          close={() => ask(undefined)}
          save={async () => {
            const e = await editVoices((s) =>
              changePublic(s, id, dialog.v, action, reason),
            );
            if (e) return fail(e);
            if (action === "remove" && dialog.v.clip?.key)
              await forgetRecordings([dialog.v.clip.key]).catch(
                () => undefined,
              );
            ask(undefined);
            notify(t("saved"));
          }}
        >
          {action === "offline" ? (
            <div className="vm-stack">
              <b>
                {t("impact", {
                  n: data.anchors.public.filter(
                    (host) => host.voice === dialog.v.id,
                  ).length,
                  total: dialog.v.live + dialog.v.planned,
                  live: dialog.v.live,
                  planned: dialog.v.planned,
                })}
              </b>
              <p className="vm-warn">{t("offlineHint")}</p>
              <label>
                {t("offlineReason")} · {reason.length}/200
                <textarea
                  required
                  rows={4}
                  maxLength={200}
                  value={reason}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
            </div>
          ) : (
            <p>{t(action + "Hint")}</p>
          )}
        </Dialog>
      )}
    </ManagementPage>
  );
}
