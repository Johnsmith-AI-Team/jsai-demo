import { seedTemplates } from "../../modules/templates/library";
import type { TemplateData } from "../../modules/templates/types";
import { anchorSeed, populate } from "../../modules/anchors/seed";
import type { AnchorData } from "../../modules/anchors/types";
import { seedVoices, seedRequests } from "../../modules/voices/catalogue";
import type { VoiceData } from "../../modules/voices/types";
import { seedSafety, type SafetyData } from "../../modules/safety/data";
import { customers, customerMarkets, customerChannels } from "../data/fixtures";
import {
  balance,
  current,
  dateFrom,
  kinds,
  lots,
  move,
  service,
  startBlock,
  take,
  validDate,
  type Lot,
  type LedgerRow,
  type Movement,
} from "./entitlements";
export { current } from "./entitlements";
export const platform = "platform";
export const operations = {
  customers: [
    "create",
    "edit",
    "toggle_status",
    "operate_workspace",
    "emergency_handover",
  ],
  customer_groups: ["manage"],
  agencies: ["manage"],
  resources: ["grant", "allocate"],
  staff: ["manage", "appoint_admin", "global_disable"],
  roles: ["manage"],
  audit: ["export"],
  voices: ["manage", "review"],
  anchors: ["manage", "review"],
  safety: ["rules_manage", "ban_manage", "global_ban"],
  templates: ["manage"],
  system_config: ["manage"],
} as const;
export const sections = [
  "customers",
  "customer-groups",
  "agencies",
  "resources",
  "staff",
  "roles",
  "audit",
] as const;
export type Section = (typeof sections)[number];
type Domain = keyof typeof operations;
export type Permission = {
  [K in Domain]: `${K}.${"view" | (typeof operations)[K][number]}`;
}[Domain];
export const domains = Object.keys(operations) as Domain[];
export const permissionList = domains.flatMap((d) =>
  ["view", ...operations[d]].map((op) => `${d}.${op}` as Permission),
);
export const reserved: Permission[] = [
  "staff.appoint_admin",
  "staff.global_disable",
  "customers.emergency_handover",
  "audit.export",
  "safety.global_ban",
];
export type AgencyTier = "basic" | "channel";
export const agencyTiers: Record<AgencyTier, Permission[]> = {
  basic: [
    "customers.view",
    "customers.edit",
    "customers.operate_workspace",
    "agencies.view",
    "resources.view",
    "resources.allocate",
    "staff.view",
    "staff.manage",
    "audit.view",
    "voices.view",
    "anchors.view",
  ],
  channel: [
    "customers.view",
    "customers.create",
    "customers.edit",
    "customers.operate_workspace",
    "agencies.view",
    "resources.view",
    "resources.allocate",
    "staff.view",
    "staff.manage",
    "audit.view",
    "voices.view",
    "anchors.view",
  ],
};
export const agencyPermissions: Permission[] = [...agencyTiers.channel];
export function changePermission(
  list: Permission[],
  key: Permission,
  on: boolean,
) {
  const prefix = key.split(".")[0] + ".",
    view = (prefix + "view") as Permission;
  return on
    ? [...new Set([...list, view, key])]
    : list.filter((k) => k !== key && (key !== view || !k.startsWith(prefix)));
}
export type Role = {
  id: string;
  org: string;
  label: string;
  custom?: boolean;
  permissions: Permission[];
};
export type Invite = { token: string; email: string; expires: string };
export type Person = {
  id: string;
  org: string;
  role: string;
  name: string;
  email: string;
  status: "active" | "invited" | "disabled" | "revoked";
  all: boolean;
  groups: string[];
  ids: string[];
  invite?: Invite;
};
export type Agency = {
  id: string;
  name: string;
  enabled: boolean;
  consoleAccess?: boolean;
  tier?: AgencyTier;
  ids: string[];
  permissions: Permission[];
  until: string;
  modes: string[];
  memo: string;
};
export type Group = {
  id: string;
  ownerOrgId?: string;
  name: string;
  description: string;
  ids: string[];
  updated: string;
};
export type Profile = {
  name: string;
  country: string;
  countries?: string[];
  lang: string;
  langs?: string[];
  zone: string;
  industry: string;
  currency: string;
  note: string;
};
export type PlatformChannelConfig = {
  id: string;
  name: string;
  enabled: boolean;
  countries: string[];
  publicScreen: boolean;
  privateMessage: boolean;
  maxReplyChars: number;
  maxSellingPointsChars: number;
};
export type SystemConfigData = {
  enterpriseDomains: string[];
  enforceEnterpriseDomain: boolean;
  channels: PlatformChannelConfig[];
};
export type Capability = { channels: string[]; obs: boolean; strategy: string };
export type Member = {
  name: string;
  email: string;
  owner: boolean;
  manageVoices?: boolean;
  manageAnchors?: boolean;
  disabled: boolean;
  joined: string;
};
export type CustomerAccount = Profile & {
  id: string;
  origin?: "admin" | "self";
  activated: boolean;
  disabled: boolean;
  voided: boolean;
  used: boolean;
  hadRights: boolean;
  live: number;
  streams: string[];
  created: string;
  members: Member[];
  invite?: Invite;
  revokedOwnerEmail?: string;
  shops: {
    name: string;
    channel: string;
    country?: string;
    currency?: string;
    id: string;
    until: string;
    sync: string;
    detached: boolean;
  }[];
  serviceExpiresAt?: string;
  settings: Capability;
  products: { name: string; sku?:string; script: string; image?: string }[];
};
export type Entry = {
  id: string;
  at: string;
  actor: string;
  actorName: string;
  org: string;
  action: string;
  target: string;
  before: string[];
  after: string[];
  reason: string;
  result: "success" | "failure" | "refused";
  failureCode?: string;
  web?: boolean;
  managed?: boolean;
};
export type AccessData = {
  templates: TemplateData;
  safety: SafetyData;
  voices: VoiceData;
  anchors: AnchorData;
  systemConfig: SystemConfigData;
  customers: CustomerAccount[];
  groups: Group[];
  roles: Role[];
  people: Person[];
  agencies: Agency[];
  lots: Lot[];
  ledger: LedgerRow[];
  log: Entry[];
  blocked: string[];
};
export const defaultSystemConfig = (): SystemConfigData => ({
  enterpriseDomains: ["johnsmith.ai"],
  enforceEnterpriseDomain: false,
  channels: [
    {
      id: "Shopee",
      name: "Shopee Live",
      enabled: true,
      countries: ["SG", "MY", "TH", "ID", "PH", "VN"],
      publicScreen: true,
      privateMessage: false,
      maxReplyChars: 150,
      maxSellingPointsChars: 600,
    },
    {
      id: "TikTok",
      name: "TikTok Shop",
      enabled: true,
      countries: ["SG", "MY", "TH", "ID", "PH", "VN", "US", "GB", "JP"],
      publicScreen: true,
      privateMessage: true,
      maxReplyChars: 150,
      maxSellingPointsChars: 500,
    },
  ],
});
export const baseIsoCountries = [
  "SG",
  "ID",
  "MY",
  "TH",
  "VN",
  "PH",
  "US",
  "GB",
  "JP",
  "CN",
] as const;
export function enabledChannelIds(s?: Pick<AccessData, "systemConfig">) {
  const channels = s?.systemConfig?.channels ?? defaultSystemConfig().channels;
  const active = channels.filter((c) => c.enabled).map((c) => c.id);
  return active.length ? active : [...customerChannels];
}
export function allChannelIds(s?: Pick<AccessData, "systemConfig">) {
  const channels = s?.systemConfig?.channels ?? defaultSystemConfig().channels;
  return channels.length ? channels.map((c) => c.id) : [...customerChannels];
}
export function channelLabel(
  s: Pick<AccessData, "systemConfig"> | undefined,
  id: string,
) {
  const channels = s?.systemConfig?.channels ?? defaultSystemConfig().channels;
  return channels.find((c) => c.id === id)?.name ?? id;
}
export function systemCountries(s?: Pick<AccessData, "systemConfig">) {
  const channels = s?.systemConfig?.channels ?? defaultSystemConfig().channels;
  return [
    ...new Set<string>([
      ...baseIsoCountries,
      ...channels.flatMap((c) => c.countries),
    ]),
  ];
}
export function isEnterpriseEmail(s: AccessData, email: string) {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  const allowed = s.systemConfig?.enterpriseDomains ?? ["johnsmith.ai"];
  return !allowed.length || allowed.includes(domain);
}
const invitation = (email: string, at: string, token: string) => ({
  token,
  email: email.toLowerCase().trim(),
  expires: dateFrom(at, 7),
});
const operator: Permission[] = [
  "templates.view", "templates.manage",
  "customers.view",
  "customers.edit",
  "customers.operate_workspace",
  "safety.view",
  "safety.ban_manage",
  // Preserve the existing scoped review demo for assigned operators.
  "voices.view",
  "voices.review",
  "anchors.view",
  "anchors.review",
];
const agencyRoles = (org: string): Role[] => [
  {
    org,
    id: "agencyManager",
    label: "agencyManager",
    permissions: [...agencyPermissions],
  },
  {
    org,
    id: "agencyStaff",
    label: "agencyStaff",
    permissions: [
      "customers.view",
      "customers.operate_workspace",
      "voices.view",
      "anchors.view",
    ],
  },
];
export function seedAccess(at = new Date().toISOString()): AccessData {
  const ids = customers.map((c) => c.id),
    aurora = "agency-aurora",
    north = "agency-north";
  const date = (n: number) => dateFrom(at, n).slice(0, 10);
  const person = (
    id: string,
    name: string,
    local: string,
    role: string,
    org = platform,
    scope: string[] = [],
    groups: string[] = [],
    all = false,
    status: Person["status"] = "active",
  ): Person => {
    const email = local + "@demo.local";
    return {
      id,
      name,
      email,
      role,
      org,
      ids: scope,
      groups,
      all,
      status,
      ...(status === "invited"
        ? { invite: invitation(email, at, "seed-" + id) }
        : {}),
    };
  };
  const roles: Role[] = [
    {
      org: platform,
      id: "super",
      label: "superAdmin",
      permissions: permissionList.filter(
        (k) => k !== "audit.export" && k !== "resources.allocate",
      ),
    },
    {
      org: platform,
      id: "admin",
      label: "administrator",
      permissions: [
        ...operator,
        "safety.rules_manage",
        "anchors.manage",
        "voices.manage",
        "customers.create",
        "customers.toggle_status",
        "customer_groups.view",
        "customer_groups.manage",
        "staff.view",
        "staff.manage",
        "agencies.view",
        "agencies.manage",
        "roles.view",
        "roles.manage",
        "audit.view",
        "system_config.view",
        "system_config.manage",
      ],
    },
    {
      org: platform,
      id: "operator",
      label: "operator",
      permissions: [...operator],
    },
    {
      org: platform,
      id: "reviewer",
      label: "reviewer",
      permissions: permissionList.filter((k) =>
        /^(voices|anchors|safety|templates)\./.test(k) && !reserved.includes(k),
      ),
    },
    {
      org: platform,
      id: "resource",
      label: "resourceAdmin",
      permissions: [
        "customers.view",
        "customers.create",
        "resources.view",
        "resources.grant",
      ],
    },
    {
      org: platform,
      id: "readonly",
      label: "readonly",
      permissions: ["customers.view", "templates.view"],
    },
    ...agencyRoles(aurora),
    ...agencyRoles(north),
  ];
  const people = [
    person(
      "platform-admin",
      "陈知远",
      "admin",
      "super",
      platform,
      ids.slice(0, 9),
      [],
      true,
    ),
    person(
      "platform-manager",
      "许嘉",
      "manager",
      "admin",
      platform,
      ["C-001"],
      ["sg"],
      true,
    ),
    person(
      "platform-operator-a",
      "运营 A",
      "ops.a",
      "operator",
      platform,
      ["C-003"],
      ["beauty"],
    ),
    person(
      "platform-operator-b",
      "运营 B",
      "ops.b",
      "operator",
      platform,
      ids.slice(10),
      ["night"],
    ),
    person(
      "platform-reviewer",
      "夏言",
      "review",
      "reviewer",
      platform,
      [],
      [],
      true,
    ),
    person(
      "platform-resource-admin",
      "沈宁",
      "resources",
      "resource",
      platform,
      [],
      [],
      true,
    ),
    person("platform-operator-unassigned", "新运营", "ops.new", "operator"),
    person(
      "platform-disabled",
      "周睿",
      "former",
      "operator",
      platform,
      [],
      [],
      false,
      "disabled",
    ),
    person(
      "platform-invited",
      "许舟",
      "invite",
      "operator",
      platform,
      [],
      [],
      false,
      "invited",
    ),
    person(
      "agency-manager",
      "顾遥",
      "aurora",
      "agencyManager",
      aurora,
      ids.slice(0, 2),
      [],
      true,
    ),
    person("agency-li", "小李", "li", "agencyStaff", aurora, ids.slice(0, 2)),
    person("agency-wang", "小王", "wang", "agencyStaff", aurora, ["C-005"]),
    person(
      "north-manager",
      "周洋",
      "north",
      "agencyManager",
      north,
      [],
      [],
      true,
    ),
    person(
      "platform-dual",
      "林双",
      "dual",
      "admin",
      platform,
      ["C-001", "C-002"],
      ["beauty"],
      true,
    ),
    person(
      "agency-dual",
      "林双",
      "dual",
      "agencyStaff",
      aurora,
      ["C-001", "C-002"],
    ),
    person("platform-observer", "顾宁", "observer", "readonly", platform, [], [], true),
  ];
  const agencies: Agency[] = [aurora, north].map((id, i) => {
    const tier: AgencyTier = i ? "basic" : "channel";
    return {
      id,
      name: i ? "北辰服务商" : "极光代运营",
      enabled: true,
      consoleAccess: true,
      tier,
      ids: customers.filter((c) => c.agencyId === id).map((c) => c.id),
      permissions: [...agencyTiers[tier]],
      until: i ? date(60) : "",
      modes: i ? ["managed"] : ["managed", "resale"],
      memo: "",
    };
  });
  const groups: Group[] = [
    {
      id: "beauty",
      ownerOrgId: platform,
      name: "东南亚美妆大客组",
      description: "SG · MY · TH",
      ids: ["C-001", "C-002", "C-008"],
      updated: at,
    },
    {
      id: "sg",
      ownerOrgId: platform,
      name: "新加坡 Shopee 重点组",
      description: "Shopee · SG",
      ids: ["C-001", "C-005"],
      updated: at,
    },
    {
      id: "night",
      ownerOrgId: platform,
      name: "夜班值守保障组",
      description: "22:00 – 06:00 UTC+8",
      ids: ["C-002", "C-007", "C-009"],
      updated: at,
    },
  ];
  const s: AccessData = {
    templates: seedTemplates(),
    safety: seedSafety(Date.parse(at)),
    voices: seedVoices(),
    anchors: anchorSeed(),
    systemConfig: defaultSystemConfig(),
    roles,
    people,
    agencies,
    groups,
    customers: [],
    blocked: [],
    lots: [],
    ledger: [],
    log: [],
  };
  function provision(
    org: string,
    values: number[],
    days: number,
    from = platform,
  ) {
    kinds.forEach((kind, i) => {
      const until = i === 1 ? date(days) : "",
        left = values[i]!,
        created = dateFrom(at, -30);
      if (!left && i !== 1) return;
      const source =
        from === platform
          ? undefined
          : s.lots.find((l) => l.org === from && l.kind === kind);
      if (source) source.left -= left;
      s.lots.push({
        org,
        kind,
        from,
        left,
        until,
        at: created,
        sourceExpiry: source?.until,
      });
      s.ledger.push({
        id: org + kind + from,
        actor: from === platform ? "platform-admin" : "agency-manager",
        at: created,
        from,
        to: org,
        action: from === platform ? "grant" : "allocate",
        kind,
        amount: left,
        before: 0,
        after: left,
        until,
        reason: "",
      });
    });
  }
  provision(aurora, [5, 6300, 10, 6], 60);
  provision(north, [2, 2400, 4, 2], 30);
  customers.forEach((c, i) => {
    const id = c.id,
      pending = i === 6,
      email = i === 0 ? "ops.a@demo.local" : "owner" + (i + 1) + "@demo.local",
      live = c.liveStatus === "live" ? (i === 0 ? 2 : 1) : 0;
    const [country, lang, zone, currency] = customerMarkets[i]!;
    const countries = i === 0 ? ["SG", "MY", "TH"] : i === 1 ? ["MY", "SG"] : [country];
    const langs = i === 0 ? ["en", "th", "zh"] : i === 1 ? ["ms", "en"] : [lang];
    const created = dateFrom(at, -60 + i);
    const serviceDays = i === 1 ? 4 : i === 2 ? -2 : 45 + i;
    s.customers.push({
      id,
      origin: i === 5 ? "self" : "admin",
      name: c.name,
      country,
      countries,
      lang,
      langs,
      zone,
      currency,
      industry: c.industryKey,
      note: "",
      activated: !pending,
      disabled: i === 8,
      voided: false,
      used: !!live,
      hadRights: ![5, 6].includes(i),
      serviceExpiresAt: ![5, 6].includes(i) ? date(serviceDays) : "",
      live,
      streams: Array(live).fill(platform),
      created,
      members: pending
        ? []
        : [
            {
              name: c.owner,
              email,
              owner: true,
              disabled: false,
              joined: created,
            },
            {
              name: "周雨",
              email: "zhouyu" + i + "@demo.local",
              owner: false,
              disabled: false,
              joined: dateFrom(at, -15),
            },
          ],
      ...(pending ? { invite: invitation(email, at, "seed-" + id) } : {}),
      shops: customerChannels.map((channel, j) => {
        const shopCountry = i === 0 && j === 1 ? "TH" : country;
        const shopCurrency = i === 0 && j === 1 ? "THB" : currency;
        return {
          channel,
          country: shopCountry,
          currency: shopCurrency,
          id: shopCountry + "-" + (730200 + i * 10 + j),
          name: c.name + " · " + shopCountry + (j ? " Live" : " Mall"),
          until: date(j ? 30 : i % 4 === 0 ? 3 : i === 2 ? -2 : 80),
          sync: dateFrom(at, -1),
          detached: i === 7 && !!j,
        };
      }),
      settings: {
        channels: [...customerChannels],
        obs: i % 2 === 0,
        strategy: "resumeProduct",
      },
      products:
        i === 0
          ? [
              {
                name: "Lumière · Hydrating Serum",
                script: "30 ml · SG-730200",
                image: "serum.jpg",
              },
              {
                name: "Lumière · Cloud Cream",
                script: "50 ml · SG-730201",
                image: "cream.jpg",
              },
              {
                name: "Lumière · UV Shield SPF 50",
                script: "50 ml · SG-730202",
                image: "sun.jpg",
              },
            ]
          : [],
    });
    if (i !== 5 && i !== 6)
      provision(
        id,
        [i === 0 ? 3 : 2, i === 3 ? 0 : c.liveMinutes, i % 4, i === 0 ? 2 : i % 3],
        i === 1 ? 4 : i === 2 ? -2 : 45 + i,
      );
  });
  provision("C-001", [1, 300, 1, 0], 25, aurora);
  s.log.push(
    {
      id: "seed-audit-agency",
      at: dateFrom(at, -1),
      actor: "platform-admin",
      actorName: "陈知远",
      org: platform,
      action: "agency",
      target: aurora,
      before: ["tierBasic"],
      after: ["tierChannel", "enabled"],
      reason: "开通渠道新建客户权限档位",
      result: "success",
    },
    {
      id: "seed-audit-expiry",
      at: dateFrom(at, -2),
      actor: "platform-manager",
      actorName: "许嘉",
      org: platform,
      action: "serviceExpiry",
      target: "C-001",
      before: [date(30)],
      after: [date(45)],
      reason: "大促续签服务有效期",
      result: "success",
    },
  );
  seedRequests(s);
  populate(s, Date.parse(at));
  return s;
}
export const agencyOn = (a: Agency, date?: string) =>
  a.enabled && current(a.until, date);
export function activePerson(s: AccessData, id: string, date?: string) {
  const p = s.people.find((p) => p.id === id);
  return p?.status === "active" &&
    !s.blocked.includes(p.email) &&
    (p.org === platform ||
      s.agencies.some(
        (a) =>
          a.id === p.org &&
          agencyOn(a, date) &&
          a.consoleAccess !== false,
      ))
    ? p
    : undefined;
}
export function adminIdentities(
  s: AccessData,
  idOrEmail: string,
  date?: string,
) {
  const email = (
    idOrEmail.includes("@")
      ? idOrEmail
      : (s.people.find((x) => x.id === idOrEmail)?.email ?? "")
  )
    .trim()
    .toLowerCase();
  if (!email || s.blocked.includes(email)) return [];
  return s.people
    .filter((x) => x.email === email && !!activePerson(s, x.id, date))
    .sort(
      (a, b) =>
        Number(b.org === platform) - Number(a.org === platform) ||
        a.org.localeCompare(b.org),
    );
}
export function defaultAdminIdentity(
  s: AccessData,
  email: string,
  preferredOrg?: string | null,
  date?: string,
) {
  const list = adminIdentities(s, email, date);
  return (
    (preferredOrg ? list.find((x) => x.org === preferredOrg) : undefined) ??
    list.find((x) => x.org === platform) ??
    list[0]
  );
}
export function can(
  s: AccessData,
  id: string,
  permission: Permission | Section,
) {
  const p = activePerson(s, id);
  if (!p) return false;
  const key = (
    permission.includes(".")
      ? permission
      : permission.replace("-", "_") + ".view"
  ) as Permission;
  if (p.org !== platform && /^(voices|anchors)\.(review|manage)$/.test(key))
    return false;
  if (
    (key.startsWith("safety.") ||
      key.startsWith("templates.") ||
      key.startsWith("system_config.")) &&
    p.org !== platform
  )
    return false;
  if (reserved.includes(key) && p.role !== "super") return false;
  if (key.startsWith("customer_groups.") && (!p.all || p.org !== platform))
    return false;
  const role = s.roles.find((r) => r.id === p.role && r.org === p.org);
  return (
    !!role?.permissions.includes(key) &&
    (p.org === platform ||
      !!s.agencies.find((a) => a.id === p.org)?.permissions.includes(key))
  );
}
export const assignedIds = (s: AccessData, p: Person) => [
  ...new Set([
    ...p.ids,
    ...s.groups.filter((g) => p.groups.includes(g.id)).flatMap((g) => g.ids),
  ]),
];
export function scopeIds(s: AccessData, id: string) {
  const p = activePerson(s, id);
  if (!p) return [];
  const own = assignedIds(s, p),
    agency = s.agencies.find((a) => a.id === p.org);
  return s.customers
    .filter(
      (c) =>
        !c.voided &&
        (!agency || agency.ids.includes(c.id)) &&
        (p.all || own.includes(c.id)),
    )
    .map((c) => c.id);
}
export function visibleCustomers(s: AccessData, id: string) {
  const ids = can(s, id, "customers") ? scopeIds(s, id) : [];
  return s.customers.filter((c) => ids.includes(c.id));
}
export function canOperate(s: AccessData, id: string, target: string) {
  const p = activePerson(s, id);
  return (
    !!p &&
    can(s, id, "customers.operate_workspace") &&
    assignedIds(s, p).includes(target) &&
    visibleCustomers(s, id).some((c) => c.id === target && !c.disabled)
  );
}
export function workspaceChoices(s: AccessData, email: string) {
  if (s.blocked.includes(email)) return [];
  return s.customers
    .filter((c) => !c.voided && !c.disabled)
    .flatMap((c) => {
      const member = c.members.find((m) => m.email === email && !m.disabled);
      return [
        ...(member ? [{ source: "member", owner: member.owner }] : []),
        ...s.people
          .filter((p) => p.email === email && canOperate(s, p.id, c.id))
          .map((p) => ({ source: p.id, owner: false })),
      ].map((x) => ({ ...x, customer: c }));
    })
    .sort(
      (a, b) =>
        Number(b.source === "member") - Number(a.source === "member") ||
        a.source.localeCompare(b.source),
    );
}
export function staffOrgAccess(
  s: AccessData,
  id: string,
  org: string,
  edit = false,
) {
  const p = activePerson(s, id);
  return p?.org === org
    ? can(s, id, edit ? "staff.manage" : "staff")
    : p?.org === platform &&
        s.agencies.some((a) => a.id === org) &&
        can(s, id, edit ? "agencies.manage" : "agencies");
}
export function roleChoices(s: AccessData, id: string, org: string) {
  const p = activePerson(s, id);
  return s.roles.filter(
    (r) =>
      r.org === org &&
      (p?.role === "super" ||
        (p?.org === org &&
          !["super", "admin"].includes(r.id) &&
          r.permissions.every(
            (k) =>
              can(s, id, k) ||
              (org !== platform &&
                !s.agencies.find((a) => a.id === org)?.permissions.includes(k)),
          ))),
  );
}
export function canManagePerson(s: AccessData, actor: string, person: Person) {
  const manager = activePerson(s, actor);
  if (!manager || manager.org !== person.org || !can(s, actor, "staff.manage"))
    return false;
  if (manager.role === "super") return true;
  if ((person.all && !manager.all) || ["admin", "super"].includes(person.role))
    return false;
  const permitted = scopeIds(s, actor);
  return (
    assignedIds(s, person).every((id) => permitted.includes(id)) &&
    roleChoices(s, actor, person.org).some((role) => role.id === person.role)
  );
}
export const voidable = (c: CustomerAccount) =>
  !c.activated &&
  !c.used &&
  !c.disabled &&
  !c.voided &&
  !c.products.length &&
  !c.members.length;
export function scopedLog(s: AccessData, id: string, now = new Date()) {
  const p = activePerson(s, id),
    since = new Date(now);
  since.setUTCFullYear(since.getUTCFullYear() - 1);
  if (!p || !can(s, id, "audit")) return [];
  const ids = scopeIds(s, id);
  return s.log.filter(
    (e) =>
      (!e.web ||
        e.managed ||
        (e.action !== "prepare" && !e.action.startsWith("safety_org_"))) &&
      Date.parse(e.at) > since.getTime() &&
      (p.org === platform || e.org === p.org) &&
      ((p.org === platform && p.all) ||
        !s.customers.some((c) => c.id === e.target) ||
        ids.includes(e.target)),
  );
}

export type Pair = { staff: string; target: string; group: boolean };
export function previewBatch(
  s: AccessData,
  actor: string,
  pairs: Pair[],
  add: boolean,
) {
  const manager = activePerson(s, actor),
    allowed = scopeIds(s, actor);
  return pairs.map((pair) => {
    const { staff, target, group } = pair,
      p = activePerson(s, staff),
      g = s.groups.find((g) => g.id === target),
      c = s.customers.find((c) => c.id === target);
    const linked = (group ? p?.groups : p?.ids)?.includes(target);
    const state =
      !manager ||
      !p ||
      p.org !== manager.org ||
      !canManagePerson(s, actor, p) ||
      (group
        ? !manager.all || manager.org !== platform || !g
        : !allowed.includes(target))
        ? "denied"
        : linked === add
          ? "unchanged"
          : add &&
              (c?.disabled ||
                (group &&
                  g?.ids.some((id) =>
                    s.customers.some(
                      (customer) => customer.id === id && customer.disabled,
                    ),
                  )))
            ? "disabledBlock"
            : "changed";
    return {
      staff,
      target,
      group,
      state,
      affected: group ? [...(g?.ids ?? [])] : [target],
    };
  });
}
export type Command =
  | {
      type: "create";
      profile: Profile;
      email: string;
      groups: string[];
      agency: string;
      assign: boolean;
    }
  | {
      type: "profile";
      id: string;
      profile: Profile;
      groups: string[];
      agency?: string;
      expected: CustomerAccount;
      expectedGroups: string[];
      expectedAgency?: string;
    }
  | {
      type: "serviceExpiry";
      id: string;
      until: string;
      reason: string;
      expected?: string;
    }
  | {
      type: "systemConfig";
      config: SystemConfigData;
      reason: string;
    }
  | {
      type: "disable" | "restore" | "void";
      id: string;
      reason: string;
      end?: boolean;
      expected?: CustomerAccount;
    }
  | {
      type: "resendOwner" | "replaceOwner" | "handover";
      id: string;
      email: string;
      reason?: string;
      ticket?: string;
      existing?: boolean;
      expected?: CustomerAccount;
    }
  | { type: "revokeOwnerInvite"; id: string; expected: CustomerAccount }
  | { type: "accept"; token: string; email: string }
  | { type: "decline"; token: string; email: string }
  | { type: "accountProfile"; name?: string; passwordChanged?: boolean }
  | { type: "group" | "deleteGroup"; group: Group; expected?: Group }
  | { type: "member"; person: Person; expected?: Person }
  | {
      type: "stop" | "restart" | "globalDisable" | "resend" | "revoke";
      expected?: Person;
      id: string;
    }
  | { type: "batch"; add: boolean; rows: ReturnType<typeof previewBatch> }
  | {
      type: "role" | "deleteRole";
      role: Role;
      expected?: Role;
      expectedMembers?: string[];
    }
  | {
      type: "agency";
      agency: Agency;
      expected?: Agency;
      manager?: { name: string; email: string };
    }
  | Movement
  | {
      type: "cancelRequest";
      reservation: string;
      id: string;
      source: string;
      email: string;
    }
  | {
      type: "prepare" | "start" | "finish" | "requestVoice" | "requestAnchor";
      id: string;
      source: string;
      email: string;
      name?: string;
      script?: string;
    };
export type Result =
  | { ok: true; data: AccessData }
  | { ok: false; error: string };
const reject = (error = "denied"): Result => ({ ok: false, error });
const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
export const inviteExpired = (invite: Invite, at = new Date().toISOString()) =>
  invite.expires <= at;
export const emailOK = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const validName = (s: string, len = 60) =>
  s.trim().length > 0 && Array.from(s.trim()).length <= len;
const validPermissions = (list: Permission[], allowed: Permission[]) =>
  list.every(
    (k) =>
      allowed.includes(k) &&
      list.includes((k.split(".")[0] + ".view") as Permission),
  );
export const mask = (email: string) => email.replace(/^(.).*@/, "$1•••@");
export const groupIds = (s: AccessData, id: string) =>
  s.groups.filter((g) => g.ids.includes(id)).map((g) => g.id);
export const profileOf = ({
  name,
  country,
  countries,
  lang,
  langs,
  zone,
  industry,
  currency,
  note,
}: Profile): Profile => {
  const nextCountries = [
    ...new Set((countries ?? (country ? [country] : [])).filter(Boolean)),
  ];
  const nextLangs = [
    ...new Set((langs ?? (lang ? [lang] : [])).filter(Boolean)),
  ];
  return {
    name,
    country: nextCountries[0] ?? "",
    countries: nextCountries,
    lang: nextLangs[0] ?? "",
    langs: nextLangs,
    zone: zone || "UTC",
    industry,
    currency,
    note,
  };
};
export const toggle = (list: string[], id: string, on: boolean) =>
  on ? [...new Set([...list, id])] : list.filter((x) => x !== id);
export function lastAdmin(s: AccessData, p: Person) {
  return (
    p.status === "active" &&
    ["super", "agencyManager"].includes(p.role) &&
    !s.people.some(
      (x) =>
        x.id !== p.id &&
        x.org === p.org &&
        x.role === p.role &&
        x.status === "active" &&
        !s.blocked.includes(x.email),
    )
  );
}
export function roleMembers(s: AccessData, r: Role) {
  return s.people
    .filter((x) => x.org === r.org && x.role === r.id && x.status !== "revoked")
    .map((x) => x.id)
    .sort();
}
function profileLog(v: Profile, groups: string[], internal: boolean) {
  const { note, countries, langs, ...fields } = v;
  return [
    fields.name,
    ...(countries ?? []),
    ...(langs ?? []),
    fields.zone,
    fields.industry,
    fields.currency,
    ...(internal ? [note, ...groups] : []),
  ];
}
function redact(text: string) {
  return text
    .replace(/(?:https?:\/\/|\/jsai-demo\/)[^\s]*[?&]invite=[^\s]*/gi, "•••")
    .replace(
      /((?:invite|token|password|验证码|密码)\s*[:=：]\s*)[^\s,，]+/gi,
      "$1•••",
    )
    .replace(/[\w.+-]+@[\w.-]+\.[\w-]+/g, mask)
    .replace(/(^|[^\w-])\+?\d(?:[ -]?\d){9,14}(?![\w-])/g, "$1•••");
}
// Never copy attempted payloads, invitation tokens or unknown target IDs to the log.
export function recordRejection(
  s: AccessData,
  actor: string,
  cmd: Command,
  error: string,
  at: string,
  id: string,
): AccessData {
  const person = s.people.find((x) => x.id === actor);
  if (
    !person ||
    cmd.type === "accept" ||
    cmd.type === "decline" ||
    s.log.some((row) => row.id === id)
  )
    return s;
  const target =
    cmd.type === "quota"
      ? cmd.to
      : "id" in cmd
        ? cmd.id
        : "role" in cmd
          ? cmd.role.id
          : "group" in cmd
            ? cmd.group.id
            : cmd.type === "agency"
              ? cmd.agency.id
              : "person" in cmd
                ? cmd.person.id
                : "";
  const visible =
    scopeIds(s, actor).includes(target) ||
    s.roles.some((x) => x.org === person.org && x.id === target) ||
    s.people.some((x) => x.org === person.org && x.id === target) ||
    (person.org === platform &&
      person.all &&
      [...s.agencies, ...s.groups].some((x) => x.id === target));
  const row: Entry = {
    id,
    at,
    actor,
    actorName: person.name,
    org: person.org,
    action:
      cmd.type === "quota"
        ? cmd.action
        : cmd.type === "batch"
          ? cmd.add
            ? "assign"
            : "unassign"
          : cmd.type,
    target: visible ? target : person.org,
    before: [],
    after: [],
    reason: "",
    failureCode: error,
    result: error === "denied" ? "refused" : "failure",
  };
  return { ...s, log: [row, ...s.log] };
}
export function applyAccess(
  s: AccessData,
  actor: string,
  cmd: Command,
  at = new Date().toISOString(),
  eventId: string = crypto.randomUUID(),
): Result {
  if (s.log.some((e) => e.id === eventId)) return { ok: true, data: s };
  const date = at.slice(0, 10),
    next = structuredClone(s),
    p = activePerson(s, actor, date);
  const allowed = (k: Permission) => can(s, actor, k);
  const entry: Entry = {
    id: eventId,
    at,
    actor,
    actorName: p?.name ?? "",
    org: p?.org ?? "",
    action: cmd.type,
    target: "id" in cmd ? cmd.id : "",
    before: [],
    after: [],
    reason: "reason" in cmd ? (cmd.reason?.trim() ?? "") : "",
    result: "success",
  };
  const done = () => {
    entry.reason = redact(entry.reason);
    entry.before = entry.before.map(redact);
    entry.after = entry.after.map(redact);
    for (const row of next.ledger) {
      if (row.id === eventId) row.reason = redact(row.reason);
    }
    next.log.unshift(entry);
    return { ok: true as const, data: next };
  };
  if (cmd.type === "decline") {
    const email = cmd.email.trim().toLowerCase(),
      member = next.people.find((x) => x.invite?.token === cmd.token),
      c = next.customers.find((x) => x.invite?.token === cmd.token);
    const invite = member?.invite ?? c?.invite;
    if (
      !invite ||
      inviteExpired(invite, at) ||
      c?.disabled ||
      c?.voided
    )
      return reject("invalidInvite");
    if (!email || invite.email !== email) return reject("emailMismatch");
    if (member) {
      if (member.status !== "invited") return reject("invalidInvite");
      member.status = "revoked";
      delete member.invite;
      Object.assign(entry, {
        actor: member.id,
        actorName: member.name,
        org: member.org,
        target: member.id,
        before: ["invited"],
        after: ["revoked"],
      });
    } else if (c) {
      delete c.invite;
      Object.assign(entry, {
        actor: "invitee",
        actorName: mask(email),
        org: c.id,
        target: c.id,
        before: ["invited"],
        after: ["declined"],
      });
    }
    return done();
  }
  if (cmd.type === "accept") {
    const email = cmd.email.trim().toLowerCase(),
      member = next.people.find((x) => x.invite?.token === cmd.token),
      c = next.customers.find((x) => x.invite?.token === cmd.token);
    const invite = member?.invite ?? c?.invite;
    if (
      !invite ||
      invite.email !== email ||
      inviteExpired(invite, at) ||
      s.blocked.includes(email) ||
      c?.disabled ||
      c?.voided
    )
      return reject("invalidInvite");
    const hasPersonalOrg = next.customers.some(
      (x) => !x.voided && x.members.some((m) => m.email === email),
    );
    const displayName =
      member?.name ??
      next.people.find((x) => x.email === email)?.name ??
      "User-" + eventId.slice(-6).toUpperCase();
    const ensurePersonalWorkspace = () => {
      if (hasPersonalOrg) return;
      const personalId =
        "C-" + String(next.customers.length + 1).padStart(3, "0");
      next.customers.push({
        id: personalId,
        origin: "self",
        name: "My Workspace",
        country: "SG",
        lang: "en",
        zone: "UTC",
        currency: "USD",
        industry: "",
        note: "",
        activated: true,
        disabled: false,
        voided: false,
        used: false,
        hadRights: false,
        live: 0,
        streams: [],
        created: at,
        members: [
          {
            name: displayName,
            email,
            owner: true,
            disabled: false,
            joined: at,
          },
        ],
        shops: [],
        settings: {
          channels: ["Shopee"],
          obs: false,
          strategy: "resumeProduct",
        },
        products: [],
      });
    };
    if (member) {
      if (!s.roles.some((r) => r.id === member.role && r.org === member.org))
        return reject("invalidInvite");
      if (
        member.status !== "invited" ||
        next.agencies.some(
          (a) =>
            a.id === member.org &&
            (!current(a.until, date) ||
              (!a.enabled && member.role !== "agencyManager")),
        )
      )
        return reject("invalidInvite");
      member.status = "active";
      if (["super", "admin", "agencyManager"].includes(member.role))
        member.all = true;
      delete member.invite;
      ensurePersonalWorkspace();
      Object.assign(entry, {
        actor: member.id,
        actorName: member.name,
        org: member.org,
        target: member.id,
        before: ["invited"],
        after: ["active"],
      });
    } else if (c) {
      if (c.members.some((x) => x.email === email))
        return reject("invalidInvite");
      const owner = c.members.find((m) => m.owner);
      if (owner) {
        owner.owner = false;
        entry.before = [owner.name];
      }
      c.members.push({
        email,
        name: displayName,
        disabled: false,
        owner: true,
        joined: at,
      });
      delete c.invite;
      c.activated = true;
      ensurePersonalWorkspace();
      Object.assign(entry, {
        actor: "member-" + eventId.slice(-6),
        actorName: displayName,
        org: c.id,
        target: c.id,
        after: [displayName],
      });
    }
    return done();
  }
  if ("source" in cmd) {
    const choice = workspaceChoices(s, cmd.email).find(
      (x) => x.source === cmd.source && x.customer.id === cmd.id,
    );
    if (
      !choice ||
      (cmd.source === "member" && actor !== "member") ||
      (cmd.source !== "member" &&
        (actor !== cmd.source || p?.email !== cmd.email))
    )
      return reject();
    const c = next.customers.find((x) => x.id === cmd.id)!;
    const org = cmd.source === "member" ? c.id : p!.org;
    if (cmd.source === "member")
      Object.assign(entry, {
        actor: "member-" + c.members.findIndex((m) => m.email === cmd.email),
        actorName: c.members.find((m) => m.email === cmd.email)!.name,
        org,
      });
    entry.web = true;
    if (cmd.type === "start" || cmd.type === "finish") {
      const start = cmd.type === "start",
        block = startBlock(s, c, cmd.source === "member" ? undefined : org);
      if (start && block) return reject(block);
      if (!start && !c.live) return reject();
      entry.before = [String(c.live)];
      if (start) {
        // A demo stream represents one minute. Charge the customer's earliest lot.
        const kind = "live_duration",
          before = balance(next, c.id, kind),
          part = take(lots(next, c.id, kind), 1)[0];
        if (!part) return reject("endedBlock");
        next.ledger.unshift({
          id: eventId,
          at,
          from: part.from,
          to: c.id,
          kind,
          action: "consume",
          amount: -1,
          before,
          after: before - 1,
          actor: entry.actor,
          until: part.until,
          reason: "",
        });
        c.streams.push(org);
        c.used = true;
      } else c.streams.pop();
      c.live = c.streams.length;
      entry.after = [String(c.live)];
    } else if (cmd.type === "cancelRequest") {
      const row = next.ledger.find(
        (x) =>
          !x.anchorBatch && !x.voiceRequest &&
          x.id === cmd.reservation &&
          x.action === "reserve" &&
          x.to === c.id,
      );
      if (!row || next.ledger.some((x) => x.reservation === cmd.reservation))
        return reject("stale");
      const batch = next.lots.find(
        (x) =>
          x.org === c.id &&
          x.at === row.batchAt &&
          x.from === row.from &&
          x.kind === row.kind &&
          x.until === row.until &&
          x.sourceExpiry === row.sourceExpiry,
      );
      if (!batch) return reject("stale");
      const before = balance(next, c.id, row.kind, undefined, date),
        refund = current(batch.until, date);
      if (refund) batch.left++;
      next.ledger.unshift({
        ...row,
        id: eventId,
        at,
        actor: entry.actor,
        action: refund ? "refund" : "expire",
        amount: refund ? 1 : 0,
        before,
        after: before + Number(refund),
        reservation: row.id,
      });
      entry.before = [row.kind, String(before)];
      entry.after = [row.kind, String(before + Number(refund))];
    } else if (service(s, c) === "ended") return reject("endedBlock");
    else if (cmd.type === "prepare") {
      if (
        !cmd.name?.trim() ||
        !validName(cmd.name, 100) ||
        (cmd.script?.length ?? 0) > 1500
      )
        return reject("invalidFields");
      c.products.unshift({ name: cmd.name.trim(), sku:"SKU-"+eventId, script: cmd.script ?? "" });
      entry.after = [cmd.name];
    } else {
      const kind =
          cmd.type === "requestVoice"
            ? "custom_voice_slots"
            : "cloned_anchor_slots",
        pool = lots(next, c.id, kind),
        before = balance(next, c.id, kind);
      if (!before) return reject("overdraft");
      const part = take(pool, 1)[0]!;
      c.used = true;
      next.ledger.unshift({
        id: eventId,
        at,
        from: part.from,
        to: c.id,
        kind,
        action: "reserve",
        batchAt: part.at,
        sourceExpiry: part.sourceExpiry,
        amount: -1,
        before,
        after: before - 1,
        actor: entry.actor,
        until: part.until,
        reason: "",
      });
      entry.before = [kind, String(before)];
      entry.after = [kind, String(before - 1)];
    }
    return done();
  }
  if (!p) return reject();
  if (cmd.type === "accountProfile") {
    if (!p) return reject();
    const before: string[] = [];
    const after: string[] = [];
    if (cmd.name !== undefined) {
      const trimmed = cmd.name.trim();
      if (
        !validName(trimmed, 60) ||
        /[\r\n\p{Cc}\p{Extended_Pictographic}]/u.test(trimmed)
      )
        return reject("invalidFields");
      before.push(p.name);
      for (const x of next.people)
        if (x.email === p.email) x.name = trimmed;
      for (const cust of next.customers)
        for (const m of cust.members)
          if (m.email === p.email) m.name = trimmed;
      after.push(trimmed);
    }
    if (cmd.passwordChanged) after.push("passwordUpdated");
    if (!after.length) return { ok: true, data: s };
    Object.assign(entry, {
      target: p.id,
      before,
      after,
    });
    return done();
  }
  const internal = p.org === platform,
    superUser = p.role === "super",
    scope = scopeIds(s, actor);
  const canGroup = internal && p.all && allowed("customer_groups.manage");
  const c = next.customers.find(
    (c) => c.id === entry.target && scope.includes(c.id),
  );
  if (cmd.type === "create" || cmd.type === "profile") {
    const create = cmd.type === "create",
      profile = profileOf(cmd.profile);
    profile.name = profile.name.trim();
    if (
      !allowed(create ? "customers.create" : "customers.edit") ||
      (!create && (!c || c.disabled))
    )
      return reject();
    if (!validName(profile.name) || profile.note.length > 500)
      return reject("invalidFields");
    if (create) {
      if (s.blocked.includes(cmd.email.trim().toLowerCase()))
        return reject("blockedAddress");
      const targetAgency = internal ? cmd.agency : p.org;
      if (
        !emailOK(cmd.email) ||
        (targetAgency &&
          !s.agencies.some((a) => a.id === targetAgency && agencyOn(a))) ||
        (cmd.assign &&
          (!allowed("staff.manage") || !allowed("customers.operate_workspace")))
      )
        return reject();
      const id = "C-" + String(next.customers.length + 1).padStart(3, "0");
      next.customers.unshift({
        ...profile,
        id,
        origin: "admin",
        activated: false,
        disabled: false,
        used: false,
        hadRights: false,
        voided: false,
        serviceExpiresAt: "",
        live: 0,
        streams: [],
        created: at,
        members: [],
        invite: invitation(cmd.email, at, eventId + "-invite"),
        shops: [],
        settings: {
          channels: [...customerChannels],
          obs: false,
          strategy: "resumeProduct",
        },
        products: [],
      });
      if (targetAgency)
        next.agencies.find((a) => a.id === targetAgency)!.ids.push(id);
      if (cmd.assign) next.people.find((x) => x.id === actor)!.ids.push(id);
      entry.target = id;
    } else if (c) {
      const currentAgency =
        s.agencies.find((a) => a.ids.includes(c.id))?.id ?? "";
      if (
        !equal(profileOf(c), profileOf(cmd.expected)) ||
        !equal(groupIds(s, c.id), cmd.expectedGroups) ||
        (cmd.expectedAgency !== undefined &&
          currentAgency !== cmd.expectedAgency)
      )
        return reject("stale");
      if (!internal && profile.note !== c.note) return reject();
      if (
        cmd.agency !== undefined &&
        cmd.agency !== currentAgency
      ) {
        if (
          !internal ||
          !allowed("agencies.manage") ||
          (cmd.agency &&
            !s.agencies.some((a) => a.id === cmd.agency && agencyOn(a)))
        )
          return reject();
        for (const a of next.agencies) {
          if (a.ids.includes(c.id) && a.id !== cmd.agency) {
            a.ids = a.ids.filter((x) => x !== c.id);
            for (const staff of next.people.filter((x) => x.org === a.id))
              staff.ids = staff.ids.filter((x) => x !== c.id);
          }
          if (cmd.agency && a.id === cmd.agency && !a.ids.includes(c.id))
            a.ids.push(c.id);
        }
      }
      entry.before = profileLog(profileOf(c), groupIds(s, c.id), internal);
      Object.assign(c, profile);
    }
    if (!equal(groupIds(s, entry.target), cmd.groups)) {
      if (
        !canGroup ||
        cmd.groups.some((id) => !s.groups.some((g) => g.id === id))
      )
        return reject();
      for (const g of next.groups)
        if (g.ids.includes(entry.target) !== cmd.groups.includes(g.id)) {
          g.ids = toggle(g.ids, entry.target, cmd.groups.includes(g.id));
          g.updated = at;
        }
    }
    entry.after = profileLog(profile, cmd.groups, internal);
  } else if (cmd.type === "serviceExpiry") {
    if (!c || c.disabled || !allowed("customers.edit") || !entry.reason)
      return reject();
    if (cmd.expected !== undefined && (c.serviceExpiresAt ?? "") !== cmd.expected)
      return reject("stale");
    if (!cmd.until || !validDate(cmd.until) || !current(cmd.until, date))
      return reject("invalidFields");
    entry.before = [c.serviceExpiresAt || "unopened"];
    c.serviceExpiresAt = cmd.until;
    c.hadRights = true;
    const durationLot = next.lots.find(
      (l) =>
        l.org === c.id &&
        l.kind === "live_duration" &&
        l.from === platform &&
        l.left > 0,
    );
    if (durationLot) durationLot.until = cmd.until;
    else
      next.lots.push({
        org: c.id,
        from: platform,
        kind: "live_duration",
        left: 600,
        until: cmd.until,
        at,
      });
    if (!balance(next, c.id, "live_concurrency", undefined, date))
      next.lots.push({
        org: c.id,
        from: platform,
        kind: "live_concurrency",
        left: 1,
        until: "",
        at,
      });
    entry.after = [cmd.until];
  } else if (cmd.type === "systemConfig") {
    if (!internal || !allowed("system_config.manage") || !entry.reason)
      return reject();
    const cfg = cmd.config;
    if (
      !Array.isArray(cfg.enterpriseDomains) ||
      !Array.isArray(cfg.channels) ||
      cfg.channels.some(
        (ch) =>
          !ch.name.trim() ||
          ch.maxReplyChars < 10 ||
          ch.maxReplyChars > 2000 ||
          ch.maxSellingPointsChars < 50 ||
          ch.maxSellingPointsChars > 5000,
      )
    )
      return reject("invalidFields");
    entry.target = platform;
    entry.before = [JSON.stringify(s.systemConfig)];
    next.systemConfig = structuredClone({
      ...cfg,
      enterpriseDomains: [
        ...new Set(
          cfg.enterpriseDomains
            .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
            .filter(Boolean),
        ),
      ],
    });
    entry.after = [JSON.stringify(next.systemConfig)];
  } else if (
    cmd.type === "disable" ||
    cmd.type === "restore" ||
    cmd.type === "void"
  ) {
    if (
      !c ||
      !allowed("customers.toggle_status") ||
      !entry.reason ||
      c.disabled !== (cmd.type === "restore")
    )
      return reject();
    if (cmd.expected && !equal(c, cmd.expected)) return reject("stale");
    entry.before = [service(s, c), String(c.live)];
    if (cmd.type === "void") {
      if (!voidable(c)) return reject();
      for (const l of next.lots.filter(
        (l) => l.org === c.id && l.left > 0 && current(l.until, date),
      )) {
        const before = balance(next, c.id, l.kind, l.from);
        if (l.from !== platform)
          next.lots.push({
            ...l,
            org: l.from,
            from: platform,
            until: l.sourceExpiry ?? l.until,
            at,
          });
        next.ledger.unshift({
          id: eventId + "-" + next.ledger.length,
          at,
          actor,
          from: l.from,
          to: c.id,
          action: "reclaim",
          kind: l.kind,
          amount: -l.left,
          before,
          after: Math.max(0, before - l.left),
          until: l.until,
          reason: redact(entry.reason),
        });
        l.left = 0;
      }
      c.voided = true;
      delete c.invite;
      for (const x of [...next.people, ...next.groups, ...next.agencies])
        x.ids = x.ids.filter((k) => k !== c.id);
    } else {
      c.disabled = cmd.type === "disable";
      if (c.disabled && cmd.end) {
        c.live = 0;
        c.streams = [];
      }
    }
    entry.after = [c.voided ? "void" : service(next, c), String(c.live)];
  } else if (cmd.type === "revokeOwnerInvite") {
    if (!superUser || !c || c.disabled) return reject();
    if (!equal(c, cmd.expected)) return reject("stale");
    if (!c.invite || inviteExpired(c.invite, at)) return reject("invalidInvite");
    entry.before = ["invited", mask(c.invite.email)];
    entry.after = ["revoked"];
    if (!c.activated) c.revokedOwnerEmail = c.invite.email;
    delete c.invite;
  } else if (
    cmd.type === "resendOwner" ||
    cmd.type === "replaceOwner" ||
    cmd.type === "handover"
  ) {
    if (
      !superUser ||
      !c ||
      c.disabled ||
      !emailOK(cmd.email) ||
      s.blocked.includes(cmd.email.toLowerCase())
    )
      return reject();
    const email = cmd.email.trim().toLowerCase();
    if (cmd.expected && !equal(c, cmd.expected)) return reject("stale");
    if (cmd.type === "handover") {
      if (!c.activated || !entry.reason || !cmd.ticket?.trim())
        return reject("invalidFields");
      entry.reason = cmd.ticket + " · " + entry.reason;
      const old = c.members.find((m) => m.owner),
        member = c.members.find((m) => m.email === email);
      if (!old || old === member) return reject("wrongOwner");
      entry.before = [old.name];
      if (cmd.existing) {
        if (
          !member ||
          member.disabled ||
          member.owner ||
          s.blocked.includes(email)
        )
          return reject();
        old.owner = false;
        member.owner = true;
        delete c.invite;
        entry.after = [member.name];
      } else if (member) return reject("duplicateEmail");
    } else {
      if (c.activated) return reject();
      const activeInvite = c.invite && !inviteExpired(c.invite, at);
      if (activeInvite && email === c.invite?.email) return reject("inviteActive");
      if (cmd.type === "resendOwner" && email !== (c.invite?.email ?? c.revokedOwnerEmail)) return reject();
    }
    if (!cmd.existing) {
      delete c.revokedOwnerEmail;
      c.invite = invitation(email, at, eventId + "-invite");
      entry.after = ["invited", mask(email)];
    }
  } else if (cmd.type === "group" || cmd.type === "deleteGroup") {
    if (!canGroup) return reject();
    const g = cmd.group,
      old = next.groups.find((x) => x.id === g.id);
    if (!equal(old, cmd.expected)) return reject("stale");
    entry.target = g.id;
    entry.before = old ? [old.name, old.description, ...old.ids] : [];
    if (cmd.type === "deleteGroup") {
      if (!old) return reject();
      next.groups = next.groups.filter((x) => x.id !== g.id);
      next.people.forEach((x) => {
        x.groups = x.groups.filter((id) => id !== g.id);
      });
    } else {
      if (
        !validName(g.name) ||
        g.description.length > 200 ||
        g.ids.some(
          (k) =>
            !scope.includes(k) ||
            (!old?.ids.includes(k) &&
              s.customers.find((c) => c.id === k)?.disabled),
        )
      )
        return reject("invalidFields");
      if (s.groups.some((x) => x.id !== g.id && x.name === g.name.trim()))
        return reject("duplicateGroup");
      const value = {
        ...g,
        ownerOrgId: p.org,
        name: g.name.trim(),
        updated: at,
      };
      if (old) Object.assign(old, value);
      else next.groups.push(value);
      entry.after = [value.name, g.description, ...g.ids];
    }
  } else if (cmd.type === "batch") {
    if (
      !allowed("staff.manage") ||
      !cmd.rows.length ||
      new Set(cmd.rows.map((x) => JSON.stringify([x.staff, x.group, x.target])))
        .size !== cmd.rows.length
    )
      return reject();
    if (!equal(cmd.rows, previewBatch(s, actor, cmd.rows, cmd.add)))
      return reject("stale");
    for (const row of cmd.rows) {
      const x = next.people.find((x) => x.id === row.staff),
        key = row.group ? "groups" : "ids",
        changed = row.state === "changed",
        failed = !changed && row.state !== "unchanged";
      if (x && changed) x[key] = toggle(x[key], row.target, cmd.add);
      next.log.unshift({
        ...entry,
        id: row === cmd.rows[0] ? eventId : eventId + "-" + next.log.length,
        action: cmd.add ? "assign" : "unassign",
        target: row.target,
        before: [row.staff],
        after: [row.staff, row.state],
        result: failed ? "failure" : "success",
      });
    }
    return { ok: true, data: next };
  } else if (
    cmd.type === "member" ||
    cmd.type === "stop" ||
    cmd.type === "restart" ||
    cmd.type === "globalDisable" ||
    cmd.type === "resend" ||
    cmd.type === "revoke"
  ) {
    const old = next.people.find(
        (x) => x.id === (cmd.type === "member" ? cmd.person.id : cmd.id),
      ),
      org = old?.org ?? p.org;
    const values = (x: Person) => [
      x.role,
      x.status,
      ...(x.all ? ["allScope"] : []),
      ...x.groups,
      ...assignedIds(s, x),
    ];
    if (
      !staffOrgAccess(s, actor, org, true) ||
      (old && ["admin", "super"].includes(old.role) && !superUser)
    )
      return reject();
    if (old && cmd.expected && !equal(cmd.expected, old))
      return reject("stale");
    if (
      old &&
      (cmd.type === "stop" || cmd.type === "globalDisable") &&
      lastAdmin(s, old)
    )
      return reject("lastAdmin");
    if (
      old &&
      !(
        internal &&
        old.org !== p.org &&
        old.role === "agencyManager" &&
        (cmd.type === "revoke" || cmd.type === "resend")
      ) &&
      !canManagePerson(s, actor, old)
    )
      return reject();
    if (old) {
      entry.before = values(old);
      entry.target = old.id;
    }
    if (cmd.type === "member") {
      const x = { ...cmd.person, email: cmd.person.email.trim().toLowerCase() };
      if (!equal(old, cmd.expected)) return reject("stale");
      if (
        x.org !== p.org ||
        !emailOK(x.email) ||
        !roleChoices(s, actor, org).some((r) => r.id === x.role) ||
        (x.all && !p.all) ||
        x.groups.some(
          (k) => !internal || !p.all || !s.groups.some((g) => g.id === k),
        ) ||
        x.ids.some(
          (k) =>
            !scope.includes(k) ||
            (!old?.ids.includes(k) &&
              s.customers.find((c) => c.id === k)?.disabled),
        )
      )
        return reject();
      if (
        x.groups.some(
          (id) =>
            !old?.groups.includes(id) &&
            s.groups
              .find((g) => g.id === id)
              ?.ids.some(
                (cid) => s.customers.find((c) => c.id === cid)?.disabled,
              ),
        )
      )
        return reject("disabledGroup");
      if (old) {
        if (
          old.status !== "active" ||
          x.email !== old.email ||
          x.name !== old.name ||
          x.status !== old.status
        )
          return reject();
        if (old.role !== x.role && lastAdmin(s, old))
          return reject("lastAdmin");
        if (x.role === "super" || (x.role === "admin" && old.role !== "admin"))
          x.all = true;
        else if (
          ["admin", "super"].includes(old.role) &&
          !["admin", "super"].includes(x.role)
        )
          x.all = false;
        Object.assign(old, x);
      } else {
        if (
          s.people.some((m) => m.org === org && m.email === x.email) ||
          s.blocked.includes(x.email)
        )
          return reject("duplicateEmail");
        if (x.status !== "invited" || x.ids.length || x.groups.length || x.all)
          return reject();
        x.invite = invitation(x.email, at, eventId + "-invite");
        next.people.push(x);
      }
      entry.target = x.id;
      entry.after = values(x);
    } else {
      if (!old) return reject();
      if (cmd.type === "resend" || cmd.type === "revoke") {
        const activePending =
          old.status === "invited" &&
          !!old.invite &&
          !inviteExpired(old.invite, at);
        if (
          old.status !== "invited" &&
          !(cmd.type === "resend" && old.status === "revoked")
        )
          return reject();
        if (cmd.type === "resend" && activePending) return reject("inviteActive");
        if (
          cmd.type === "resend" &&
          (!s.roles.some((r) => r.id === old.role && r.org === org) ||
            s.blocked.includes(old.email))
        )
          return reject("invalidMember");
        if (cmd.type === "revoke") {
          old.status = "revoked";
          delete old.invite;
        } else {
          old.status = "invited";
          old.invite = invitation(old.email, at, eventId + "-invite");
        }
      } else if (cmd.type === "restart") {
        if (old.status !== "disabled" || s.blocked.includes(old.email))
          return reject();
        Object.assign(old, {
          status: "active",
          role: org === platform ? "operator" : "agencyStaff",
          ids: [],
          groups: [],
          all: false,
        });
      } else {
        const global = cmd.type === "globalDisable";
        if ((global && !superUser) || old.status !== "active") return reject();
        const affected = next.people.filter((x) =>
          global ? x.email === old.email : x.id === old.id,
        );
        if (affected.some((x) => lastAdmin(s, x))) return reject("lastAdmin");
        if (global) {
          next.blocked.push(old.email);
          entry.before.push(
            ...affected.map((x) => x.org),
            ...s.customers
              .filter((c) => c.members.some((m) => m.email === old.email))
              .map((c) => c.id),
          );
        }
        for (const x of affected)
          Object.assign(x, {
            status: "disabled",
            ids: [],
            groups: [],
            all: false,
            invite: undefined,
          });
      }
      entry.after = values(old);
    }
  } else if (cmd.type === "role" || cmd.type === "deleteRole") {
    const r = cmd.role,
      old = next.roles.find((x) => x.id === r.id && x.org === r.org);
    if (
      !internal ||
      !allowed("roles.manage") ||
      r.org !== p.org ||
      ["super", "agencyManager", "agencyStaff"].includes(r.id) ||
      (r.id === "admin" && !superUser) ||
      !validName(r.label, 40)
    )
      return reject();
    if (!equal(old, cmd.expected)) return reject("stale");
    if (cmd.expectedMembers && !equal(cmd.expectedMembers, roleMembers(s, r)))
      return reject("roleChanged");
    if (old?.permissions.some((k) => !allowed(k) && internal)) return reject();
    entry.target = r.id;
    entry.before = old ? [old.label, ...old.permissions] : [];
    if (cmd.type === "deleteRole") {
      if (
        !old?.custom ||
        s.people.some(
          (x) => x.org === p.org && x.role === r.id && x.status !== "revoked",
        )
      )
        return reject("roleInUse");
      next.roles = next.roles.filter((x) => x !== old);
    } else {
      if (
        !validPermissions(
          r.permissions,
          (internal ? permissionList : agencyPermissions).filter(
            (k) =>
              (allowed(k) || (!internal && !!old?.permissions.includes(k))) &&
              !reserved.includes(k),
          ),
        ) ||
        (!old && !r.custom) ||
        (old && old.custom !== r.custom)
      )
        return reject();
      if (
        s.roles.some(
          (x) =>
            x.org === r.org &&
            x.id !== r.id &&
            x.label.toLowerCase() === r.label.trim().toLowerCase(),
        )
      )
        return reject("duplicateRole");
      if (old) Object.assign(old, r);
      else next.roles.push(r);
      entry.after = [r.label, ...r.permissions];
    }
  } else if (cmd.type === "agency") {
    const tier: AgencyTier = cmd.agency.tier === "channel" ? "channel" : "basic";
    const consoleAccess = cmd.agency.consoleAccess !== false;
    const a: Agency = {
      ...cmd.agency,
      tier,
      consoleAccess,
      permissions: consoleAccess ? [...agencyTiers[tier]] : [],
    };
    const old = next.agencies.find((x) => x.id === a.id);
    if (
      !internal ||
      !allowed("agencies.manage") ||
      a.ids.some(
        (k) =>
          !scope.includes(k) ||
          (!old?.ids.includes(k) &&
            s.customers.find((c) => c.id === k)?.disabled),
      )
    )
      return reject();
    if (
      a.ids.some((k) =>
        s.agencies.some((other) => other.id !== a.id && other.ids.includes(k)),
      )
    )
      return reject("boundCustomer");
    if (!equal(old, cmd.expected)) return reject("stale");
    if (!validName(a.name) || !validDate(a.until) || !a.modes.length)
      return reject("invalidFields");
    if (s.agencies.some((x) => x.id !== a.id && x.name === a.name.trim()))
      return reject("duplicateAgency");
    if (
      a.enabled &&
      !s.people.some(
        (x) =>
          x.org === a.id && x.role === "agencyManager" && x.status === "active",
      )
    )
      return reject("needManager");
    const values = (x: Agency) => [
      x.name,
      x.enabled ? "enabled" : "disabled",
      x.consoleAccess !== false ? "consoleOn" : "consoleOff",
      x.tier === "channel" ? "tierChannel" : "tierBasic",
      x.until,
      ...x.modes,
      ...x.ids,
      x.memo,
    ];
    entry.target = a.id;
    entry.before = old ? values(old) : [];
    entry.after = values(a);
    if (old) {
      Object.assign(old, a);
      for (const x of next.people.filter((x) => x.org === a.id))
        x.ids = x.ids.filter((id) => a.ids.includes(id));
    } else {
      const manager = cmd.manager;
      if (
        !manager ||
        !validName(manager.name) ||
        !emailOK(manager.email) ||
        s.blocked.includes(manager.email.trim().toLowerCase())
      )
        return reject("invalidMember");
      next.agencies.push(a);
      next.roles.push(...agencyRoles(a.id));
      next.people.push({
        id: "manager-" + a.id,
        org: a.id,
        role: "agencyManager",
        name: manager.name,
        email: manager.email.trim().toLowerCase(),
        status: "invited",
        ids: [],
        groups: [],
        all: true,
        invite: invitation(manager.email, at, eventId + "-invite"),
      });
    }
  } else if (cmd.type === "quota") {
    if (
      !allowed(internal ? "resources.grant" : "resources.allocate") ||
      !(
        (scope.includes(cmd.to) &&
          !s.customers.find((x) => x.id === cmd.to)?.disabled) ||
        (internal &&
          p.all &&
          s.agencies.some((a) => a.id === cmd.to && agencyOn(a)))
      )
    )
      return reject();
    const error = move(next, p.org, actor, cmd, at, eventId);
    if (error) return reject(error);
    const row = next.ledger[0]!;
    entry.action = cmd.action;
    entry.target = cmd.to;
    entry.before = [cmd.kind, String(row.before)];
    entry.after = [cmd.kind, String(row.after), cmd.until];
  } else return reject();
  return done();
}
