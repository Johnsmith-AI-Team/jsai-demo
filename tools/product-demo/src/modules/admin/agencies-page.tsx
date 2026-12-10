"use client";
import { useState } from "react";
import { Button, Input } from "@ai-live/ui";
import { Plus } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import {
  agencyOn,
  agencyPermissions,
  can,
  current,
  inviteExpired,
  platform,
  scopeIds,
  type Agency,
} from "../../shared/scenario/admin-access-model";
import {
  DataTable,
  Dialog,
  ManagementPage,
  PermissionEditor,
  useManagement,
  CustomerPicker,
} from "./management-ui";
import { Checks, CopyInvite, Panel } from "./controls";
export function AgenciesPage() {
  const { m, id, data, person, name, run } = useManagement(),
    f = useFrame(),
    [edit, set] = useState<Agency | null>(),
    [error, fail] = useState("");
  const manage = can(data, id, "agencies.manage");
  if (person?.org !== platform) {
    const a = data.agencies.find((x) => x.id === person?.org)!;
    return (
      <ManagementPage page="myAccess">
        <Panel title={a.name}>
          <div className="mc-pad">
            <p>
              {a.modes.map((x) => m(x)).join(" · ")}　{a.until || m("noExpiry")}
            </p>
            <b>{m("agencyScope")}</b>
            <p>{scopeIds(data, id).map(name).join("、") || m("unassigned")}</p>
            <b>{m("ceiling")}</b>
            <PermissionEditor
              agency
              allowed={a.permissions}
              value={a.permissions}
              readOnly
              onChange={() => {}}
            />
            <div className="mg-actions">
              {["staff", "roles"].map(
                (k) =>
                  can(data, id, k === "staff" ? "staff" : "roles") && (
                    <Button key={k} onClick={() => f.go(k)}>
                      {m(k === "staff" ? "team" : k)}
                    </Button>
                  ),
              )}
            </div>
          </div>
        </Panel>
      </ManagementPage>
    );
  }
  return (
    <ManagementPage
      page="agencies"
      action={
        manage && (
          <Button onClick={() => set(null)}>
            <Plus size={16} />
            {m("newAgency")}
          </Button>
        )
      }
    >
      {error && <p role="alert">{error}</p>}
      <Panel>
        <DataTable
          label={m("agencies")}
          cols={[
            "agencyName",
            "mode",
            "state",
            "agencyScope",
            "agencyUntil",
            "operation",
          ].map((k) => m(k))}
          rows={data.agencies.map((a) => {
            const manager = data.people.find(
                (x) =>
                  x.org === a.id &&
                  x.role === "agencyManager" &&
                  x.status === "active",
              ),
              invite = data.people.find(
                (x) =>
                  x.org === a.id &&
                  x.role === "agencyManager" &&
                  ["revoked", "invited"].includes(x.status),
              );
            const state = !manager
              ? "waiting"
              : !current(a.until)
                ? "expired"
                : a.enabled
                  ? "enabled"
                  : "disabled";
            return {
              id: a.id,
              cells: [
                <b key="agency">{a.name}</b>,
                a.modes.map((x) => m(x)).join(" · "),
                m(state),
                a.ids.length,
                a.until || m("noExpiry"),
                <div key="actions" className="mg-actions">
                  {manage && (
                    <button className="mg-link" onClick={() => set(a)}>
                      {m("configure")}
                    </button>
                  )}
                  <button
                    className="mg-link"
                    onClick={() => f.go("staff", { org: a.id })}
                  >
                    {m("teamView")}
                  </button>
                  {can(data, id, "resources") && agencyOn(a) && (
                    <button
                      className="mg-link"
                      onClick={() => f.go("resources", { org: a.id })}
                    >
                      {m("configureQuota")}
                    </button>
                  )}
                  {invite && manage && (
                    <>
                      {invite.invite && !inviteExpired(invite.invite) && (
                        <CopyInvite
                          key={invite.invite.token}
                          invite={invite.invite}
                        />
                      )}
                      {(invite.status === "revoked" ||
                        (invite.invite && inviteExpired(invite.invite))) && (
                        <button
                          className="mg-link"
                          onClick={async () =>
                            fail(
                              await run({
                                type: "resend",
                                id: invite.id,
                                expected: invite,
                              }),
                            )
                          }
                        >
                          {m("reinvite")}
                        </button>
                      )}
                      {invite.invite && (
                        <button
                          className="mg-link"
                          onClick={async () =>
                            fail(
                              await run({
                                type: "revoke",
                                id: invite.id,
                                expected: invite,
                              }),
                            )
                          }
                        >
                          {m("revoke")}
                        </button>
                      )}
                    </>
                  )}
                </div>,
              ],
            };
          })}
        />
      </Panel>
      {manage && edit !== undefined && (
        <AgencyDialog agency={edit ?? undefined} close={() => set(undefined)} />
      )}
    </ManagementPage>
  );
}
function AgencyDialog({
  agency,
  close,
}: {
  agency?: Agency;
  close: () => void;
}) {
  const { m, data, id, run } = useManagement(),
    [draft, set] = useState<Agency>(
      agency ?? {
        name: "",
        id: "",
        enabled: false,
        ids: [],
        permissions: [],
        until: "",
        modes: [],
        memo: "",
      },
    ),
    [manager, change] = useState({ name: "", email: "" }),
    [error, fail] = useState("");
  const patch = (v: Partial<Agency>) => set({ ...draft, ...v }),
    enabled = data.people.some(
      (x) =>
        x.org === draft.id &&
        x.role === "agencyManager" &&
        x.status === "active",
    );
  return (
    <Dialog
      title={m(agency ? "configure" : "newAgency")}
      wide
      close={close}
      dirty={
        agency
          ? draft !== agency
          : !!draft.name ||
            !!manager.name ||
            !!manager.email ||
            !!draft.permissions.length
      }
      error={error}
      save={async () => {
        const err = await run(
          {
            type: "agency",
            agency: {
              ...draft,
              id: draft.id || "agency-" + crypto.randomUUID().slice(0, 8),
            },
            expected: agency,
            manager,
          },
          m(agency ? "agencySaved" : "createdAgency"),
        );
        if (err) fail(err);
        else close();
      }}
    >
      <div className="mg-two">
        <label>
          {m("agencyName")}
          <Input
            required
            maxLength={60}
            value={draft.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          {m("agencyUntil")}
          <input
            type="date"
            value={draft.until}
            onChange={(e) => patch({ until: e.target.value })}
          />
        </label>
      </div>
      <Checks
        items={["managed", "resale"].map((id) => ({ id, name: m(id) }))}
        ids={draft.modes}
        change={(modes) => patch({ modes })}
      />
      {!agency && (
        <div className="mg-two">
          <label>
            {m("manager")}
            <Input
              required
              value={manager.name}
              onChange={(e) => change({ ...manager, name: e.target.value })}
            />
          </label>
          <label>
            {m("managerEmail")}
            <Input
              type="email"
              required
              value={manager.email}
              onChange={(e) => change({ ...manager, email: e.target.value })}
            />
          </label>
        </div>
      )}
      <label className="mg-switch">
        <input
          type="checkbox"
          role="switch"
          disabled={!enabled}
          checked={draft.enabled}
          onChange={(e) => patch({ enabled: e.target.checked })}
        />
        {m("openAccess")}
      </label>
      {!enabled && <small>{m("needManager")}</small>}
      <fieldset>
        <legend>{m("agencyScope")}</legend>
        <CustomerPicker
          pool={scopeIds(data, id)}
          ids={draft.ids}
          onChange={(ids) => patch({ ids })}
        />
      </fieldset>
      <label>
        {m("basis")}
        <textarea
          value={draft.memo}
          onChange={(e) => patch({ memo: e.target.value })}
        />
      </label>
      <fieldset>
        <legend>{m("ceiling")}</legend>
        <PermissionEditor
          agency
          allowed={agencyPermissions}
          value={draft.permissions}
          onChange={(permissions) => patch({ permissions })}
        />
      </fieldset>
    </Dialog>
  );
}
