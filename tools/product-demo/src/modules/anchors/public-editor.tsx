"use client";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import { Names } from "../voices/settings-page";
import { enabled, localized } from "../voices/types";
import { Checks } from "../admin/controls";
import { Dialog, useManagement } from "../admin/management-ui";
import { blankPublic } from "./seed";
import { Action, Field, Select, useText, useWrite } from "./common";
import { FaultSelect, TrainingParams, Upload, readThumbnail } from "./media-ui";
import { defaultLimits, makeClip, validateMedia } from "./rules";
import { publicAction } from "./public-model";
import type { Clip, PublicAnchor } from "./types";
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
    if (append) {
      a.clips = [];
      a.method = "video";
    }
    if (!old) {
      a.config.gender = "female";
      a.regions = enabled(data.voices.regions)
        .slice(0, 1)
        .map((o) => o.code);
    }
    return a;
  });
  const [task, setTask] = useState(""),
    [error, fail] = useState(""),
    [reading, setReading] = useState(false),
    [listen, play] = useState(false),
    [voiceGender, filterGender] = useState("");
  const editing = !!old && !append,
    patch = (p: Partial<PublicAnchor>) => set((s) => ({ ...s, ...p }));
  const stale = !!old && old.updated !== v.updated;
  function clips(list: Clip[]) {
    patch({
      clips: list,
      common: list.some((c) => c.id === v.common)
        ? v.common
        : (list[0]?.id ?? ""),
      config: {
        ...v.config,
        main: append
          ? v.config.main
          : list.some((c) => c.id === v.config.main)
            ? v.config.main
            : (list.find((c) => c.seconds >= 180)?.id ?? list[0]?.id ?? ""),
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
            ? { op: "append", clips: v.clips, method: v.method, fault: v.fault }
            : editing
              ? { op: "edit", meta: v }
              : { op: "create", value: v },
        );
        if (!err && !old) target = s.anchors.public[0]!.id;
        return err;
      })
    ) {
      close();
      done(target);
    }
  }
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
        {!editing && (
          <div className="an-fields">
            {!append && (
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
            <Select
              label="method"
              value={v.method}
              values={["model", "video"]}
              change={(x) => {
                clips([]);
                patch({ method: x as PublicAnchor["method"] });
              }}
            />
          </div>
        )}
        {!append && (
          <>
            <Names
              label={t("name")}
              value={v.name}
              change={(name) => patch({ name })}
              max={60}
            />
            <Names
              label={t("description")}
              value={v.description}
              change={(description) => patch({ description })}
              max={200}
            />
            <div className="an-fields">
              <Select
                label="orientation"
                values={["portrait", "landscape"]}
                value={v.orientation}
                change={(x) =>
                  patch({ orientation: x as PublicAnchor["orientation"] })
                }
              />
              {!editing && v.method === "model" && (
                <>
                  <Select
                    label="gender"
                    values={["female", "male"]}
                    value={v.config.gender}
                    change={(x) =>
                      patch({
                        config: { ...v.config, gender: x as "female" | "male" },
                      })
                    }
                  />
                  <Select
                    label="background"
                    values={["transparent", "fixed"]}
                    value={v.config.mode === "scene" ? "fixed" : "transparent"}
                    change={(x) =>
                      patch({
                        config: {
                          ...v.config,
                          mode: x === "fixed" ? "scene" : "green",
                        },
                      })
                    }
                  />
                </>
              )}
            </div>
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
                <Checks
                  items={data.customers
                    .filter((c) => !c.voided)
                    .map((c) => ({ id: c.id, name: c.name }))}
                  ids={v.customers}
                  change={(customers) => patch({ customers })}
                />
              </>
            )}
          </>
        )}
        {!editing && (
          <>
            {v.method === "video" ? (
              <Upload add={add} single={!v.multi} onReading={setReading} />
            ) : (
              <>
                {v.multi && (
                  <div className="an-row">
                    <Field label="taskId">
                      <input
                        value={task}
                        maxLength={120}
                        onChange={(e) => setTask(e.target.value)}
                      />
                    </Field>
                    <Action
                      label="importTask"
                      disabled={!task.trim()}
                      onClick={() =>
                        clips(
                          Array.from({ length: 4 }, (_, i) => ({
                            ...makeClip(
                              task + "-" + (i + 1) + ".mp4",
                              i ? 35 : 185,
                            ),
                            model: task + "-" + (i + 1),
                          })),
                        )
                      }
                    />
                  </div>
                )}
                {(v.multi || !v.clips.length) && (
                  <Action
                    label="addClip"
                    onClick={() =>
                      clips([
                        ...v.clips,
                        makeClip("clip-" + (v.clips.length + 1) + ".mp4", 185),
                      ])
                    }
                  />
                )}
              </>
            )}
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
                {v.method === "video" &&
                  !v.multi &&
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
                {v.method === "model" && (
                  <Field label="providerId">
                    <input
                      required
                      value={c.model}
                      onChange={(e) => changeClip(i, { model: e.target.value })}
                    />
                  </Field>
                )}
                <Action
                  label="remove"
                  onClick={() => clips(v.clips.filter((x) => x.id !== c.id))}
                />
              </div>
            ))}
            {!!v.clips.length && !append && (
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
            )}
            {v.method === "video" && (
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
            )}
            <FaultSelect value={v.fault} change={(fault) => patch({ fault })} />
          </>
        )}
      </fieldset>
    </Dialog>
  );
}
