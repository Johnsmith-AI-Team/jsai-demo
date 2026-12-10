"use client";
import { SlidersHorizontal, X } from "lucide-react";
import { useId, useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import { Filter, options } from "../admin/controls";
import { SearchField } from "../admin/management-ui";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { localized } from "../voices/types";
import type { PublicAnchor } from "./types";
import { Action, useText } from "./common";
export function usePublicFilters(rows: PublicAnchor[], admin = false) {
  const [f, set] = useState<Record<string, string>>({}),
    [expanded, expand] = useState(false),
    panelId = useId(),
    t = useText(),
    s = useAccess(),
    locale = useLocale();
  const fields: Record<string, string[]> = {
    mode: ["single", "multi"],
    gender: ["female", "male"],
    orientation: ["portrait", "landscape"],
    background: ["fixed", "transparent"],
    region: s.voices.regions.map((o) => o.code),
    categories: s.anchors.categories.map((o) => o.code),
    styles: s.anchors.styles.map((o) => o.code),
  };
  if (admin)
    Object.assign(fields, {
      state: ["pending", "training", "ready", "failed"],
      publishState: ["published", "unpublished", "offline"],
      audience: ["allCustomers", "limited"],
      voice: ["voiceOffline", "voiceOk"],
    });
  const offline = (a: PublicAnchor) =>
    !!a.voice &&
    !s.voices.public.some((x) => x.id === a.voice && x.publish === "published");
  const list = rows.filter((a) => {
    const values: Record<string, string[]> = {
      mode: [a.multi ? "multi" : "single"],
      gender: [a.config.gender],
      orientation: [a.orientation],
      background: [a.config.mode === "scene" ? "fixed" : "transparent"],
      region: a.regions,
      categories: a.categories,
      styles: a.styles,
      state: [a.ready],
      publishState: [a.publish],
      audience: [a.limited ? "limited" : "allCustomers"],
      voice: [offline(a) ? "voiceOffline" : "voiceOk"],
    };
    return (
      Object.keys(fields).every((k) => !f[k] || values[k]?.includes(f[k]!)) &&
      [
        a.id,
        ...Object.values(a.name),
        ...(admin ? [a.internalNote ?? ""] : []),
        ...a.clips.map((c) => c.model),
      ]
        .join(" ")
        .toLowerCase()
        .includes((f.search ?? "").trim().toLowerCase())
    );
  });
  const label = (k: string, id: string) => {
    const item = (
      k === "region"
        ? s.voices.regions
        : k === "categories"
          ? s.anchors.categories
          : k === "styles"
            ? s.anchors.styles
            : []
    ).find((o) => o.code === id);
    return item ? localized(item.name, locale) : t(id);
  };
  const pinned = admin ? ["publishState", "state"] : ["region", "mode"];
  const additional = Object.keys(fields).filter((k) => !pinned.includes(k));
  const applied = Object.entries(f).filter(([k, v]) => k !== "search" && v);
  const reset = () => set({});
  const control = (key: string) => (
    <Filter
      key={key}
      label={t(key)}
      value={f[key] ?? ""}
      set={(value) => set((old) => ({ ...old, [key]: value }))}
    >
      {options(fields[key]!, (id) => label(key, id))}
    </Filter>
  );
  const controls = (
    <div className="an-filter-box">
      <div className="an-filters">
        <SearchField
          value={f.search ?? ""}
          label={t("search")}
          onChange={(search) => set((old) => ({ ...old, search }))}
        />
        {pinned.map(control)}
        <button
          type="button"
          className="an-disclosure"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => expand(!expanded)}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          {t("filterMore")}
        </button>
        {Object.values(f).some(Boolean) && (
          <Action label="clearFilters" onClick={reset} />
        )}
      </div>
      <div id={panelId} className="an-extra-filters" hidden={!expanded}>
        {additional.map(control)}
      </div>
      {!!applied.length && (
        <div className="an-filter-tags">
          {applied.map(([key, value]) => (
            <button
              key={key}
              onClick={() => set((old) => ({ ...old, [key]: "" }))}
              aria-label={
                t("clearFilters") + " · " + t(key) + " · " + label(key, value)
              }
            >
              {t(key)} · {label(key, value)}
              <X size={13} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
  return { list, controls, offline, reset };
}
