import {
  activePerson,
  can,
  scopeIds,
  type AccessData,
} from "../../shared/scenario/admin-access-model";
import { service } from "../../shared/scenario/entitlements";
import { workspace, audience, visible } from "../voices/access";
import { active, available } from "./rules";
import type { Workspace } from "../voices/types";
import type { Batch, Clone } from "./types";
export function userScope(s: AccessData, w: Workspace) {
  const user = workspace(s, w);
  if (!user) return;
  const m = user.customer.members.find((x) => x.email === w.email);
  return {
    ...user,
    manage:
      service(s, user.customer) !== "ended" &&
      (w.source !== "member" || !!m?.owner || !!m?.manageAnchors),
  };
}
export const managePublic = (s: AccessData, id: string) =>
  activePerson(s, id)?.org === "platform" && can(s, id, "anchors.manage");
export const administrator = (s: AccessData, id: string) =>
  managePublic(s, id) && ["super", "admin"].includes(activePerson(s, id)!.role);
export const canInspect = (s: AccessData, id: string, org: string) =>
  scopeIds(s, id).includes(org) &&
  (can(s, id, "anchors.view") || can(s, id, "anchors.review"));
export function reviewer(s: AccessData, id: string, a: Clone, b: Batch) {
  const p = activePerson(s, id);
  if (
    !p ||
    p.org !== "platform" ||
    !can(s, id, "anchors.review") ||
    !canInspect(s, id, a.org)
  )
    return "denied";
  if (p.email === b.author.email && p.role !== "super") return "selfReview";
  return null;
}
export function reviewQueue(s: AccessData, id: string) {
  const order = ["needs_ops_attention", "pending_review", "ready_to_train"];
  return s.anchors.clones
    .filter((a) => canInspect(s, id, a.org))
    .flatMap((a) =>
      a.batches.filter((b) => order.includes(b.status)).map((b) => ({ a, b })),
    )
    .sort(
      (x, y) =>
        order.indexOf(x.b.status) - order.indexOf(y.b.status) ||
        (x.b.status === "ready_to_train"
          ? x.b.updated - y.b.updated
          : x.b.at - y.b.at),
    );
}
export function library(s: AccessData, w: Workspace) {
  const user = userScope(s, w);
  if (!user) return [];
  return s.anchors.public
    .filter(
      (a) =>
        a.publish === "published" &&
        a.ready === "ready" &&
        audience(s, a).some((c) => c.id === w.org),
    )
    .sort(
      (a, b) =>
        Number(b.regions.includes(user.customer.country)) -
          Number(a.regions.includes(user.customer.country)) ||
        b.weight - a.weight ||
        b.updated - a.updated,
    );
}
export function preflight(s: AccessData, w: Workspace, id: string) {
  if (!userScope(s, w)) return "denied";
  if (library(s, w).some((a) => a.id === id)) return null;
  const a = s.anchors.clones.find((a) => a.org === w.org && a.id === id);
  if (!a || a.blocked || a.disabled) return "unavailable";
  return a.clips.some(available)
    ? null
    : a.batches.some(active)
      ? "waitTraining"
      : "unavailable";
}
export function recommended(s: AccessData, org: string, voice: string) {
  return s.voices.public.find((v) => v.id === voice && visible(s, v, org));
}
