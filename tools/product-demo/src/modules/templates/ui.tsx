"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import Image from "next/image";
import { Upload, UsersRound, ImageOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslations, useLocale } from "@ai-live/i18n/react";
import { useAccess } from "../../shared/scenario/admin-access-store";
import {
  channelLabel,
  enabledChannelIds,
  systemCountries,
} from "../../shared/scenario/admin-access-model";
import { useScenario } from "../../shared/scenario/scenario-context";
import { localized, type Option } from "../voices/types";
import { previewTrack, QuickPlay } from "../voices/audio-ui";
import { availableAnchor, availableVoice, partners } from "./validation";
import { permitted, type Command } from "./actions";
import { commitTemplate } from "./store";
import { dataUrl, materialBlob } from "./media";
import type { Material, Metadata } from "./types";
export function useTemplates() {
  const data = useAccess(),
    { personaId: id, notify } = useScenario(),
    t = useTranslations("template"),
    locale = useLocale();
  const dict = {
    categories: data.anchors.categories,
    styles: data.anchors.styles,
    languages: data.voices.languages,
    regions: data.voices.regions,
  };
  function label(k: string) {
    return t.has(k) ? t(k) : k;
  }
  const option = (items: Option[], code: string) => {
    const o = items.find((x) => x.code === code);
    return o ? localized(o.name, locale) : code;
  };
  const channels = enabledChannelIds(data);
  const channelName = (code: string) => channelLabel(data, code);
  const countries = systemCountries(data);
  const countryName = (code: string) => {
    const o = dict.regions.find((x) => x.code === code);
    if (o) return localized(o.name, locale);
    try {
      return (
        new Intl.DisplayNames(locale, { type: "region" }).of(code) ?? code
      );
    } catch {
      return code;
    }
  };
  const formatPlatforms = (list: string[]) =>
    list.length ? list.map(channelName).join(" / ") : t("allPlatforms");
  async function run(command: Command, files?: Map<string, Blob>) {
    const r = await commitTemplate(id, command, files);
    notify(
      r.error
        ? label(r.error) + (r.detail ? " · " + r.detail : "")
        : t("saved"),
    );
    return r;
  }
  return {
    data,
    id,
    t,
    locale,
    label,
    dict,
    option,
    channels,
    channelName,
    countries,
    countryName,
    formatPlatforms,
    run,
    notify,
    manage: permitted(data, id, true),
  };
}
export type UI = ReturnType<typeof useTemplates>;
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="an-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function FilePicker({
  label,
  accept,
  hint,
  onFile,
}: {
  label: string;
  accept: string;
  hint: string;
  onFile: (file: File) => void;
}) {
  const t = useTranslations("template");
  return (
    <Field label={label}>
      <span className="tpl-file-picker">
        <Upload size={16} aria-hidden="true" />
        <span aria-hidden="true">{t("chooseFile")}</span>
        <small>{hint}</small>
        <input
          aria-label={label}
          type="file"
          accept={accept}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) onFile(file);
          }}
        />
      </span>
    </Field>
  );
}
export function Select({
  searchable,
  label,
  value,
  items,
  set,
  display = (x) => x,
  empty,
  disabled = false,
}: {
  searchable?: boolean;
  label: string;
  value: string;
  items: readonly string[];
  set: (s: string) => void;
  display?: (s: string) => string;
  empty?: string;
  disabled?: boolean;
}) {
  return (
    <Field label={label}>
      <DemoSelect
        searchable={searchable}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={(e) => set(e.target.value)}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {items.map((s) => (
          <option key={s} value={s}>
            {display(s)}
          </option>
        ))}
      </DemoSelect>
    </Field>
  );
}
export function MaterialView({
  m,
  video = false,
  matte = false,
}: {
  m?: Material;
  video?: boolean;
  matte?: boolean;
}) {
  const t = useTranslations("template");
  const [stored, set] = useState({ id: "", url: "", failed: false });
  useEffect(() => {
    if (!m || m.builtin) return;
    let url = "",
      live = true;
    materialBlob(m)
      .then((blob) => {
        if (live) {
          url = URL.createObjectURL(blob);
          set({ id: m.id, url, failed: false });
        }
      })
      .catch(() => {
        if (live) set({ id: m.id, url: "", failed: true });
      });
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [m]);
  const url = m?.builtin
    ? dataUrl(m.builtin)
    : stored.id === m?.id
      ? stored.url
      : "";
  if (!url)
    return matte ? (
      <span className="tpl-cover-empty">
        <ImageOff size={24} />
        {t(
          !m
            ? "noCover"
            : stored.id === m.id && stored.failed
              ? "unavailableCover"
              : "loadingFrame",
        )}
      </span>
    ) : (
      <span className="tpl-placeholder">9:16</span>
    );
  if (matte)
    return (
      <span className="tpl-matted-image">
        <Image
          unoptimized
          src={url}
          alt=""
          fill
          sizes="300px"
          className="tpl-cover-wash"
        />
        <Image
          unoptimized
          src={url}
          alt=""
          width={m?.width ?? 270}
          height={m?.height ?? 480}
          className="tpl-cover-print"
        />
      </span>
    );
  return video ? (
    <video src={url} controls muted playsInline />
  ) : (
    <Image
      unoptimized
      width={m?.width ?? 270}
      height={m?.height ?? 480}
      src={url}
      alt=""
    />
  );
}
export function Partners({
  ui,
  meta,
  compact = false,
}: {
  ui: UI;
  meta: Metadata;
  compact?: boolean;
}) {
  const { anchor, voice, invalid } = partners(ui.data, meta);
  return (
    <div className={"tpl-partners" + (compact ? " tpl-partners-compact" : "")}>
      {compact && <UsersRound size={15} aria-label={ui.t("partners")} />}
      <span>
        {anchor ? localized(anchor.name, ui.locale) : "—"} ·{" "}
        {voice ? localized(voice.name, ui.locale) : "—"}
      </span>
      {!compact && meta.interaction && (
        <small>{ui.label(meta.interaction)}</small>
      )}
      {voice && availableVoice(voice) && (
        <QuickPlay
          track={previewTrack(
            voice,
            Object.keys(voice.previews).find((k) => voice.previews[k]?.src) ??
              voice.lang,
            localized(voice.name, ui.locale),
          )}
        />
      )}
      {invalid && (
        <small className="tpl-warn">
          {ui.t("invalidPartner")} ·{" "}
          {[
            meta.anchor && !availableAnchor(anchor) ? ui.t("anchor") : "",
            meta.voice && !availableVoice(voice) ? ui.t("voice") : "",
          ]
            .filter(Boolean)
            .join(" / ")}
        </small>
      )}
    </div>
  );
}
export async function sampleDownload(ui: UI) {
  const { samplePackage, download } = await import("./packages");
  try {
    download(await samplePackage("blank", ui.t("guide")), "visual-doc-v1.zip");
  } catch {
    ui.notify(ui.t("mediaError"));
  }
}
