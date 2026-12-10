"use client";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import { localized } from "../voices/types";
import { Checks } from "../admin/controls";
import {
  CustomerPicker,
  Dialog,
  useManagement,
} from "../admin/management-ui";
import { blankPublic } from "./seed";
import { Action, Field, Select, useText, useWrite } from "./common";
import { FaultSelect, TrainingParams, Upload, readThumbnail } from "./media-ui";
import { defaultLimits, validateMedia } from "./rules";
import { publicAction } from "./public-model";
import type { Clip, FramingMeta, PublicAnchor } from "./types";
export function PublicEditor({
  old,
  append = false,
  close,
  done,
}: {
  old?: PublicAnchor;
  append?: boolean;
  close: () => void;
  done: (id: string) => void;
}) {
  const { data, id } = useManagement(),
    locale = useLocale(),
    t = useText(),
    write = useWrite();
  const [v, set] = useState<PublicAnchor>(() => {
    const a = old ? structuredClone(old) : blankPublic();
    a.method = "video";
    if (append) {
      a.clips = [];
    }
    if (!old) {
      a.config.gender = "female";
    }
    if (!a.framingMeta) {
      a.framingMeta = {
        framingType: "half_body",
        personBbox: { x: 0.22, y: 0.12, w: 0.56, h: 0.86 },
      };
    }
    return a;
  });
  const [error, fail] = useState(""),
    [reading, setReading] = useState(false),
    [listen, play] = useState(false),
    [voiceGender, filterGender] = useState("");
  const editing = !!old && !append,
    patch = (p: Partial<PublicAnchor>) => set((s) => ({ ...s, ...p }));
  const stale = !!old && old.updated !== v.updated;
  const mainClip =
    v.clips.find((c) => c.id === v.config.main) ?? v.clips[0];
  const derivedOrientation: PublicAnchor["orientation"] = mainClip
    ? mainClip.width > mainClip.height
      ? "landscape"
      : "portrait"
    : v.orientation;
  function clips(list: Clip[]) {
    const mainId = append
      ? v.config.main
      : list.some((c) => c.id === v.config.main)
        ? v.config.main
        : (list.find((c) => c.seconds >= 180)?.id ?? list[0]?.id ?? "");
    const nextMain = list.find((c) => c.id === mainId) ?? list[0];
    patch({
      clips: list,
      orientation: nextMain
        ? nextMain.width > nextMain.height
          ? "landscape"
          : "portrait"
        : v.orientation,
      common: list.some((c) => c.id === v.common)
        ? v.common
        : (list[0]?.id ?? ""),
      config: {
        ...v.config,
        main: mainId,
      },
    });
  }
  function changeClip(i: number, p: Partial<Clip>) {
    clips(v.clips.map((c, k) => (k === i ? { ...c, ...p } : c)));
  }
  function add(rows: Clip[]) {
    const list = v.multi ? [...v.clips, ...rows] : rows.slice(0, 1);
    const err = validateMedia(append ? old!.clips : [], list, {
      ...defaultLimits,
      upload: 1000,
      totalGB: 500,
    });
    if (err) {
      fail(err);
      return;
    }
    fail("");
    clips(list);
  }
  const pick = (k: "styles" | "categories" | "regions") => {
    const items = k === "regions" ? data.voices.regions : data.anchors[k];
    return (
      <fieldset key={k}>
        <legend>{t(k === "regions" ? "region" : k)}</legend>
        <Checks
          items={items
            .filter((o) => o.enabled || v[k].includes(o.code))
            .map((o) => ({
              id: o.code,
              name: localized(o.name, locale),
              disabled: !o.enabled,
            }))}
          ids={v[k]}
          change={(ids) => patch({ [k]: ids })}
        />
      </fieldset>
    );
  };
  const samples = data.voices.public.filter(
    (x) =>
      x.publish === "published" && (!voiceGender || x.gender === voiceGender),
  );
  const voice = data.voices.public.find((x) => x.id === v.voice);
  const pool = data.customers.filter((c) => !c.voided).map((c) => c.id);
  async function save() {
    let target = old?.id ?? "";
    if (
      await write((s) => {
        if (
          old &&
          s.anchors.public.find((a) => a.id === old.id)?.updated !== v.updated
        )
          return "stale";
        const err = publicAction(
          s,
          id,
          target,
          append
            ? { op: "append", clips: v.clips, method: "video", fault: v.fault }
            : editing
              ? { op: "edit", meta: v }
              : { op: "create", value: { ...v, method: "video" } },
        );
        if (!err && !old) target = s.anchors.public[0]!.id;
        return err;
      })
    ) {
      close();
      done(target);
    }
  }
  const setFixedName = (raw: string) =>
    patch({ name: { en: raw, zh: raw, ja: raw } });
  const bbox = v.framingMeta?.personBbox;
  return (
    <Dialog
      wide
      title={t(append ? "append" : editing ? "edit" : "newPublic")}
      close={close}
      save={save}
      disabled={stale || reading}
      error={stale ? t("stale") : error ? t(error) : undefined}
    >
      <fieldset className="an-stack an-editor-fields" disabled={reading}>
        {!editing && !append && (
          <div className="an-stage-note">
            <p>{t("stageOneHint")}</p>
            <small>{t("legacyScriptHint")}</small>
          </div>
        )}
        {editing && (
          <div className="an-stage-note">
            <p>{t("stageTwoHint")}</p>
          </div>
        )}
        {!append && (
          <div className="an-fields">
            <Field label="stageName">
              <input
                required
                maxLength={60}
                value={v.name.en}
                onChange={(e) => setFixedName(e.target.value)}
              />
            </Field>
            {!editing && (
              <Select
                label="mode"
                value={v.multi ? "multi" : "single"}
                values={["single", "multi"]}
                change={(x) => {
                  if (x === "single") clips(v.clips.slice(0, 1));
                  patch({ multi: x === "multi" });
                }}
              />
            )}
          </div>
        )}
        {editing && (
          <>
            <Field label="internalOpsNote">
              <textarea
                rows={2}
                maxLength={200}
                value={v.internalNote ?? ""}
                onChange={(e) => patch({ internalNote: e.target.value })}
              />
            </Field>
            <div className="an-derived-row">
              <span>
                {t("gender")}: <strong>{t(v.config.gender || "female")}</strong>
              </span>
              <span>
                {t("orientation")} ({t("autoDerived")}):{" "}
                <strong>{t(derivedOrientation)}</strong>
              </span>
              <span>
                {t("background")} ({t("autoDerived")}):{" "}
                <strong>
                  {t(v.config.mode === "scene" ? "fixed" : "transparent")}
                </strong>
              </span>
            </div>
            <fieldset className="an-stack">
              <legend>{t("framingMetaLabel")}</legend>
              <div className="an-fields">
                <Select
                  label="framingMetaLabel"
                  values={["full_body", "half_body", "closeup"]}
                  value={v.framingMeta?.framingType ?? "half_body"}
                  change={(x) =>
                    patch({
                      framingMeta: {
                        ...v.framingMeta,
                        framingType: x as FramingMeta["framingType"],
                      },
                    })
                  }
                />
                {bbox && (
                  <Field label="autoDerived">
                    <input
                      readOnly
                      value={`bbox(${bbox.x}, ${bbox.y}, ${bbox.w}, ${bbox.h})`}
                    />
                  </Field>
                )}
              </div>
              <small>{t("framingReservedNote")}</small>
            </fieldset>
            {pick("regions")}
            {pick("categories")}
            {pick("styles")}
            <div className="an-fields">
              <Select
                label="gender"
                value={voiceGender}
                change={filterGender}
                allowEmpty
                values={["female", "male"]}
              />
              <Select
                label="voice"
                allowEmpty
                value={v.voice}
                values={[
                  ...new Set([
                    ...samples.map((x) => x.id),
                    ...(v.voice ? [v.voice] : []),
                  ]),
                ]}
                display={(key) =>
                  localized(
                    data.voices.public.find((x) => x.id === key)!.name,
                    locale,
                  )
                }
                change={(x) => {
                  patch({ voice: x });
                  play(false);
                }}
              />
            </div>
            {voice && (
              <>
                <Action label="play" onClick={() => play(!listen)} />
                {listen && (
                  <audio
                    controls
                    autoPlay
                    src={
                      "/jsai-demo/design/voices/" +
                      (voice.lang.startsWith("zh")
                        ? "zh"
                        : voice.lang.startsWith("ja")
                          ? "ja"
                          : "en") +
                      ".mp3"
                    }
                  />
                )}
                {voice.gender !== v.config.gender && (
                  <small>{t("mismatch")}</small>
                )}
              </>
            )}
            <div className="an-fields">
              {(["cover", "preview"] as const).map((k) => (
                <Field key={k} label={k === "cover" ? "cover" : "previewFile"}>
                  <input
                    type="file"
                    accept={k === "cover" ? ".jpg,.jpeg,.png" : ".mp4"}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (
                        !(k === "cover" ? /\.(png|jpe?g)$/i : /\.mp4$/i).test(
                          f.name,
                        ) ||
                        f.size > (k === "cover" ? 10 : 50) * 1024 ** 2
                      ) {
                        fail("invalid");
                        return;
                      }
                      try {
                        patch(
                          k === "cover"
                            ? { cover: f.name, poster: await readThumbnail(f) }
                            : { preview: f.name },
                        );
                      } catch {
                        fail("invalid");
                        return;
                      }
                      fail("");
                    }}
                  />
                  <small>{v[k] || "—"}</small>
                </Field>
              ))}
            </div>
            <small>{t("singlePreviewHint")}</small>
            <Action
              label="sampleCover"
              onClick={() =>
                patch({ cover: "host.jpg", poster: "", preview: "preview.mp4" })
              }
            />
            <div className="an-fields">
              <Select
                label="audience"
                values={["allCustomers", "limited"]}
                value={v.limited ? "limited" : "allCustomers"}
                change={(x) => patch({ limited: x === "limited" })}
              />
              <Field label="weight">
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={v.weight}
                  onChange={(e) => patch({ weight: Number(e.target.value) })}
                />
              </Field>
            </div>
            {v.limited && (
              <>
                <Checks
                  items={data.groups.map((c) => ({ id: c.id, name: c.name }))}
                  ids={v.groups}
                  change={(groups) => patch({ groups })}
                />
                <CustomerPicker
                  pool={pool}
                  ids={v.customers}
                  onChange={(customers) => patch({ customers })}
                />
              </>
            )}
          </>
        )}
        {!editing && (
          <>
            <Upload add={add} single={!v.multi} onReading={setReading} />
            {v.clips.map((c, i) => (
              <div className="an-fields" key={c.id}>
                <Field label="clipName">
                  <input
                    required
                    value={c.name}
                    onChange={(e) => changeClip(i, { name: e.target.value })}
                  />
                </Field>
                <Field label="sceneNote">
                  <input
                    value={c.note}
                    onChange={(e) => changeClip(i, { note: e.target.value })}
                  />
                </Field>
                {!v.multi &&
                  (["start", "end"] as const).map((k) => (
                    <Field label={k} key={k}>
                      <input
                        type="number"
                        min={0}
                        max={c.seconds}
                        step="any"
                        value={c[k] ?? (k === "start" ? 0 : c.seconds)}
                        onChange={(e) =>
                          changeClip(i, { [k]: Number(e.target.value) })
                        }
                      />
                    </Field>
                  ))}
                <Action
                  label="remove"
                  onClick={() => clips(v.clips.filter((x) => x.id !== c.id))}
                />
              </div>
            ))}
            {!!v.clips.length && !append && (
              <>
                <div className="an-fields">
                  {(["main", "common"] as const).map((k) => (
                    <Select
                      key={k}
                      label={k}
                      values={v.clips.map((c) => c.id)}
                      value={k === "main" ? v.config.main : v.common}
                      display={(key) => v.clips.find((c) => c.id === key)!.name}
                      change={(key) =>
                        k === "main"
                          ? patch({ config: { ...v.config, main: key } })
                          : patch({ common: key })
                      }
                    />
                  ))}
                </div>
                <div className="an-derived-row">
                  <span>
                    {t("orientation")} ({t("autoDerived")}):{" "}
                    <strong>{t(derivedOrientation)}</strong>
                  </span>
                  <span>
                    {t("background")} ({t("autoDerived")}):{" "}
                    <strong>
                      {t(v.config.mode === "scene" ? "fixed" : "transparent")}
                    </strong>
                  </span>
                </div>
              </>
            )}
            <TrainingParams
              poster={v.poster}
              config={v.config}
              change={(config) => patch({ config })}
              clips={v.clips}
              locked={append}
              applyMasks={(m) =>
                patch({
                  clips: v.clips.map((c) => ({ ...c, mask: m[c.id] })),
                })
              }
            />
            <FaultSelect value={v.fault} change={(fault) => patch({ fault })} />
          </>
        )}
      </fieldset>
    </Dialog>
  );
}
