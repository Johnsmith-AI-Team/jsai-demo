export type Person = { name: string; email: string };
export type Member = Person & { joined: string; active: boolean };
export type Invitation = { email: string; expires: number; by: string };
export type Action =
  | "open"
  | "invite"
  | "revoke"
  | "join"
  | "disable"
  | "restore"
  | "rename"
  | "offer"
  | "cancelOffer"
  | "acceptOffer";
export type Entry = {
  at: number;
  action: Action;
  delegatedAction?:string;
  actor: Person;
  wasOwner: boolean;
  target: string;
  before?: string;
  after?: string;
};
export type Organization = {
  id: string;
  name: string;
  owner: string;
  members: Member[];
  invites: Invitation[];
  successor: string | null;
  history: Entry[];
};
export const clockStart = Date.parse("2026-11-22T02:00:00Z");
export const people: Record<string, Person> = {
  "customer-owner": { name: "林岚", email: "linlan@demo.local" },
  "customer-member": { name: "周雨", email: "zhouyu@demo.local" },
  "customer-invitee": { name: "许舟", email: "xuzhou@demo.local" },
};
const manager = people["customer-owner"]!,
  colleague = people["customer-member"]!,
  guest = people["customer-invitee"]!;
const member = (p: Person, day: string, active = true): Member => ({
  ...p,
  joined: `${day}T02:00:00Z`,
  active,
});

export function initialOrganizations(scenario = ""): Organization[] {
  const opening: Entry = {
    at: Date.parse("2026-11-04T02:20:00Z"),
    action: "open",
    actor: manager,
    wasOwner: true,
    target: "星河美妆",
  };
  const first: Organization = {
    id: "C-001",
    name: "星河美妆",
    owner: manager.email,
    successor: null,
    members: [
      member(manager, "2026-11-04"),
      member(colleague, "2026-11-06"),
      member({ name: "陈宁", email: "chenning@demo.local" }, "2026-11-08"),
      member(
        { name: "张扬", email: "zhangyang@demo.local" },
        "2026-11-09",
        false,
      ),
    ],
    invites: [
      {
        email: guest.email,
        by: manager.email,
        expires: Date.parse(
          scenario === "WEB-ORG-EXPIRED-01"
            ? "2026-11-21T10:00:00Z"
            : "2026-11-26T10:00:00Z",
        ),
      },
    ],
    history: [
      {
        ...opening,
        at: Date.parse("2026-11-20T01:30:00Z"),
        action: "disable",
        target: "张扬",
      },
      {
        ...opening,
        at: Date.parse("2026-11-19T10:00:00Z"),
        action: "invite",
        target: guest.email,
      },
      opening,
    ],
  };
  const secondOwner = { name: "陈默", email: "chenmo@demo.local" };
  return [
    first,
    {
      id: "C-002",
      name: "山海食品",
      owner: secondOwner.email,
      successor: null,
      members: [
        member(secondOwner, "2026-11-08"),
        member(manager, "2026-11-12"),
        member(guest, "2026-11-15"),
      ],
      invites: [],
      history: [],
    },
  ];
}

export const activeMember = (o: Organization, email: string) =>
  o.members.find((m) => m.email === email && m.active);
export const isOwner = (o: Organization, email: string) =>
  o.owner === email && !!activeMember(o, email);
export const openInvites = (o: Organization, now: number) =>
  o.invites.filter((i) => i.expires > now && i.by === o.owner);

export type Command =
  | { kind: "invite"; email: string; days: number }
  | { kind: "disable" | "restore" | "revoke" | "offer"; email: string }
  | { kind: "rename"; name: string }
  | { kind: "cancelOffer" | "acceptOffer" | "join" };
type Outcome =
  | { ok: true; organization: Organization }
  | {
      ok: false;
      error:
        | "unavailable"
        | "duplicate"
        | "invalidEmail"
        | "invalidName"
        | "expired";
    };
export function applyOrganization(
  current: Organization,
  actor: Person,
  cmd: Command,
  now: number,
): Outcome {
  const owner = isOwner(current, actor.email);
  if (!owner && cmd.kind !== "join" && cmd.kind !== "acceptOffer")
    return { ok: false, error: "unavailable" };
  const o: Organization = { ...current };
  const email = "email" in cmd ? cmd.email.trim().toLowerCase() : actor.email;
  const found = current.members.find((m) => m.email === email);
  let target = found?.name ?? email,
    before: string | undefined,
    after: string | undefined;
  switch (cmd.kind) {
    case "invite":
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        ![1, 3, 7].includes(cmd.days)
      )
        return { ok: false, error: "invalidEmail" };
      if (found || openInvites(current, now).some((i) => i.email === email))
        return { ok: false, error: "duplicate" };
      o.invites = [
        ...current.invites.filter((i) => i.email !== email),
        { email, by: actor.email, expires: now + cmd.days * 86400000 },
      ];
      break;
    case "revoke":
      if (!openInvites(current, now).some((i) => i.email === email))
        return { ok: false, error: "expired" };
      o.invites = current.invites.filter((i) => i.email !== email);
      break;
    case "join":
      if (
        !openInvites(current, now).some((i) => i.email === actor.email) ||
        found
      )
        return { ok: false, error: "expired" };
      o.members = [
        ...o.members,
        { ...actor, joined: new Date(now).toISOString(), active: true },
      ];
      o.invites = o.invites.filter((i) => i.email !== actor.email);
      break;
    case "disable":
    case "restore": {
      const active = cmd.kind === "restore";
      if (!found || email === o.owner || found.active === active)
        return { ok: false, error: "unavailable" };
      o.members = o.members.map((m) => (m === found ? { ...m, active } : m));
      if (!active && o.successor === email) o.successor = null;
      break;
    }
    case "rename":
      if (!cmd.name.trim()) return { ok: false, error: "invalidName" };
      if (cmd.name.trim() === o.name)
        return { ok: true, organization: current };
      before = o.name;
      o.name = cmd.name.trim();
      after = o.name;
      target = o.id;
      break;
    case "offer":
      if (o.successor || !found?.active || email === o.owner)
        return { ok: false, error: "unavailable" };
      o.successor = email;
      break;
    case "cancelOffer":
      if (!o.successor) return { ok: false, error: "unavailable" };
      target = activeMember(o, o.successor)?.name ?? o.successor;
      o.successor = null;
      break;
    case "acceptOffer":
      if (o.successor !== actor.email || !activeMember(o, actor.email))
        return { ok: false, error: "unavailable" };
      before = activeMember(o, o.owner)?.name;
      after = actor.name;
      o.owner = actor.email;
      o.successor = null;
      o.invites = [];
      break;
  }
  o.history = [
    {
      at: now,
      action: cmd.kind,
      actor,
      wasOwner: owner,
      target,
      before,
      after,
    },
    ...current.history,
  ];
  return { ok: true, organization: o };
}
