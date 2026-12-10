import {
  activePerson,
  can,
  platform,
  sections,
  type AccessData,
  type Permission,
} from "../../shared/scenario/admin-access-model";
import { canView, isAdmin } from "../voices/access";
export const planned: Record<string, Permission> = {
  liveOps: "roles.view",
};
export function adminRoutes(s: AccessData, id: string) {
  const actor = activePerson(s, id),
    internal = actor?.org === platform;
  if (!actor) return [];
  return [
    ...sections
      .filter((k) => can(s, id, k))
      .map((k) => (k === "customers" ? "customerList" : k)),
    ...(canView(s, id)
      ? internal
        ? ["publicVoices", "voice-review"]
        : ["voice-review"]
      : []),
    ...(internal && can(s, id, "anchors.view") ? ["publicAnchors"] : []),
    ...(can(s, id, "anchors.view") || can(s, id, "anchors.review")
      ? ["cloneReview"]
      : []),
    ...(isAdmin(s, id) || (internal && can(s, id, "system_config.view"))
      ? ["voice-settings"]
      : []),
    ...(internal && can(s, id, "safety.view") ? ["words", "comments", "bans"] : []),
    ...(internal && can(s, id, "templates.view") ? ["templates"] : []),
    ...Object.keys(planned).filter((k) => internal && can(s, id, planned[k]!)),
  ];
}
export function pathFor(page: string) {
  if (
    ["customerList", "customer-groups", "agencies", "myAccess"].includes(page)
  )
    return ["business", "customerGroup"];
  if (["staff", "roles", "audit"].includes(page)) return ["manageUsers"];
  if (page === "voice-settings") return ["systemMenu"];
  if (page === "resources") return ["commercial"];
  if (["words", "comments", "bans"].includes(page))
    return ["business", "safety"];
  if (
    ["publicAnchors","cloneReview","templates"].includes(page) ||
    page === "voice-review" ||
    page === "publicVoices" ||
    (page in planned && page !== "liveOps" && page !== "systemMenu")
  )
    return ["business", "assetMenu"];
  return page === "liveOps" ? ["business"] : [];
}
