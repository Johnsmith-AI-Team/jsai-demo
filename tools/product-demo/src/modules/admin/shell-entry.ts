import { adminRoutes } from "./navigation";
import {
  activePerson,
  can,
  platform,
  sections,
  staffOrgAccess,
  visibleCustomers,
  type AccessData,
} from "../../shared/scenario/admin-access-model";

export function adminHomeView(data: AccessData, who: string) {
  const actor = activePerson(data, who);
  if (!actor) return null;

  // 客户在栏目清单中排第一；无客户权限时才取其他获准页面。
  return (
    sections.find((section) => can(data, who, section)) ??
    (can(data, who, "voices.view")
      ? "voice-review"
      : can(data, who, "anchors.view")
        ? actor.org === platform ? "publicAnchors" : "cloneReview"
        : can(data, who, "templates.view")
          ? "templates"
          : can(data, who, "safety.view")
            ? "words"
            : null)
  );
}

// 回跳只认后台页面编号。组织和客户用本次登录的身份重新校验。
export function adminLoginTarget(
  data: AccessData,
  who: string,
  locale: string,
  from: Pick<URLSearchParams, "get">,
) {
  const home = adminHomeView(data, who);
  if (!home) return null;
  let view: string = home;
  const params = new URLSearchParams({ as: who });
  const requested = from.get("returnView"),
    org = from.get("org"),
    customer = from.get("customer");
  const section = sections.find(
    (key) => key === (requested === "customerList" ? "customers" : requested),
  );
  if (section === "staff" && org && staffOrgAccess(data, who, org)) {
    view = section;
    params.set("org", org);
  } else if (
    section &&
    can(data, who, section) &&
    !(section === "staff" && org)
  ) {
    if (section !== "customers" || !customer) view = section;
    else if (visibleCustomers(data, who).some((c) => c.id === customer)) {
      view = section;
      params.set("customer", customer);
    }
  } else if (
    requested &&
    ["reports", "turnover", "regions", "sessions", "diagnostics"].includes(
      requested,
    ) &&
    activePerson(data, who)?.org === platform &&
    can(data, who, "roles")
  )
    view = requested;

  const featurePages = ["templates", "voice-review", "publicVoices", "voice-settings","publicAnchors","cloneReview","words","comments","bans"];
  if (
    requested &&
    featurePages.includes(requested) &&
    adminRoutes(data, who).includes(requested)
  )
    view = requested;
  const path = featurePages.includes(view)
    ? view
    : sections.find((key) => key === view);
  if (!path && view !== "adminHome") params.set("view", view);
  return `/${locale}/admin/${path ? `${path}/` : ""}?${params}`;
}
