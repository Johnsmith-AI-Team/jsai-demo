import { can, type AccessData } from "../../shared/scenario/admin-access-model";
import { staff } from "../voices/access";
import { system, type Operator } from "../voices/types";
import { administrator, canInspect, reviewer } from "./access";
import {
  active,
  available,
  effective,
  locked,
  splitJobs,
  sku,
  validGreen,
  validMasks,
  validPhoto,
} from "./rules";
import { audit, notify, refund, operationsAlert } from "./events";
import { finishBatch } from "./customer-model";
import type { Batch, Clone, Config, Fault, Job } from "./types";
export const delay = 3000;
export const configVersion = (a: Clone, b: Batch) =>
  JSON.stringify([
    b.config,
    a.clips.filter((c) => b.clips.includes(c.id)).map((c) => [c.id, c.mask]),
  ]);
export function trainingChecks(s: AccessData, a: Clone, b: Batch) {
  const clips = a.clips.filter((c) => b.clips.includes(c.id)),
    cfg = b.config,
    l = effective(s.anchors, a.org);
  const baseline = locked(a),
    main = a.clips.find((c) => c.id === cfg.main);
  return [
    clips.length > 0 &&
      clips.length === b.clips.length &&
      clips.every((c) => c.review === "approved"),
    ["female", "male"].includes(cfg.gender),
    !!main &&
      (baseline
        ? !!cfg.faceFeatureId &&
          cfg.main === a.config.main &&
          !(!b.initial && b.clips.includes(cfg.main))
        : b.clips.includes(cfg.main) && main.seconds >= l.mainSeconds),
    cfg.mode !== "green" || validGreen(cfg),
    cfg.mode !== "mask" || validMasks(clips),
    !cfg.multiFace || validPhoto(cfg.photo),
    (!b.initial || b.slot === "held") &&
      a.clips.filter(available).length + clips.length <= l.train,
    !a.batches.some((other) => other.id !== b.id && active(other)),
  ];
}
export type ReviewCommand =
  | { op: "review"; ids: string[]; approve: boolean; reason?: string }
  | {
      op: "config";
      config: Config;
      masks?: Record<string, string>;
      expected?: string;
    }
  | { op: "train"; fault: Fault; expected?: string }
  | { op: "retry" | "return" }
  | { op: "lip"; expected: boolean }
  | { op: "block" | "unblock" | "cancel" | "fail"; reason: string };
export function retryJobs(jobs: Job[], at: number) {
  for (const j of jobs)
    if (j.status === "failed") {
      j.status = "queued";
      j.attempts++;
      delete j.error;
      j.updated = at;
    }
}
export function progress(jobs: Job[], fault: Fault, at: number) {
  if (jobs.some((j) => j.status === "queued")) {
    for (const j of jobs)
      if (j.status === "queued") {
        j.status = "training";
        j.updated = at;
      }
    return "training";
  }
  for (const [i, j] of jobs.entries())
    if (j.status === "training") {
      j.status =
        fault === "fatal" ||
        (fault === "timeout" &&
          i === Math.min(1, jobs.length - 1) &&
          j.attempts === 1)
          ? "failed"
          : "succeeded";
      j.updated = at;
      if (j.status === "failed")
        j.error = fault === "fatal" ? "ST_INVALID_MEDIA" : "ST_TIMEOUT";
    }
  return jobs.some((j) => j.status === "failed")
    ? "needs_ops_attention"
    : "succeeded";
}
function closeFailed(
  s: AccessData,
  a: Clone,
  b: Batch,
  who: Operator,
  at: number,
) {
  const output = b.jobs
    .filter((j) => j.status === "succeeded")
    .flatMap((j) => j.clips);
  for (const c of a.clips.filter((c) => b.clips.includes(c.id))) {
    c.status = output.includes(c.id) ? "ready" : "failed";
    if (available(c)) c.model = "ST-" + c.id;
  }
  if (a.clips.some(available) && output.length) {
    a.paid = true;
    if (b.initial) b.slot = "settled";
    a.common ||= a.clips.find(available)!.id;
  } else {
    refund(s, a, b, who, at);
    if (!a.clips.some(available)) a.config.faceFeatureId = "";
  }
  for (const j of b.jobs)
    if (j.status === "training" || j.status === "queued") {
      j.status = "failed";
      j.updated = at;
      j.error = b.status === "canceled" ? "ST_CANCELED" : "ST_FAILED";
    }
  finishBatch(a, b, at);
  operationsAlert(s, a, b, b.status, at);
  notify(s, a, b, "noticeFailed", 0, at);
}
export function adminAction(
  s: AccessData,
  id: string,
  anchor: string,
  batch: string,
  cmd: ReviewCommand,
  at = Date.now(),
): string | null {
  const a = s.anchors.clones.find((x) => x.id === anchor),
    who = staff(s, id);
  if (!a || !who || !canInspect(s, id, a.org)) return "denied";
  const b = a.batches.find((x) => x.id === batch),
    before = [a.id, b?.id ?? "", b?.status ?? ""],
    after: string[] = [];
  let reason = "";
  if (cmd.op === "block" || cmd.op === "unblock") {
    if (!administrator(s, id)) return "denied";
    reason = cmd.reason.trim();
    if (!reason || reason.length > 200 || a.blocked === (cmd.op === "block"))
      return "reasonRequired";
    a.blocked = cmd.op === "block";
    a.blockReason = reason;
    notify(
      s,
      a,
      undefined,
      a.blocked ? "noticeBlocked" : "noticeUnblocked",
      0,
      at,
    );
  } else if (cmd.op === "lip") {
    if (who.org !== "platform" || !can(s, id, "anchors.review"))
      return "denied";
    if (a.live || a.batches.some(active) || !a.clips.some(available))
      return "busyLip";
    if (a.config.commonLip !== cmd.expected) return "stale";
    a.config.commonLip = !a.config.commonLip;
    a.config.faceFeatureId = "FF-" + crypto.randomUUID();
    after.push(String(a.config.commonLip));
  } else {
    if (!b) return "denied";
    const error = reviewer(s, id, a, b);
    if (error) return error;
    if (a.blocked || a.batches[0] !== b) return "unavailable";
    if (
      (cmd.op === "config" || cmd.op === "train") &&
      cmd.expected !== undefined &&
      configVersion(a, b) !== cmd.expected
    )
      return "stale";
    const clips = a.clips.filter((c) => b.clips.includes(c.id));
    switch (cmd.op) {
      case "review": {
        if (b.status !== "pending_review" || !cmd.ids.length) return "busy";
        const rows = clips.filter((c) => cmd.ids.includes(c.id));
        if (
          rows.length !== cmd.ids.length ||
          rows.some((c) => c.review !== "pending")
        )
          return "fixClips";
        reason = cmd.reason?.trim() ?? "";
        if (!cmd.approve && (!reason || reason.length > 500))
          return "reasonRequired";
        for (const c of rows) {
          c.review = cmd.approve ? "approved" : "rejected";
          c.reason = cmd.approve ? "" : reason;
        }
        after.push(...cmd.ids, cmd.approve ? "approved" : "rejected");
        if (clips.every((c) => c.review === "approved"))
          b.status = "ready_to_train";
        break;
      }
      case "return":
        if (
          b.status !== "pending_review" ||
          clips.some((c) => c.review === "pending") ||
          !clips.some((c) => c.review === "rejected")
        )
          return "fixClips";
        b.status = "rejected";
        refund(s, a, b, who, at);
        finishBatch(a, b, at);
        notify(
          s,
          a,
          b,
          "noticeRejected",
          clips.filter((c) => c.review === "rejected").length,
          at,
        );
        break;
      case "config": {
        if (!["pending_review", "ready_to_train"].includes(b.status))
          return "busy";
        const cfg = structuredClone(cmd.config);
        if (locked(a)) Object.assign(cfg, a.config);
        else cfg.faceFeatureId = "";
        const describeConfig = (value: Config) =>
          JSON.stringify(value, (field, v) =>
            field === "image" ? undefined : v,
          );
        before.push(describeConfig(b.config));
        b.config = cfg;
        a.config = structuredClone(cfg);
        after.push(describeConfig(cfg));
        if (cmd.masks) for (const c of clips) c.mask = cmd.masks[c.id];
        break;
      }
      case "train":
        if (
          b.status !== "ready_to_train" ||
          !trainingChecks(s, a, b).every(Boolean)
        )
          return "checksFailed";
        a.config.faceFeatureId ||= "FF-" + a.id;
        b.config = structuredClone(a.config);
        b.jobs = splitJobs(b.clips, b.config.main, at);
        b.status = "queued";
        b.due = at + delay;
        b.fault = cmd.fault;
        for (const c of clips) {
          c.status = "training";
          if (b.config.asr) {
            c.asr = "extracting";
            c.asrDue = at + delay * 2;
          }
        }
        break;
      case "retry":
        if (b.status !== "needs_ops_attention") return "busy";
        retryJobs(b.jobs, at);
        b.status = "queued";
        b.due = at + delay;
        break;
      case "cancel":
      case "fail":
        reason = cmd.reason.trim();
        if (!reason || reason.length > 500) return "reasonRequired";
        if (
          !(
            cmd.op === "fail"
              ? ["needs_ops_attention"]
              : ["queued", "training", "needs_ops_attention"]
          ).includes(b.status)
        )
          return "busy";
        b.status = cmd.op === "fail" ? "failed" : "canceled";
        b.reason = reason;
        closeFailed(s, a, b, who, at);
        break;
    }
    b.updated = at;
  }
  a.updated = at;
  audit(
    s,
    who,
    cmd.op,
    a.org,
    before,
    [...after, a.id, b?.id ?? "", b?.status ?? ""],
    reason,
    at,
  );
  if (
    b &&
    b.author.email === who.email &&
    ["review", "train", "return"].includes(cmd.op)
  )
    audit(s, who, "privileged", a.org, [a.id, b.id], [cmd.op], reason, at);
  return null;
}
export function advanceClones(s: AccessData, at: number) {
  for (const a of s.anchors.clones) {
    for (const c of a.clips)
      if (c.asrDue && c.asrDue <= at) {
        const batch = a.batches.find((b) => b.clips.includes(c.id));
        const fault = batch?.fault;
        c.asr =
          fault === "asrError" && c.asr === "extracting" && !c.asrRetry
            ? "error"
            : "done";
        c.transcript =
          c.asr === "done"
            ? s.customers
                .find((x) => x.id === a.org)
                ?.products.find((p) => c.products.includes(sku(p)))?.script ||
              s.voices.languages.find((l) => l.code === batch?.config.language)
                ?.samples[0] ||
              c.name
            : "";
        delete c.asrDue;
      }
    for (const b of a.batches) {
      if (!b.due || b.due > at) continue;
      if (b.status !== "queued" && b.status !== "training") {
        delete b.due;
        continue;
      }
      const previous = b.status;
      b.status = progress(b.jobs, b.fault, at);
      b.updated = a.updated = at;
      if (b.status === "training") b.due = at + delay;
      else {
        delete b.due;
        if (b.status === "succeeded") {
          for (const c of a.clips.filter((c) => b.clips.includes(c.id))) {
            c.status = "ready";
            c.model = "ST-" + c.id;
          }
          a.paid = true;
          if (b.initial) b.slot = "settled";
          a.common ||= a.config.main;
          finishBatch(a, b, at);
          notify(s, a, b, "noticeSuccess", b.clips.length, at);
        } else if (b.fault !== "fatal") {
          operationsAlert(s, a, b, b.status, at);
        } else {
          b.status = "failed";
          b.reason = "ST_INVALID_MEDIA";
          closeFailed(s, a, b, system, at);
        }
      }
      audit(
        s,
        system,
        "progress",
        a.org,
        [a.id, b.id, previous],
        [b.status],
        b.jobs.find((j) => j.error)?.error,
        at,
      );
    }
  }
}
