"use client";
import { useLocaleState } from "./locale-state";
import { useState } from "react";
import { Button, Input } from "@ai-live/ui";
import { Plus, Copy, LockKeyhole } from "lucide-react";
import {
  agencyPermissions,
  roleMembers,
  can,
  permissionList,
  platform,
  reserved,
  type Permission,
  type Role,
} from "../../shared/scenario/admin-access-model";
import {
  Dialog,
  ManagementPage,
  PermissionEditor,
  useManagement,
} from "./management-ui";
import { Panel, useDiscard } from "./controls";
export function RolesPage() {
  const { m, data, person, id, roleName } = useManagement(),
    org = person!.org,
    manage = can(data, id, "roles.manage");
  const roles = data.roles.filter((r) => r.org === org),
    [selected, select] = useLocaleState("roles-page-selected", ""),
    [draft, set] = useLocaleState<Role | undefined>(
      "roles-page-draft",
      undefined,
    ),
    [expected, remember] = useLocaleState<Role | undefined>(
      "roles-page-expected",
      undefined,
    ),
    [review, setReview] = useState<{
      action: string;
      role: Role;
      members: string[];
    }>(),
    action = review?.action ?? "",
    [error, fail] = useState("");
  const { run } = useManagement(),
    role = roles.find((r) => r.id === selected) ?? roles[0]!,
    value = draft ?? role;
  function ask(action: string) {
    setReview(
      action
        ? { action, role: value, members: roleMembers(data, value) }
        : undefined,
    );
  }
  const changed =
    !!review &&
    (JSON.stringify(review.members) !==
      JSON.stringify(roleMembers(data, review.role)) ||
      JSON.stringify(roles.find((x) => x.id === review.role.id)) !==
        JSON.stringify(action === "deleteRole" ? review.role : expected));
  const allowed = (
    org === platform ? permissionList : agencyPermissions
  ).filter((k) => !reserved.includes(k) && can(data, id, k));
  const count = (r: Role) =>
    data.people.filter(
      (x) => x.org === org && x.role === r.id && x.status !== "revoked",
    ).length;
  const locked =
    !manage ||
    value.id === "super" ||
    (value.id === "admin" && person?.role !== "super") ||
    ["agencyManager", "agencyStaff"].includes(value.id);
  const added = value.permissions.filter(
    (k) => !expected?.permissions.includes(k),
  );
  const removed =
    expected?.permissions.filter((k) => !value.permissions.includes(k)) ?? [];
  const dirty = !!draft,
    { leave, prompt } = useDiscard(dirty);
  function change(v: Partial<Role>) {
    if (!draft) remember(role);
    const next = { ...value, ...v },
      original = draft ? expected : role;
    set(
      original &&
        next.label === original.label &&
        next.permissions.length === original.permissions.length &&
        original.permissions.every((k) => next.permissions.includes(k))
        ? undefined
        : next,
    );
    fail("");
  }
  function create(copy: boolean) {
    leave(() => {
      remember(undefined);
      set({
        id: crypto.randomUUID(),
        org,
        custom: true,
        label: copy ? m("roleCopy", { name: roleName(role) }) : "",
        permissions: copy
          ? role.permissions.filter((k) => allowed.includes(k))
          : [],
      });
      fail("");
    });
  }
  const format = (keys: Permission[]) =>
    keys
      .map((k) =>
        k
          .split(".")
          .map((v) => m(v))
          .join(" · "),
      )
      .join("、") || "—";
  async function save() {
    if (!review || changed) return;
    const result = await run({
      type: action === "deleteRole" ? "deleteRole" : "role",
      role: { ...review.role, label: review.role.label.trim() },
      expectedMembers: review.members,
      expected: action === "deleteRole" ? review.role : expected,
    });
    fail(result);
    ask("");
    if (!result) {
      select(action === "deleteRole" ? "" : value.id);
      set(undefined);
    }
  }
  return (
    <ManagementPage
      page="roles"
      action={
        manage && (
          <Button onClick={() => create(false)}>
            <Plus size={16} />
            {m("newRole")}
          </Button>
        )
      }
    >
      <div className="mg-role-layout">
        <Panel title={m("position")}>
          <div className="mg-role-options scroll-area">
            {roles.map((r) => (
              <button
                key={r.id}
                aria-pressed={value.id === r.id}
                onClick={() =>
                  leave(() => {
                    select(r.id);
                    set(undefined);
                    fail("");
                  })
                }
              >
                {roleName(r)}
                <small className="mg-tick">{count(r)}</small>
              </button>
            ))}
          </div>
        </Panel>
        <Panel
          title={value.custom ? value.label || m("newRole") : roleName(value)}
          action={
            manage &&
            !dirty && (
              <button className="mg-link" onClick={() => create(true)}>
                <Copy size={14} />
                {m("copyRole")}
              </button>
            )
          }
        >
          <div className="mc-pad">
            {locked && (
              <span className="mg-lock">
                <LockKeyhole size={14} />
                {m("fixedRole")}
              </span>
            )}
            {value.custom && (
              <label>
                {m("roleName")}
                <Input
                  disabled={!manage}
                  maxLength={40}
                  value={value.label}
                  onChange={(e) => change({ label: e.target.value })}
                />
              </label>
            )}
            <small>{m("affected", { n: count(value) })}</small>
            <p className="mc-perm-note">{m("codeDeclaredPermissions")}</p>
            <PermissionEditor
              value={value.permissions}
              allowed={allowed}
              agency={org !== platform}
              readOnly={locked}
              onChange={(permissions) => change({ permissions })}
            />
            {error && (
              <p role="alert" className="mc-danger">
                {error}
              </p>
            )}
            {!locked && (
              <div
                className={dirty ? "mc-save" : "mg-actions"}
                data-dirty={dirty}
              >
                {dirty && (
                  <span role="status">
                    {m("affected", { n: count(value) })} · {m("added")}{" "}
                    {added.length}　{m("removed")} {removed.length}
                  </span>
                )}
                {dirty && (
                  <>
                    <Button
                      disabled={!value.label.trim()}
                      onClick={() => ask("preview")}
                    >
                      {m("save")}
                    </Button>
                    <Button variant="outline" onClick={() => set(undefined)}>
                      {m("discardAction")}
                    </Button>
                  </>
                )}
                {!dirty && role.custom && (
                  <>
                    <button
                      disabled={!!count(role)}
                      className="mc-danger"
                      onClick={() => ask("deleteRole")}
                    >
                      {m("deleteRole")}
                    </button>
                    {!!count(role) && <small>{m("roleInUse")}</small>}
                  </>
                )}
              </div>
            )}
          </div>
        </Panel>
      </div>
      {prompt}
      {review && manage && (
        <Dialog
          title={m(action)}
          close={() => ask("")}
          danger={action === "deleteRole"}
          save={save}
          disabled={changed}
          error={changed ? m("roleChanged") : ""}
          submit={m("confirm")}
        >
          <b>
            {roleName(review.role)} ·{" "}
            {m("affected", { n: review.members.length })}
          </b>
          {action === "preview" && (
            <>
              <p>
                {m("added")}　{format(added)}
              </p>
              <p>
                {m("removed")}　{format(removed)}
              </p>
            </>
          )}
        </Dialog>
      )}
    </ManagementPage>
  );
}
