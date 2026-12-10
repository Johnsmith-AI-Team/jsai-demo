import type { AccessData } from "../../shared/scenario/admin-access-model";
import { staff } from "../voices/access";
import { system } from "../voices/types";
import { managePublic } from "./access";
import { audit, operationsAlert } from "./events";
import { blankPublic } from "./seed";
import {
  available,
  defaultLimits,
  splitJobs,
  validateMedia,
  validGreen,
  validMasks,
  validPhoto,
} from "./rules";
import { delay, progress, retryJobs } from "./training";
import type { Clip, Fault, PublicAnchor, PublicMeta } from "./types";
export type PublicCommand =
  | { op: "create"; value: PublicAnchor }
  | { op: "edit"; meta: PublicMeta }
  | { op: "append"; clips: Clip[]; fault: Fault; method: "model" | "video" }
  | { op: "publish" | "delete" | "upgrade" | "retry" }
  | { op: "lip"; expected: boolean }
  | { op: "offline"; reason: string }
  | { op: "common" | "clipOffline" | "clipOnline" | "removeClip"; clip: string }
  | { op: "clipEdit"; clip: string; name: string; note: string; model: string };
export const canPublish = (a: PublicAnchor) =>
  a.ready === "ready" &&
  !!a.cover &&
  !!a.preview &&
  a.clips.some((c) => c.id === a.common && available(c));
function metaValid(
  s: AccessData,
  v: PublicMeta,
  old?: PublicAnchor,
  stageOne = false,
) {
  const dict = (
    codes: string[],
    rows: { code: string; enabled: boolean }[],
    previous: string[] = [],
  ) =>
    codes.every(
      (code) =>
        previous.includes(code) ||
        rows.some((x) => x.enabled && x.code === code),
    );
  const nameValid =
    !!v.name.en.trim() && Object.values(v.name).every((n) => n.length <= 60);
  const noteValid = !v.internalNote || v.internalNote.length <= 200;
  if (stageOne) return nameValid && noteValid;
  return (
    nameValid &&
    noteValid &&
    dict(v.regions, s.voices.regions, old?.regions) &&
    v.styles.length <= 5 &&
    dict(v.styles, s.anchors.styles, old?.styles) &&
    v.categories.length <= 5 &&
    dict(v.categories, s.anchors.categories, old?.categories) &&
    Number.isInteger(v.weight) &&
    v.weight >= 0 &&
    v.weight <= 9999 &&
    (!v.voice ||
      old?.voice === v.voice ||
      s.voices.public.some(
        (x) => x.id === v.voice && x.publish === "published",
      )) &&
    (!v.limited ||
      (v.groups.length + v.customers.length > 0 &&
        v.groups.every((k) => s.groups.some((g) => g.id === k)) &&
        v.customers.every((k) =>
          s.customers.some((c) => c.id === k && !c.voided),
        )))
  );
}
function validateInputs(
  s: AccessData,
  a: PublicAnchor,
  clips: Clip[],
  method: string,
  initial: boolean,
) {
  if (!clips.length || (!a.multi && clips.length !== 1)) return "fixClips";
  const clipIds = [...(initial ? [] : a.clips), ...clips].map((c) => c.id);
  if (
    new Set(clipIds).size !== clipIds.length ||
    clips.some((c) => !c.id || !c.name.trim())
  )
    return "fixClips";
  if (method === "model") {
    const models = s.anchors.public.flatMap((p) =>
        p.clips.map((c) => c.model.trim()),
      ),
      ids = clips.map((c) => c.model.trim());
    return ids.some((id) => !id || id.length > 128 || models.includes(id)) ||
      new Set(ids).size !== ids.length
      ? "modelId"
      : null;
  }
  const error = validateMedia(initial ? [] : a.clips, clips, {
    ...defaultLimits,
    upload: 1000,
    totalGB: 500,
  });
  if (error) return error;
  if (
    clips.some((c) => {
      const start = c.start ?? 0,
        end = c.end ?? c.seconds;
      return (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end > c.seconds ||
        start >= end
      );
    })
  )
    return "invalidMedia";
  if (
    initial &&
    !clips.some(
      (c) =>
        c.id === a.config.main && (c.end ?? c.seconds) - (c.start ?? 0) >= 180,
    )
  )
    return "shortMain";
  if (
    (a.config.mode === "green" && !validGreen(a.config)) ||
    (a.config.mode === "mask" && !validMasks(clips)) ||
    (a.config.multiFace && !validPhoto(a.config.photo))
  )
    return "checksFailed";
  return null;
}
function start(
  a: PublicAnchor,
  clips: Clip[],
  method: string,
  fault: Fault,
  at: number,
) {
  a.fault = fault;
  const failed = new Set(
    a.clips.filter((c) => c.status === "failed").map((c) => c.id),
  );
  a.jobs = [
    ...a.jobs.filter(
      (j) => j.status === "failed" && j.clips.some((id) => failed.has(id)),
    ),
    ...splitJobs(
      clips.map((c) => c.id),
      a.config.main,
      at,
    ),
  ];
  a.due = at + delay;
  for (const c of clips) {
    c.model = c.model.trim();
    c.status = "training";
    c.reason = "";
  }
  if (!a.clips.some(available))
    a.ready = method === "model" ? "pending" : "training";
}
function auditFields(a: PublicAnchor, clip?: string) {
  const c = a.clips.find((x) => x.id === clip);
  return [
    a.id,
    a.name.en,
    a.description.en,
    a.method,
    a.multi ? "multi" : "single",
    a.ready,
    a.publish,
    a.common,
    a.config.commonLip ? "commonLip" : "specificLip",
    a.orientation,
    ...a.regions,
    ...a.categories,
    ...a.styles,
    a.voice,
    a.cover,
    a.preview,
    a.limited ? [...a.customers, ...a.groups].join(", ") : "allCustomers",
    String(a.weight),
    String(a.clips.length),
    ...(c ? [c.id, c.name, c.note, c.model, c.status] : []),
  ];
}
export function publicAction(
  s: AccessData,
  id: string,
  anchor: string,
  cmd: PublicCommand,
  at = Date.now(),
): string | null {
  if (!managePublic(s, id)) return "denied";
  const who = staff(s, id)!;
  let a = s.anchors.public.find((x) => x.id === anchor);
  const clipId = "clip" in cmd ? cmd.clip : undefined;
  const before = a ? auditFields(a, clipId) : [];
  if (cmd.op === "create") {
    const v = structuredClone(cmd.value);
    if (
      !metaValid(s, v, undefined, true) ||
      !v.config.gender ||
      v.clips.some((c) => !c.name.trim())
    )
      return "invalid";
    const error = validateInputs(s, v, v.clips, v.method, true);
    if (error) return error;
    if (
      !v.clips.some((c) => c.id === v.common) ||
      !v.clips.some((c) => c.id === v.config.main)
    )
      return "fixClips";
    const mainClip = v.clips.find((c) => c.id === v.config.main) ?? v.clips[0]!;
    const derivedOrientation =
      v.method === "video"
        ? mainClip.width > mainClip.height
          ? "landscape"
          : "portrait"
        : v.orientation;
    const fixedName = v.name.en.trim();
    a = {
      ...blankPublic(),
      ...v,
      name: { en: fixedName, zh: fixedName, ja: fixedName },
      orientation: derivedOrientation,
      id: "PA-" + crypto.randomUUID().slice(0, 8),
      live: 0,
      planned: 0,
      publish: "unpublished",
      ever: false,
      ready: "pending",
    };
    s.anchors.public.unshift(a);
    start(a, a.clips, a.method, a.fault, at);
  } else {
    if (!a) return "denied";
    switch (cmd.op) {
      case "edit":
        if (
          !metaValid(s, cmd.meta, a) ||
          (a.publish === "published" && (!cmd.meta.cover || !cmd.meta.preview))
        )
          return "invalid";
        for (const key of Object.keys(cmd.meta) as (keyof PublicMeta)[]) {
          if (
            [
              "name",
              "description",
              "internalNote",
              "framingMeta",
              "regions",
              "styles",
              "categories",
              "voice",
              "cover",
              "poster",
              "preview",
              "limited",
              "customers",
              "groups",
              "weight",
            ].includes(key)
          )
            Object.assign(a, { [key]: cmd.meta[key] });
        }
        a.name = {
          en: a.name.en.trim(),
          zh: a.name.en.trim(),
          ja: a.name.en.trim(),
        };
        break;
      case "publish":
        if (!canPublish(a) || a.publish === "published")
          return "publishRequirements";
        a.publish = "published";
        a.ever = true;
        break;
      case "offline":
        if (
          a.publish !== "published" ||
          !cmd.reason.trim() ||
          cmd.reason.trim().length > 200
        )
          return "reasonRequired";
        a.publish = "offline";
        break;
      case "delete":
        if (a.ever) return "everPublished";
        s.anchors.public.splice(s.anchors.public.indexOf(a), 1);
        break;
      case "upgrade":
        if (a.multi) return "invalid";
        a.multi = true;
        break;
      case "append": {
        if (!a.multi || a.due || a.ready !== "ready") return "busy";
        const err = validateInputs(s, a, cmd.clips, cmd.method, false);
        if (err) return err;
        const clips = structuredClone(cmd.clips);
        a.clips.push(...clips);
        start(a, clips, cmd.method, cmd.fault, at);
        break;
      }
      case "lip":
        if (a.due || a.ready !== "ready") return "busyLip";
        if (a.config.commonLip !== cmd.expected) return "stale";
        a.config.commonLip = !a.config.commonLip;
        a.config.faceFeatureId = "FF-" + crypto.randomUUID();
        break;
      case "retry": {
        if (a.due) return "busy";
        const failed = a.clips.filter((c) => c.status === "failed");
        if (!failed.length) return "invalid";
        const ids = new Set(failed.map((c) => c.id));
        const jobs = a.jobs.filter(
          (j) => j.status === "failed" && j.clips.some((id) => ids.has(id)),
        );
        retryJobs(jobs, at);
        // A legacy cache may have clips whose original physical job was overwritten.
        const scheduled = new Set(jobs.flatMap((j) => j.clips));
        const orphaned = failed
          .filter((c) => !scheduled.has(c.id))
          .map((c) => c.id);
        if (orphaned.length)
          a.jobs.push(...splitJobs(orphaned, a.config.main, at));
        for (const c of failed) {
          c.status = "training";
          c.reason = "";
        }
        a.fault = "normal";
        a.due = at + delay;
        if (!a.clips.some(available)) a.ready = "training";
        break;
      }
      default: {
        const c = a.clips.find((x) => x.id === cmd.clip);
        if (!c) return "invalid";
        if (cmd.op === "common") {
          if (!available(c)) return "unavailable";
          a.common = c.id;
        }
        if (cmd.op === "clipOffline") {
          if (a.common === c.id) return "protectCommon";
          if (!available(c)) return "invalid";
          c.status = "offline";
        }
        if (cmd.op === "clipOnline") {
          if (c.status !== "offline") return "invalid";
          c.status = "ready";
        }
        if (cmd.op === "removeClip") {
          if (
            !["draft", "failed"].includes(c.status) ||
            (c.id === a.config.main && !!a.config.faceFeatureId)
          )
            return "lockedMain";
          a.clips = a.clips.filter((x) => x !== c);
        }
        if (cmd.op === "clipEdit") {
          if (!cmd.name.trim()) return "invalid";
          if (c.status === "failed" && cmd.model !== c.model) {
            if (
              !cmd.model.trim() ||
              cmd.model.length > 128 ||
              s.anchors.public.some((p) =>
                p.clips.some(
                  (x) => x !== c && x.model.trim() === cmd.model.trim(),
                ),
              )
            )
              return "modelId";
            c.model = cmd.model.trim();
          }
          c.name = cmd.name;
          c.note = cmd.note;
        }
        break;
      }
    }
  }
  a.updated = at;
  audit(
    s,
    who,
    cmd.op,
    "platform",
    before,
    cmd.op === "delete" ? [] : auditFields(a, clipId),
    cmd.op === "offline" ? cmd.reason : "",
    at,
  );
  return null;
}
export function advancePublic(s: AccessData, at: number) {
  for (const a of s.anchors.public) {
    if (!a.due || a.due > at) continue;
    const running = a.jobs.filter(
      (j) => j.status === "queued" || j.status === "training",
    );
    const state = progress(running, a.fault, at);
    if (state === "training") {
      a.due = at + delay;
      continue;
    }
    delete a.due;
    for (const j of running) {
      for (const c of a.clips.filter(
        (c) => j.clips.includes(c.id) && c.status === "training",
      )) {
        c.status =
          j.status === "failed" || c.model.toLowerCase().includes("bad")
            ? "failed"
            : "ready";
        c.reason = c.status === "failed" ? (j.error ?? "ST_INVALID_MODEL") : "";
        if (available(c)) c.model ||= "ST-" + c.id;
      }
      if (
        j.status === "succeeded" &&
        a.clips.some((c) => j.clips.includes(c.id) && c.status === "failed")
      ) {
        j.status = "failed";
        j.error = "ST_INVALID_MODEL";
      }
    }
    a.ready = a.clips.some((c) => available(c) || c.status === "offline")
      ? "ready"
      : "failed";
    if (a.ready === "ready") a.config.faceFeatureId ||= "FF-" + a.id;
    a.updated = at;
    if (running.some((j) => j.status === "failed"))
      operationsAlert(s, a, undefined, "failed", at, running);
    audit(
      s,
      system,
      "progress",
      "platform",
      [a.id],
      [a.ready],
      a.clips.find((c) => c.status === "failed")?.reason,
      at,
    );
  }
}
