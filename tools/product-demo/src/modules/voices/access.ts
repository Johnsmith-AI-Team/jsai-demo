import {
  activePerson,
  can,
  platform,
  scopeIds,
  workspaceChoices,
  type AccessData,
} from "../../shared/scenario/admin-access-model";
import { service } from "../../shared/scenario/entitlements";
import type { Application, Operator, Workspace, PublicVoice } from "./types";

export function staff(s: AccessData, id: string): Operator | undefined {
  const p = activePerson(s, id);
  if (p)
    return {
      id,
      name: p.name,
      org: p.org,
      email: p.email,
      agency: s.agencies.find((a) => a.id === p.org)?.name,
    };
}
export function workspace(s: AccessData, w: Workspace) {
  const choice = workspaceChoices(s, w.email).find(
    (x) => x.source === w.source && x.customer.id === w.org,
  );
  if (!choice) return;
  const member = choice.customer.members.find((m) => m.email === w.email);
  const actor =
    w.source === "member"
      ? { id: w.email, email: w.email, org: w.org, name: member!.name }
      : staff(s, w.source)!;
  return {
    customer: choice.customer,
    actor,
    manage:
      service(s, choice.customer) !== "ended" &&
      (choice.owner || w.source !== "member" || !!member?.manageVoices),
  };
}
export function canView(s: AccessData, id: string, org?: string) {
  return can(s, id, "voices.view") && (!org || scopeIds(s, id).includes(org));
}
export const canReview = (s: AccessData, id: string, org: string) =>
  canView(s, id, org) &&
  activePerson(s, id)?.org === platform &&
  can(s, id, "voices.review");
export const canManage = (s: AccessData, id: string) =>
  activePerson(s, id)?.org === platform &&
  can(s, id, "voices.manage") &&
  canView(s, id);
export const isAdmin = (s: AccessData, id: string) =>
  canManage(s, id) && ["admin", "super"].includes(activePerson(s, id)!.role);
export const selfReview = (s: AccessData, id: string, r: Application) =>
  activePerson(s, id)?.email === r.author.email;
type Audience = Pick<PublicVoice, "limited" | "customers" | "groups">;
function includesCustomer(s: AccessData, v: Audience, org: string) {
  return (
    !v.limited ||
    v.customers.includes(org) ||
    s.groups.some((g) => v.groups.includes(g.id) && g.ids.includes(org))
  );
}
export function audience(s: AccessData, v: Audience) {
  return s.customers.filter(
    (c) => !c.disabled && !c.voided && includesCustomer(s, v, c.id),
  );
}
export function visible(s: AccessData, v: PublicVoice, org: string) {
  return (
    v.status === "ready" &&
    v.publish === "published" &&
    s.customers.some((c) => c.id === org && !c.disabled && !c.voided) &&
    includesCustomer(s, v, org)
  );
}
export function library(
  s: AccessData,
  w: Workspace,
  preferredLang?: string,
) {
  const user = workspace(s, w);
  if (!user) return [];
  const orgLang = user.customer.lang === "zh" ? "zh-CN" : user.customer.lang;
  const lang = preferredLang || orgLang;
  return s.voices.public
    .filter((v) => visible(s, v, w.org))
    .sort(
      (a, b) =>
        Number(b.languages.includes(lang)) -
          Number(a.languages.includes(lang)) ||
        b.weight - a.weight ||
        b.updated - a.updated,
    );
}
export function latestVoices(data: AccessData["voices"], org?: string) {
  const seen = new Set<string>();
  return data.requests.filter(
    (r) => (!org || r.org === org) && !seen.has(r.voice) && !!seen.add(r.voice),
  );
}
// Project the persisted events so refreshes or a second tab cannot duplicate an alert.
export function operationsAlerts(s: AccessData, id: string) {
  const ids = new Set(scopeIds(s, id));
  if (
    activePerson(s, id)?.org !== platform ||
    !can(s, id, "voices.review") ||
    !canView(s, id)
  )
    return [];
  return s.voices.requests
    .filter((r) => ids.has(r.org))
    .flatMap((r) =>
      r.events
        .filter((e) => ["pending", "exception", "failed"].includes(e.kind))
        .map((event) => ({ r, event })),
    )
    .sort((a, b) => b.event.at - a.event.at);
}
export function nextReview(queue: Application[], currentId: string) {
  const index = queue.findIndex((r) => r.id === currentId);
  const next = queue[index + 1] ?? queue[0];
  return next?.id === currentId ? undefined : next;
}
export function reviewRows(s: AccessData, id: string, todo: boolean) {
  const ids = scopeIds(s, id);
  if (!canView(s, id)) return [];
  const rows = latestVoices(s.voices).filter((r) => ids.includes(r.org));
  return todo
    ? rows
        .filter((r) => r.status === "pending" || r.status === "exception")
        .sort(
          (a, b) =>
            Number(b.status === "exception") -
              Number(a.status === "exception") || a.at - b.at,
        )
    : rows.sort((a, b) => b.updated - a.updated);
}
