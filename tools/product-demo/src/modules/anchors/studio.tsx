"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { Check, ScanFace, SlidersHorizontal, Video } from "lucide-react";
import { useState } from "react";
import { useLocale } from "@ai-live/i18n/react";
import { DesignLayer } from "../../shared/components/design-layer";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { visible } from "../voices/access";
import { localized, type Workspace } from "../voices/types";
import { available, customerStatus, sku } from "./rules";
import { preflight, recommended, userScope } from "./access";
import {
  Action,
  Confirm,
  Field,
  Select,
  Tick,
  useText,
  useWrite,
} from "./common";
import { hostImage } from "./media-ui";
import {
  editStudio,
  emptyStudio,
  studioHosts,
  type StudioEdit,
} from "./studio-model";
export function StudioDrawer({
  w,
  close,
}: {
  w: Workspace;
  close: () => void;
}) {
  const t = useText(),
    s = useAccess(),
    write = useWrite(),
    locale = useLocale(),
    user = userScope(s, w),
    [switchTo, request] = useState<{ from: string; to: string }>(),
    [checked, check] = useState(false),
    [scriptDraft, setScriptDraft] = useState<{
      anchor: string;
      previous: string;
      value: string;
    }>();
  if (!user) return null;
  const scene = s.anchors.studios[w.org] ?? emptyStudio(),
    all = studioHosts(s, w),
    host = all.find((x) => x.id === scene.anchor),
    pub = host && "voice" in host ? host : undefined;
  const voice = s.voices.public.find(
      (x) => x.id === scene.voice && visible(s, x, w.org),
    ),
    voices = s.voices.public.filter((x) => visible(s, x, w.org)),
    rec = pub && recommended(s, w.org, pub.voice),
    issue = preflight(s, w, scene.anchor);
  const usable = host?.clips.filter(available) ?? [],
    saved = s.anchors.publicMaps[w.org]?.[scene.anchor] ?? {};
  const display = (id: string) => {
    const h = all.find((x) => x.id === id);
    return h
      ? typeof h.name === "string"
        ? h.name
        : localized(h.name, locale)
      : t("unavailable");
  };
  const draft = scriptDraft?.anchor === scene.anchor ? scriptDraft : undefined;
  const apply = (edit: StudioEdit) =>
    write((d) => editStudio(d, w, scene.anchor, edit), "");
  function chooseHost(id: string) {
    if (!id || id === scene.anchor) return;
    if (scene.anchor) request({ from: scene.anchor, to: id });
    else void apply({ op: "host", id });
  }
  return (
    <DesignLayer
      kind="drawer"
      name="anchor-studio"
      title={t("studio")}
      icon={<Video size={18} />}
      close={close}
    >
      <div className="an-studio-layout scroll-area">
        <section className="an-studio-picker">
          <Select
            label="selectHost"
            allowEmpty
            value={scene.anchor}
            values={[
              ...new Set([
                ...all.map((x) => x.id),
                ...(scene.anchor ? [scene.anchor] : []),
              ]),
            ]}
            display={display}
            change={chooseHost}
          />
          {!all.length && <p className="an-empty">{t("noHosts")}</p>}
          <div className="an-contact-sheet" aria-label={t("selectHost")}>
            {(["mine", "public"] as const).map((group) => {
              const hosts = all.filter(
                (h) => "publish" in h === (group === "public"),
              );
              return (
                !!hosts.length && (
                  <section key={group}>
                    <h3>
                      {t(group)} <span>{hosts.length}</span>
                    </h3>
                    <div className="an-host-choices">
                      {hosts.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          aria-label={display(h.id)}
                          aria-pressed={h.id === scene.anchor}
                          onClick={() => chooseHost(h.id)}
                        >
                          <span
                            className="an-choice-photo"
                            style={{
                              backgroundImage: `url("${h.poster || hostImage}")`,
                            }}
                          >
                            {h.id === scene.anchor && (
                              <Check size={17} aria-hidden="true" />
                            )}
                          </span>
                          <strong>{display(h.id)}</strong>
                          <small>
                            {t(
                              "publish" in h
                                ? h.multi
                                  ? "multi"
                                  : "single"
                                : customerStatus(h),
                            )}
                          </small>
                        </button>
                      ))}
                    </div>
                  </section>
                )
              );
            })}
          </div>
        </section>
        <section className="an-studio-settings an-stack">
          {!scene.anchor && (
            <div className="an-preview-empty">
              <ScanFace size={44} strokeWidth={1.3} aria-hidden="true" />
              <h3>{t("pickHostTitle")}</h3>
              <p>{t("pickHostHint")}</p>
            </div>
          )}
          {scene.anchor && (
            <>
              {host && (
                <div key={host.id} className="an-studio-frame">
                  <div
                    className="an-stage-photo"
                    aria-hidden="true"
                    style={{
                      backgroundImage: `url("${host.poster || hostImage}")`,
                    }}
                  />
                  <div className="an-stage-facts">
                    <small>{t("pickHostTitle")}</small>
                    <strong>{display(host.id)}</strong>
                    <span>{t(pub ? "public" : "mine")}</span>
                    <span>
                      {t(
                        host.config.mode === "scene" ? "fixed" : "transparent",
                      )}
                    </span>
                  </div>
                </div>
              )}
              {issue && (
                <p role="alert" className="an-alert">
                  {t(issue)}
                </p>
              )}
              <h3 className="an-section-title">
                <SlidersHorizontal size={17} aria-hidden="true" />
                {t("showSetup")}
              </h3>
              <Select
                label="voice"
                allowEmpty
                value={voice?.id ?? ""}
                values={voices.map((v) => v.id)}
                display={(id) =>
                  localized(voices.find((v) => v.id === id)!.name, locale)
                }
                change={(v) => apply({ op: "voice", id: v })}
              />
              {rec && voice?.id === rec.id && (
                <small>{t("recommendedVoice")}</small>
              )}
              {pub?.voice && !rec && (
                <small className="mc-danger">{t("voiceOffline")}</small>
              )}
              {host && voice && host.config.gender !== voice.gender && (
                <div className="an-alert">
                  {t("mismatch")}
                  {rec && (
                    <Action
                      label="recommend"
                      onClick={() => apply({ op: "voice", id: rec.id })}
                    />
                  )}
                </div>
              )}
              <fieldset disabled={!host || host.config.mode === "scene"}>
                <Tick
                  label="changeBg"
                  value={
                    !!host && host.config.mode !== "scene" && scene.background
                  }
                  change={(background) =>
                    apply({ op: "background", value: background })
                  }
                />
              </fieldset>
              {host?.config.mode === "scene" && <small>{t("fixed")}</small>}
              <Field label="script">
                <textarea
                  value={draft?.value ?? scene.script}
                  disabled={!host}
                  onChange={(e) =>
                    setScriptDraft({
                      anchor: scene.anchor,
                      previous: draft?.previous ?? scene.script,
                      value: e.target.value,
                    })
                  }
                  onBlur={async () => {
                    if (
                      draft &&
                      (await apply({
                        op: "script",
                        previous: draft.previous,
                        value: draft.value,
                      }))
                    )
                      setScriptDraft((current) =>
                        current === draft ? undefined : current,
                      );
                  }}
                />
              </Field>
              {draft &&
                draft.previous !== scene.script &&
                draft.value !== scene.script && (
                  <div className="an-alert" role="alert">
                    {t("draftChanged")}{" "}
                    <Action
                      label="loadLatest"
                      onClick={() => setScriptDraft(undefined)}
                    />
                  </div>
                )}
              {user.customer.products.length > 0 && (
                <h3 className="an-section-title">{t("productClips")}</h3>
              )}
              {user.customer.products.map((p) => {
                const key = sku(p),
                  included = !scene.excludedProducts?.includes(key),
                  rotation = usable.filter((c) => c.products.includes(key)),
                  rotate = rotation.length > 1,
                  chosen =
                    scene.map[key] ??
                    saved[key] ??
                    (rotate ? "rotation" : (rotation[0]?.id ?? "")),
                  offline =
                    !!chosen &&
                    chosen !== "rotation" &&
                    !usable.some((c) => c.id === chosen);
                return (
                  <div key={key} className="an-field an-mapping-row">
                    <label className="an-row">
                      <input
                        type="checkbox"
                        checked={included}
                        disabled={!host}
                        onChange={(e) =>
                          apply({
                            op: "include",
                            product: key,
                            value: e.target.checked,
                          })
                        }
                      />
                      {p.name}
                    </label>
                    <DemoSelect
                      searchable
                      aria-label={p.name}
                      disabled={!included || !!issue || !host}
                      value={offline ? "" : chosen}
                      onChange={(e) => {
                        void apply({
                          op: "clip",
                          product: key,
                          previous: scene.map[key],
                          clip:
                            e.target.value === "rotation"
                              ? undefined
                              : e.target.value,
                        });
                      }}
                    >
                      {rotate && (
                        <option value="rotation">
                          {t("rotateClips")} ·{" "}
                          {rotation.map((c) => c.name).join(" / ")}
                        </option>
                      )}
                      <option value="">
                        {t("fallback")} ·{" "}
                        {usable.find((c) => c.id === host?.common)?.name ?? "—"}
                      </option>
                      {usable.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </DemoSelect>
                    {offline && (
                      <small className="mc-danger">
                        {t("unavailable")} · {t("fallback")}
                      </small>
                    )}
                  </div>
                );
              })}
              {!issue && host && user.manage && (
                <Action
                  label="syncMap"
                  disabled={!Object.keys(scene.map).length}
                  onClick={() =>
                    write((d) => {
                      const u = userScope(d, w),
                        room = d.anchors.studios[w.org];
                      if (
                        !u?.manage ||
                        !room ||
                        room.anchor !== scene.anchor ||
                        preflight(d, w, room.anchor)
                      )
                        return "denied";
                      if (
                        JSON.stringify(room.map) !== JSON.stringify(scene.map)
                      )
                        return "stale";
                      if (
                        Object.keys(room.map).some(
                          (k) => !u.customer.products.some((p) => sku(p) === k),
                        )
                      )
                        return "unavailable";
                      const h = studioHosts(d, w).find(
                        (x) => x.id === room.anchor,
                      )!;
                      if (
                        Object.values(room.map).some(
                          (k) =>
                            k &&
                            !h.clips.some((c) => c.id === k && available(c)),
                        )
                      )
                        return "unavailable";
                      if ("publish" in h) {
                        const maps = (d.anchors.publicMaps[w.org] ??= {});
                        maps[h.id] = { ...maps[h.id], ...room.map };
                      } else
                        for (const [key, clip] of Object.entries(room.map)) {
                          for (const c of h.clips)
                            c.products = c.products.filter((p) => p !== key);
                          h.clips
                            .find((c) => c.id === clip)
                            ?.products.push(key);
                        }
                      return null;
                    })
                  }
                />
              )}
            </>
          )}
        </section>
      </div>
      <footer className="an-studio-footer">
        {checked && scene.anchor && (
          <strong role="status" className="an-preflight" data-valid={!issue}>
            {t(issue ?? "passed")}
          </strong>
        )}
        <Action
          label="preflight"
          primary
          disabled={!scene.anchor}
          onClick={() => check(true)}
        />
      </footer>
      {switchTo && (
        <Confirm
          label="selectHost"
          close={() => request(undefined)}
          run={async () => {
            const ok = await write(
              (d) =>
                editStudio(d, w, switchTo.from, {
                  op: "host",
                  id: switchTo.to,
                }),
              "",
            );
            if (ok) check(false);
            return ok;
          }}
        >
          {t("changeHost")}
        </Confirm>
      )}
    </DesignLayer>
  );
}
