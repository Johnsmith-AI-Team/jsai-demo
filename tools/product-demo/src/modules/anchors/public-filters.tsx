"use client";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import { Filter, options } from "../admin/controls";
import { SearchField } from "../admin/management-ui";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { localized } from "../voices/types";
import type { PublicAnchor } from "./types";
import { Action, useText } from "./common";
export function usePublicFilters(rows: PublicAnchor[], admin = false) {
  const [f, set] = useState<Record<string, string>>({}),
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
        ...Object.values(a.description),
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
          : []
    ).find((o) => o.code === id);
    return item ? localized(item.name, locale) : t(id);
  };
  const controls = (
    <div className="an-filters">
      <SearchField
        value={f.search ?? ""}
        label={t("search")}
        onChange={(search) => set({ ...f, search })}
      />
      {Object.entries(fields).map(([k, values]) => (
        <Filter
          key={k}
          value={f[k] ?? ""}
          label={t(k)}
          set={(v) => set({ ...f, [k]: v })}
        >
          {options(values, (id) => label(k, id))}
        </Filter>
      ))}
      {Object.values(f).some(Boolean) && (
        <Action label="clearFilters" onClick={() => set({})} />
      )}
    </div>
  );
  return { list, controls, offline };
}
