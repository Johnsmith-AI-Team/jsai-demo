"use client";
import { useState } from "react";
import { Button, Input } from "@ai-live/ui";
import { Plus, FolderKanban } from "lucide-react";
import {
  can,
  platform,
  visibleCustomers,
  type Group,
} from "../../shared/scenario/admin-access-model";
import {
  DataTable,
  Dialog,
  ManagementPage,
  Mark,
  useManagement,
} from "./management-ui";
import { useCustomerFilters } from "./customer-fields";
import { Checks, Panel } from "./controls";
const bound = (
  people: { name: string; groups: string[]; org: string }[],
  id: string,
) =>
  people
    .filter((p) => p.org === platform && p.groups.includes(id))
    .map((x) => x.name);
export function GroupsPage() {
  const { data, m, id, person, time } = useManagement(),
    [edit, set] = useState<{ group?: Group; action: string }>();
  const manage = can(data, id, "customer_groups.manage");
  const org = person?.org ?? platform;
  const groups = data.groups.filter((g) => (g.ownerOrgId ?? platform) === org);
  return (
    <ManagementPage
      page="customer-groups"
      action={
        manage && (
          <Button onClick={() => set({ action: "newGroup" })}>
            <Plus size={16} />
            {m("newGroup")}
          </Button>
        )
      }
    >
      <Panel>
        <DataTable
          label={m("customer-groups")}
          cols={[
            "groupName",
            "description",
            "customerList",
            "bound",
            "updated",
            "operation",
          ].map((k) => m(k))}
          rows={groups.map((g, i) => ({
            id: g.id,
            cells: [
              <div key="group" className="mg-identity">
                <Mark index={i}>
                  <FolderKanban size={17} />
                </Mark>
                <b>{g.name}</b>
              </div>,
              g.description || "—",
              g.ids.length,
              bound(data.people, g.id).length,
              time(g.updated),
              <div key="actions" className="mg-actions">
                {(manage
                  ? ["manageCustomers", "edit", "deleteGroup"]
                  : ["details"]
                ).map((k) => (
                  <button
                    className="mg-link"
                    key={k}
                    onClick={() => set({ group: g, action: k })}
                  >
                    {m(k)}
                  </button>
                ))}
              </div>,
            ],
          }))}
        />
      </Panel>
      {edit && (manage || edit.action === "details") && (
        <GroupDialog {...edit} close={() => set(undefined)} />
      )}
    </ManagementPage>
  );
}
function GroupDialog({
  group,
  action,
  close,
}: {
  group?: Group;
  action: string;
  close: () => void;
}) {
  const { m, data, id, person, run } = useManagement(),
    [draft, set] = useState<Group>(
      group ?? {
        id: "",
        ownerOrgId: person?.org ?? platform,
        name: "",
        description: "",
        updated: "",
        ids: [],
      },
    ),
    [onlySelected, showSelected] = useState(false),
    [error, fail] = useState("");
  const { filters, list, empty } = useCustomerFilters(
      visibleCustomers(data, id),
      true,
    ),
    names = bound(data.people, draft.id),
    remove = action === "deleteGroup",
    manage = action === "manageCustomers";
  const shown = onlySelected
    ? list.filter((c) => draft.ids.includes(c.id))
    : list;
  const canAdd = shown.filter((c) => !c.disabled && !draft.ids.includes(c.id));
  const canRemove = shown.filter((c) => draft.ids.includes(c.id));
  const changed =
    !!group &&
    JSON.stringify(group) !==
      JSON.stringify(data.groups.find((x) => x.id === group.id));
  const delta =
    draft.ids.filter((cid) => !group?.ids.includes(cid)).length +
    (group?.ids.filter((cid) => !draft.ids.includes(cid)).length ?? 0);
  const applyShown = (add: boolean) => {
    const ids = add
      ? [...draft.ids, ...canAdd.map((c) => c.id)]
      : draft.ids.filter((cid) => !canRemove.some((c) => c.id === cid));
    set({ ...draft, ids });
  };
  return (
    <Dialog
      title={m(action) + (group ? " · " + group.name : "")}
      wide={manage}
      danger={remove}
      close={close}
      dirty={
        manage
          ? !!delta
          : group
            ? group !== draft
            : !!draft.name || !!draft.description
      }
      disabled={changed || (manage && !delta)}
      error={changed ? m("stale") : error}
      save={
        action === "details"
          ? undefined
          : async () => {
              const err = await run({
                type: remove ? "deleteGroup" : "group",
                group: { ...draft, id: draft.id || crypto.randomUUID() },
                expected: group,
              });
              if (err) fail(err);
              else close();
            }
      }
    >
      {remove ? (
        <p>{m("groupImpact", { n: names.length, count: draft.ids.length })}</p>
      ) : manage || action === "details" ? (
        <>
          <p>
            {m("bound")}　{names.join("、") || m("unassigned")}
          </p>
          {manage ? (
            <>
              {filters}
              <div className="mc-group-tools">
                <button
                  type="button"
                  aria-pressed={onlySelected}
                  onClick={() => showSelected(!onlySelected)}
                >
                  {m("reviewSelected")} · {draft.ids.length}
                </button>
                <button
                  type="button"
                  className="mg-link"
                  disabled={!canAdd.length}
                  onClick={() => applyShown(true)}
                >
                  {m("addShown")}
                </button>
                <button
                  type="button"
                  className="mg-link"
                  disabled={!canRemove.length}
                  onClick={() => applyShown(false)}
                >
                  {m("clearSelected")}
                </button>
              </div>
              {!list.length
                ? empty
                : !shown.length && (
                    <div className="mg-empty">
                      {m("empty")}
                      <button
                        type="button"
                        className="mg-link"
                        onClick={() => showSelected(false)}
                      >
                        {m("all")}
                      </button>
                    </div>
                  )}
              <div className="mc-pick scroll-area">
                <Checks
                  items={shown.map((c) => ({
                    ...c,
                    name: c.name + " · " + c.id,
                    disabled: c.disabled && !group?.ids.includes(c.id),
                  }))}
                  ids={draft.ids}
                  change={(ids) => set({ ...draft, ids })}
                />
              </div>
              <small role="status">
                {m("groupCount", { n: draft.ids.length })}
                {delta > 0 && " · " + m("changedFields", { n: delta })}
              </small>
            </>
          ) : (
            list
              .filter((c) => draft.ids.includes(c.id))
              .map((c) => <p key={c.id}>{c.name}</p>)
          )}
        </>
      ) : (
        <>
          <label>
            {m("groupName")}
            <Input
              data-initial-focus
              required
              maxLength={60}
              value={draft.name}
              onChange={(e) => set({ ...draft, name: e.target.value })}
            />
          </label>
          <label>
            {m("description")}
            <textarea
              maxLength={200}
              value={draft.description}
              onChange={(e) => set({ ...draft, description: e.target.value })}
            />
          </label>
        </>
      )}
    </Dialog>
  );
}
