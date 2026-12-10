"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useLocaleState } from "./locale-state";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Input } from "@ai-live/ui";
import { Plus, Users } from "lucide-react";
import {
  assignedIds,
  canManagePerson,
  can,
  emailOK,
  isEnterpriseEmail,
  lastAdmin,
  inviteExpired,
  platform,
  previewBatch,
  roleChoices,
  scopeIds,
  type Person,
  type Pair,
} from "../../shared/scenario/admin-access-model";
import {
  CustomerPicker,
  DataTable,
  Dialog,
  ManagementPage,
  Mark,
  SearchField,
  StateBadge,
  useManagement,
} from "./management-ui";
import {
  Checks,
  CopyInvite,
  Filter,
  FilterSummary,
  options,
  Panel,
} from "./controls";
import { AuditPage } from "./audit-page";
export function StaffAuditPage({ type }: { type: "staff" | "audit" }) {
  return type === "audit" ? <AuditPage /> : <Staff />;
}
type StaffAction =
  | "invite"
  | "editStaff"
  | "resend"
  | "revoke"
  | "restart"
  | "stop"
  | "globalDisable";
function Staff() {
  const { data, m, person, id, name, roleName, time } = useManagement(),
    org = useSearchParams().get("org") ?? person!.org;
  const [search, find] = useLocaleState("staff-audit-page-search", ""),
    [status, setStatus] = useLocaleState("staff-audit-page-status", ""),
    [role, setRole] = useLocaleState("staff-audit-page-role", ""),
    [edit, set] = useState<{ action: StaffAction; who?: Person }>(),
    [batch, select] = useState<boolean>();
  const internal = org === platform,
    manage = org === person?.org && can(data, id, "staff.manage"),
    superUser = person?.role === "super";
  const stateOf = (p: Person) =>
    p.invite && inviteExpired(p.invite) ? "expired" : p.status;
  const list = data.people.filter(
    (x) =>
      x.org === org &&
      (!status || stateOf(x) === status) &&
      (!role || x.role === role) &&
      (x.name + x.email).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const roles = data.roles.filter((r) => r.org === org);
  return (
    <ManagementPage
      page={internal ? "staff" : "team"}
      title={internal ? m("staff") : name(org) + " · " + m("team")}
      action={
        manage && (
          <Button onClick={() => set({ action: "invite" })}>
            <Plus size={16} />
            {m("invite")}
          </Button>
        )
      }
    >
      <Panel>
        <div className="mg-tools mc-tools">
          <SearchField
            value={search}
            onChange={find}
            label={m("personSearch")}
          />
          <Filter label={m("allStates")} value={status} set={setStatus}>
            {options(
              ["active", "invited", "expired", "disabled", "revoked"],
              (k) => m(k === "expired" ? "expiredStaff" : k),
            )}
          </Filter>
          <Filter searchable label={m("position")} value={role} set={setRole}>
            {roles.map((r) => (
              <option value={r.id} key={r.id}>
                {roleName(r)}
              </option>
            ))}
          </Filter>
          {(search || status || role) && (
            <FilterSummary
              count={list.length}
              clear={() => {
                find("");
                setStatus("");
                setRole("");
              }}
            />
          )}
          {manage &&
            [true, false].map((add) => (
              <Button
                variant="outline"
                size="sm"
                key={String(add)}
                onClick={() => select(add)}
              >
                <Users size={14} />
                {m(add ? "assign" : "unassign")}
              </Button>
            ))}
        </div>
        <DataTable
          label={m("people")}
          cols={[
            "person",
            "position",
            "scope",
            "state",
            "lastAction",
            "operation",
          ].map((k) => m(k))}
          rows={list.map((x, i) => {
            const last = data.log.find((l) => l.actor === x.id),
              locked = lastAdmin(data, x),
              change = manage && canManagePerson(data, id, x);
            const button = (action: StaffAction) => (
              <button
                type="button"
                className={action === "globalDisable" ? "mc-danger" : "mg-link"}
                disabled={locked && action !== "editStaff"}
                title={locked ? m("lastAdmin") : undefined}
                onClick={() => set({ who: x, action })}
              >
                {m(action)}
              </button>
            );
            return {
              id: x.id,
              cells: [
                <div key="identity" className="mg-identity">
                  <Mark index={i}>{x.name[0]}</Mark>
                  <div>
                    <b>{x.name}</b>
                    <small>{x.email}</small>
                  </div>
                </div>,
                roleName(roles.find((r) => r.id === x.role)),
                <div key="scope">
                  {x.all
                    ? m(internal ? "allScope" : "companyScope")
                    : x.groups.length + x.ids.length
                      ? m("scopeText", { g: x.groups.length, n: x.ids.length })
                      : m("unassigned")}
                  {x.all && !!assignedIds(data, x).length && (
                    <small className="mg-sub">
                      {m("scopeText", { g: x.groups.length, n: x.ids.length })}
                    </small>
                  )}
                </div>,
                <StateBadge key="status" status={stateOf(x)} />,
                last ? time(last.at) : "—",
                <div key="actions" className="mg-actions">
                  {change ? (
                    x.status === "active" ? (
                      <>
                        {button("editStaff")}
                        {button("stop")}
                        {superUser && button("globalDisable")}
                      </>
                    ) : x.status === "disabled" ? (
                      data.blocked.includes(x.email) ? (
                        m("globalDisable")
                      ) : (
                        button("restart")
                      )
                    ) : (
                      <>
                        {x.invite && !inviteExpired(x.invite) && (
                          <CopyInvite key={x.invite.token} invite={x.invite} />
                        )}
                        {(x.status === "revoked" ||
                          (x.invite && inviteExpired(x.invite))) && (
                          <button
                            type="button"
                            className="mg-link"
                            onClick={() => set({ who: x, action: "resend" })}
                          >
                            {m("reinvite")}
                          </button>
                        )}
                        {x.invite && button("revoke")}
                      </>
                    )
                  ) : (
                    "—"
                  )}
                </div>,
              ],
            };
          })}
        />
      </Panel>
      {manage && edit && <StaffDialog {...edit} close={() => set(undefined)} />}
      {manage && batch !== undefined && (
        <Batch add={batch} close={() => select(undefined)} />
      )}
    </ManagementPage>
  );
}
function StaffDialog({
  action,
  who: x,
  close,
}: {
  action: StaffAction;
  who?: Person;
  close: () => void;
}) {
  const { m, person, data, roleName, name, run, id } = useManagement(),
    org = person!.org,
    internal = org === platform;
  const [draft, set] = useState<Person>(
      x ?? {
        name: "",
        id: "",
        role: internal ? "operator" : "agencyStaff",
        email: "",
        status: "invited",
        org,
        all: false,
        groups: [],
        ids: [],
      },
    ),
    [error, fail] = useState(""),
    [confirmedExternal, setConfirmedExternal] = useState(false);
  const roles = roleChoices(data, id, org),
    scope = scopeIds(data, id);
  const patch = (v: Partial<Person>) => set({ ...draft, ...v });
  const orgGroups = data.groups.filter((g) => (g.ownerOrgId ?? platform) === org);
  const groupCovered = [
    ...new Set(
      orgGroups
        .filter((g) => draft.groups.includes(g.id))
        .flatMap((g) => g.ids),
    ),
  ];
  const affected = data.people
    .filter((p) => p.email === draft.email)
    .map((p) => name(p.org))
    .concat(
      data.customers
        .filter((c) => c.members.some((m) => m.email === draft.email))
        .map((c) => c.name),
    );
  const edit = action === "editStaff",
    invite = action === "invite";
  const needsEnterpriseWarn =
    invite &&
    internal &&
    emailOK(draft.email.trim()) &&
    !isEnterpriseEmail(data, draft.email);
  const enterpriseBlocked =
    needsEnterpriseWarn &&
    (data.systemConfig?.enforceEnterpriseDomain || !confirmedExternal);
  const stale =
    !!x &&
    JSON.stringify(data.people.find((p) => p.id === x.id)) !==
      JSON.stringify(x);
  const blockedGroup = (g: { ids: string[] }) =>
    g.ids.some((cid) => data.customers.some((c) => c.id === cid && c.disabled));
  const blocked = orgGroups.some(
    (g) => blockedGroup(g) && !x?.groups.includes(g.id),
  );
  return (
    <Dialog
      title={m(action) + (x ? " · " + x.name : "")}
      close={close}
      wide={edit}
      danger={["stop", "globalDisable", "revoke"].includes(action)}
      dirty={(!!x && edit && draft !== x) || (invite && !!draft.email)}
      disabled={stale || enterpriseBlocked}
      error={stale ? m("stale") : error}
      submit={m(edit ? "save" : invite ? "invite" : "confirm")}
      save={async () => {
        const key = invite ? crypto.randomUUID() : draft.id;
        const err = await run(
          edit || invite
            ? {
                type: "member",
                expected: x,
                person: {
                  ...draft,
                  ids: draft.ids.filter((cid) => !groupCovered.includes(cid)),
                  id: key,
                  name: invite ? "User-" + key.slice(0, 6) : draft.name,
                },
              }
            : { type: action, id: draft.id, expected: x },
        );
        if (err) fail(err);
        else close();
      }}
    >
      {invite || edit ? (
        <>
          {invite && (
            <>
              <p>{m("staffOnly")}</p>
              <label>
                {m("email")}
                <Input
                  data-initial-focus
                  type="email"
                  required
                  value={draft.email}
                  onChange={(e) => {
                    patch({ email: e.target.value });
                    setConfirmedExternal(false);
                  }}
                />
              </label>
              {needsEnterpriseWarn && (
                <div className="mc-warn-box" role="alert">
                  <p>
                    {m("nonEnterpriseWarn", {
                      domains: (
                        data.systemConfig?.enterpriseDomains ?? ["johnsmith.ai"]
                      ).join(", "),
                    })}
                  </p>
                  {!data.systemConfig?.enforceEnterpriseDomain && (
                    <label className="mg-switch">
                      <input
                        type="checkbox"
                        checked={confirmedExternal}
                        onChange={(e) => setConfirmedExternal(e.target.checked)}
                      />
                      {m("confirmNonEnterprise")}
                    </label>
                  )}
                </div>
              )}
            </>
          )}
          <label>
            {m("position")}
            <DemoSelect
              searchable
              required
              disabled={!!x && lastAdmin(data, x)}
              value={draft.role}
              onChange={(e) => patch({ role: e.target.value })}
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {roleName(r)}
                </option>
              ))}
            </DemoSelect>
          </label>
          {edit && (
            <>
              {person?.all && (
                <label className="mg-switch">
                  <input
                    type="checkbox"
                    checked={draft.all}
                    disabled={draft.role === "super"}
                    onChange={(e) => patch({ all: e.target.checked })}
                  />
                  {m(internal ? "allScope" : "companyScope")}
                </label>
              )}
              {internal && person?.all && (
                <fieldset>
                  <legend>{m("group")}</legend>
                  <Checks
                    items={orgGroups.map((g) => ({
                      ...g,
                      disabled: blockedGroup(g) && !x?.groups.includes(g.id),
                    }))}
                    ids={draft.groups}
                    change={(groups) => {
                      const covered = new Set(
                        orgGroups
                          .filter((g) => groups.includes(g.id))
                          .flatMap((g) => g.ids),
                      );
                      patch({
                        groups,
                        ids: draft.ids.filter((cid) => !covered.has(cid)),
                      });
                    }}
                  />
                  {blocked && <small>{m("disabledGroup")}</small>}
                </fieldset>
              )}
              <fieldset>
                <legend>{m("scope")}</legend>
                {groupCovered.length > 0 && (
                  <small className="mg-muted">
                    {m("excludedByGroups", { n: groupCovered.length })}
                  </small>
                )}
                <CustomerPicker
                  pool={scope}
                  exclude={groupCovered}
                  ids={draft.ids.filter((cid) => !groupCovered.includes(cid))}
                  onChange={(ids) => patch({ ids })}
                />
              </fieldset>
            </>
          )}
        </>
      ) : action === "stop" ? (
        <>
          <p>{m("stopInfo")}</p>
          <b>
            {[...draft.groups, ...assignedIds(data, draft)]
              .map(name)
              .join("、") || m("unassigned")}
          </b>
        </>
      ) : action === "restart" ? (
        m("restartNote", { role: m(internal ? "operator" : "agencyStaff") })
      ) : action === "globalDisable" ? (
        <>
          <p>{m("globalNote")}</p>
          <b>{affected.join("、")}</b>
        </>
      ) : action === "resend" ? (
        m("resendNote")
      ) : (
        draft.email
      )}
    </Dialog>
  );
}
function Batch({ add, close }: { add: boolean; close: () => void }) {
  const { data, m, id, person, name, run } = useManagement(),
    [staff, setStaff] = useState<string[]>([]),
    [customers, setCustomers] = useState<string[]>([]),
    [groups, setGroups] = useState<string[]>([]),
    [error, fail] = useState("");
  const [rows, setRows] = useState<ReturnType<typeof previewBatch>>([]),
    [done, finish] = useState(false);
  const pool = scopeIds(data, id),
    pairs: Pair[] = staff.flatMap((s) => [
      ...customers.map((target) => ({ target, staff: s, group: false })),
      ...groups.map((target) => ({ target, staff: s, group: true })),
    ]);
  const failed = rows.filter(
      (x) => !["unchanged", "changed"].includes(x.state),
    ),
    count = (k: string) => rows.filter((x) => x.state === k).length;
  async function execute() {
    const next = previewBatch(
      data,
      id,
      done ? failed : rows.length ? rows : pairs,
      add,
    );
    if (!rows.length) {
      setRows(next);
      return;
    }
    if (!done && JSON.stringify(next) !== JSON.stringify(rows)) {
      setRows(next);
      fail(m("stalePreview"));
      return;
    }
    const err = await run({ type: "batch", add, rows: next });
    fail(err);
    if (!err) {
      setRows(next);
      finish(true);
    }
  }
  return (
    <Dialog
      key={done ? "done" : "setup"}
      danger={!add && !!rows.length}
      title={m(
        done
          ? "resultsTitle"
          : rows.length
            ? "preview"
            : add
              ? "assign"
              : "unassign",
      )}
      wide
      close={close}
      error={error}
      save={done && !failed.length ? undefined : execute}
      disabled={!rows.length && !pairs.length}
      submit={m(done ? "retryFailed" : rows.length ? "confirm" : "next")}
      footer={
        !!rows.length &&
        !done && (
          <Button type="button" variant="outline" onClick={() => setRows([])}>
            {m("back")}
          </Button>
        )
      }
    >
      {!add && <p>{m("revokeNote")}</p>}
      {rows.length ? (
        <>
          <b>
            {m("staffCount", { n: staff.length })} ·{" "}
            {m("customerCount", {
              n: new Set(rows.flatMap((r) => r.affected ?? [])).size,
            })}
          </b>
          <p>
            {m(done ? "success" : "changed")} {count("changed")}　
            {m("unchanged")} {count("unchanged")}　{m("failure")}{" "}
            {failed.length}
          </p>
          <DataTable
            label={m("result")}
            cols={["person", "subject", "result"].map((k) => m(k))}
            rows={rows.map((r) => ({
              id: r.staff + r.target,
              cells: [
                name(r.staff),
                name(r.target),
                <span
                  key="result"
                  className={failed.includes(r) ? "mc-danger" : ""}
                >
                  {m(done && r.state === "changed" ? "success" : r.state)}
                </span>,
              ],
            }))}
          />
        </>
      ) : (
        <>
          <small className="mg-muted">{m("batchLimitNote")}</small>
          <fieldset>
            <legend>{m("people")}</legend>
            <Checks
              items={data.people.filter(
                (p) =>
                  p.org === person?.org &&
                  p.status === "active" &&
                  (person.role === "super" ||
                    !["admin", "super"].includes(p.role)) &&
                  canManagePerson(data, id, p) &&
                  can(data, p.id, "customers.view"),
              )}
              ids={staff}
              change={setStaff}
            />
          </fieldset>
          {person?.org === platform && person.all && (
            <fieldset>
              <legend>{m("group")}</legend>
              <Checks
                items={data.groups.filter((g) => (g.ownerOrgId ?? platform) === platform)}
                ids={groups}
                change={setGroups}
              />
            </fieldset>
          )}
          <fieldset>
            <legend>{m("customerList")}</legend>
            <CustomerPicker
              pool={pool}
              ids={customers}
              onChange={setCustomers}
            />
          </fieldset>
        </>
      )}
    </Dialog>
  );
}
