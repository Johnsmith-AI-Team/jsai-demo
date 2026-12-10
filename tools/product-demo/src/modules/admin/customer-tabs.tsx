"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import {customerChannels} from "../../shared/data/fixtures";
import { LimitPanel } from "../anchors/limits";
import { useLocaleState } from "./locale-state";
import { Building2, Network } from "lucide-react";
import { useState } from "react";
import { Button, Input } from "@ai-live/ui";
import { useFrame } from "../../shared/components/frame-context";
import {
  can,
  groupIds,
  inviteExpired,
  mask,
  platform,
  profileOf,
  type CustomerAccount,
} from "../../shared/scenario/admin-access-model";
import { dayMs, today } from "../../shared/scenario/entitlements";
import { Badge } from "../../shared/components/ui";
import { DataTable, Dialog, useManagement } from "./management-ui";
import { ProfileFields } from "./customer-fields";
import { RecoveryPreview } from "./recovery-preview";
import { Checks, CopyInvite } from "./controls";
import { useRelations } from "./customers-page";
import { CustomerQuotas } from "./resources-page";
export function shopStatus(
  shop: CustomerAccount["shops"][number],
  date = today(),
) {
  return shop.detached
    ? "detached"
    : !shop.until
      ? "active"
      : shop.until < date
        ? "expired"
        : Date.parse(shop.until) - Date.parse(date) <= 7 * dayMs
          ? "soonService"
          : "active";
}
export function CustomerTab({
  c,
  tab,
  dirty,
  setDirty,
  setAction,
}: {
  c: CustomerAccount;
  tab: string;
  dirty: boolean;
  setDirty: (v: boolean) => void;
  setAction: (v: string) => void;
}) {
  const { data, id, person, m, run, time } = useManagement(),
    { agencies, staff } = useRelations(c);
  const [draftProfile, update] = useLocaleState("profile", profileOf(c)),
    [draftGroups, updateGroups] = useLocaleState(
      "groups",
      groupIds(data, c.id),
    ),
    [draftSettings, setSettings] = useLocaleState(
      "customer-tabs-settings",
      c.settings,
    ),
    [reason, setReason] = useLocaleState("customer-tabs-reason", ""),
    [error, fail] = useState(""),
    [expected, snapshot] = useLocaleState("customer-tabs-expected", c),
    [expectedGroups, rememberGroups] = useLocaleState(
      "profile-original-groups",
      groupIds(data, c.id),
    );
  const [saving, setSaving] = useState(false);
  const profile = dirty ? draftProfile : profileOf(c),
    groups = dirty ? draftGroups : groupIds(data, c.id),
    settings = dirty ? draftSettings : c.settings;
  const editable =
    !c.disabled &&
    can(
      data,
      id,
      tab === "profile" ? "customers.edit" : "customers.capability",
    );
  if (tab === "quotas") return <CustomerQuotas c={c} />;
  if (tab === "shopAccess")
    return (
      <>
        <div className="mc-shop-note">{m("shopReadOnly")}</div>
        <DataTable
          label={m(tab)}
          cols={[
            "shopName",
            "channel",
            "market",
            "shopId",
            "state",
            "expiry",
            "sync",
          ].map((k) => m(k))}
          rows={c.shops.map((x) => {
            const status = shopStatus(x);
            const remaining = Math.round(
              (Date.parse(x.until) - Date.parse(today())) / dayMs,
            );
            return {
              id: x.id,
              cells: [
                x.name,
                x.channel,
                c.country,
                x.id,
                <Badge
                  key="status"
                  tone={
                    status === "expired"
                      ? "danger"
                      : status === "detached"
                        ? "muted"
                        : status === "soonService"
                          ? "warning"
                          : "success"
                  }
                >
                  <span className="mg-status-dot" />
                  {m(status)}
                </Badge>,
                <span key="date">
                  {x.until || m("noExpiry")}
                  {status === "soonService" && (
                    <small className="mg-sub">
                      {remaining === 0
                        ? m("shopDueToday")
                        : m("daysLeft", { n: remaining })}
                    </small>
                  )}
                </span>,
                time(x.sync),
              ],
            };
          })}
        />
      </>
    );
  if (tab === "members")
    return (
      <>
        <MemberTable c={c} />
        <div className="mc-pad">
          {c.invite && (
            <div>
              <p>
                {mask(c.invite.email)} · {m("invited")}
              </p>
              {person?.role === "super" && !c.disabled ? (
                <CopyInvite key={c.invite.token} invite={c.invite} />
              ) : (
                time(c.invite.expires)
              )}
            </div>
          )}
          {!c.invite && c.revokedOwnerEmail && <p>{mask(c.revokedOwnerEmail)} · {m("revoked")}</p>}
          {person?.role === "super" && !c.disabled && (
            <div className="mg-actions">
              {c.invite && !inviteExpired(c.invite) && <Button variant="outline" onClick={() => setAction("revokeOwnerInvite")}>{m("revokeOwnerInvite")}</Button>}
              {(c.activated
                ? ["handover"]
                : [
                    ...((c.invite && inviteExpired(c.invite)) || c.revokedOwnerEmail
                      ? ["resendOwner"]
                      : []),
                    "replaceOwner",
                  ]
              ).map((action) => (
                <Button
                  key={action}
                  variant="outline"
                  onClick={() => setAction(action)}
                >
                  {m(action)}
                </Button>
              ))}
            </div>
          )}
        </div>
      </>
    );
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  const stale =
    dirty &&
    (tab === "profile"
      ? !same(profileOf(c), profileOf(expected)) ||
        !same(groupIds(data, c.id), expectedGroups)
      : !same(c.settings, expected.settings));
  const reset = () => {
    setDirty(false);
    setReason("");
    fail("");
  };
  function change(
    nextProfile = profile,
    nextGroups = groups,
    nextSettings = settings,
    nextReason = reason,
  ) {
    if (!dirty) {
      snapshot(c);
      rememberGroups(groupIds(data, c.id));
    }
    update(nextProfile);
    updateGroups(nextGroups);
    setSettings(nextSettings);
    setReason(nextReason);
    fail("");
    const original = dirty ? expected : c;
    setDirty(
      !same(nextProfile, profileOf(original)) ||
        !same(
          [...nextGroups].sort(),
          [...(dirty ? expectedGroups : groupIds(data, c.id))].sort(),
        ) ||
        !same(nextSettings, original.settings) ||
        !!nextReason,
    );
  }
  const changes =
    tab === "capability"
      ? [
          !same(
            [...settings.channels].sort(),
            [...expected.settings.channels].sort(),
          ),
          settings.obs !== expected.settings.obs,
          settings.strategy !== expected.settings.strategy,
        ].filter(Boolean).length
      : 0;
  const patch = (v: Partial<typeof settings>) =>
    change(profile, groups, { ...settings, ...v });
  return (
    <>
      <form
        className="mc-pad mc-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!editable || !dirty || saving || stale) return;
          if (tab === "capability" && !reason.trim())
            return fail(m("reasonRequired"));
          setSaving(true);
          const err = await run(
            tab === "profile"
              ? {
                  type: "profile",
                  id: c.id,
                  profile,
                  groups,
                  expected,
                  expectedGroups,
                }
              : {
                  type: "capability",
                  id: c.id,
                  settings,
                  reason,
                  expected: expected.settings,
                },
          );
          setSaving(false);
          fail(err);
          if (!err) reset();
        }}
      >
        <fieldset disabled={!editable || saving}>
          {tab === "profile" ? (
            <div className="mc-profile-layout">
              <div className="mc-profile-editor">
                <h2>
                  <Building2 size={17} />
                  {m("orgProfile")}
                </h2>
                <ProfileFields
                  profile={profile}
                  set={(v) => change(v)}
                  groups={groups}
                  setGroups={(v) => change(profile, v)}
                />
                {person?.org === platform &&
                  !can(data, id, "customer_groups.manage") && (
                    <p>
                      {m("group")}　
                      {groups
                        .filter((g) => person.all || person.groups.includes(g))
                        .map((g) => data.groups.find((x) => x.id === g)?.name)
                        .join("、") || "—"}
                    </p>
                  )}
              </div>
              <aside className="mc-ownership">
                <h2>
                  <Network size={17} />
                  {m("operatingTeam")}
                </h2>
                <dl className="mg-facts">
                  {[
                    [
                      m("partner"),
                      agencies
                        .map((a) => a.name + " · " + (a.until || m("noExpiry")))
                        .join("、") || m("direct"),
                    ],
                    [
                      m("origin"),
                      m(c.origin === "self" ? "originSelf" : "originAdmin"),
                    ],
                    [m("operators"), staff],
                    [m("createdAt"), time(c.created)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </aside>
            </div>
          ) : (
            <>
              <div className="mc-business">
                <fieldset>
                  <legend>{m("channels")}</legend>
                  <Checks
                    items={customerChannels.map((id) => ({ id, name: id }))}
                    ids={settings.channels}
                    change={(channels) => patch({ channels })}
                  />
                  {!settings.channels.length && (
                    <small role="status">{m("platformOff")}</small>
                  )}
                </fieldset>
                <div>
                  <label className="mg-switch">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={settings.obs}
                      onChange={(e) => patch({ obs: e.target.checked })}
                    />
                    {m("obsOn")}
                  </label>
                  <small>{m("allowObsHint")}</small>
                </div>
              </div>
              <RecoveryPreview
                customer={c}
                strategy={settings.strategy}
                change={(strategy) => patch({ strategy })}
              />
              {editable && (
                <label>
                  {m("reason")} *
                  <Input
                    required
                    value={reason}
                    onChange={(e) =>
                      change(profile, groups, settings, e.target.value)
                    }
                  />
                </label>
              )}
            </>
          )}
        </fieldset>
        {(editable || dirty) && (
          <div className="mc-save" data-dirty={dirty}>
            {dirty && (
              <>
                <span role={stale || error || !editable ? "alert" : "status"}>
                  {!editable
                    ? m("denied")
                    : stale
                      ? m("stale")
                      : error ||
                        (tab === "capability"
                          ? changes
                            ? m("changedFields", { n: changes })
                            : m("noDraftDiff")
                          : m("unsavedNote"))}
                </span>
                <Button
                  type="button"
                  disabled={saving}
                  variant="outline"
                  onClick={reset}
                >
                  {m(stale ? "refreshDraft" : "revertEdit")}
                </Button>
              </>
            )}
            {editable && (
              <Button
                type="submit"
                disabled={
                  saving ||
                  !dirty ||
                  stale ||
                  (tab === "capability" && !changes)
                }
              >
                {m(saving ? "savingNow" : "save")}
              </Button>
            )}
          </div>
        )}
      </form>
      {tab === "capability" && <LimitPanel org={c.id} />}
    </>
  );
}
export function MemberTable({ c }: { c: CustomerAccount }) {
  const { m, time, data } = useManagement();
  return (
    <DataTable
      label={m("members")}
      cols={["person", "email", "identity", "state", "joined"].map((k) => m(k))}
      rows={c.members.map((x) => ({
        id: x.email,
        cells: [
          x.name,
          mask(x.email),
          m(x.owner ? "owner" : "member"),
          m(
            x.disabled || data.blocked.includes(x.email)
              ? "disabled"
              : "active",
          ),
          time(x.joined),
        ],
      }))}
    />
  );
}
export function CustomerAction({
  action,
  c,
  close,
}: {
  action: string;
  c: CustomerAccount;
  close: () => void;
}) {
  const { m, run, data } = useManagement(),
    f = useFrame(),
    [reason, setReason] = useState(""),
    [ticket, setTicket] = useState(""),
    [end, setEnd] = useState(false),
    [existing, setExisting] = useState(true),
    [email, setEmail] = useState(""),
    [error, fail] = useState(""),
    [review, setReview] = useState(false),
    [original] = useState(c);
  const changed = JSON.stringify(original) !== JSON.stringify(c);
  const transfer = action === "handover",
    replace = action === "replaceOwner",
    resend = action === "resendOwner",
    revoke = action === "revokeOwnerInvite";
  return (
    <Dialog
      title={m(action) + " · " + c.name}
      close={close}
      disabled={changed}
      danger={revoke || action === "disable" || action === "void" || (transfer && review)}
      footer={
        review && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setReview(false);
              fail("");
            }}
          >
            {m("back")}
          </Button>
        )
      }
      dirty={!changed && !!(ticket || email || reason || end)}
      error={changed ? m("stale") : error}
      submit={m(transfer && !review ? "next" : "confirm")}
      save={async () => {
        if (transfer && !review) {
          if (!ticket.trim() || !reason.trim()) return fail(m("invalidFields"));
          if (
            !existing &&
            c.members.some((x) => x.email === email.trim().toLowerCase())
          )
            return fail(m("duplicateEmail"));
          fail("");
          setReview(true);
          return;
        }
        const err = await run(
          revoke ? { type: "revokeOwnerInvite", id: c.id, expected: original }
          : transfer || replace || resend
            ? {
                type: transfer
                  ? "handover"
                  : replace
                    ? "replaceOwner"
                    : "resendOwner",
                id: c.id,
                expected: original,
                email: resend ? (original.invite?.email ?? original.revokedOwnerEmail ?? "") : email,
                ticket,
                reason,
                existing: transfer && existing,
              }
            : {
                type:
                  action === "disable"
                    ? "disable"
                    : action === "restore"
                      ? "restore"
                      : "void",
                id: c.id,
                expected: original,
                reason,
                end,
              },
        );
        fail(err);
        if (!err) {
          close();
          if (action === "void") f.go("customers");
        }
      }}
    >
      {action === "disable" && (
        <>
          <p>{m("stopWarning")}</p>
          {c.live > 0 && (
            <label className="mg-switch">
              <input
                type="checkbox"
                checked={end}
                onChange={(e) => setEnd(e.target.checked)}
              />
              {m("endNow", { n: c.live })}
            </label>
          )}
        </>
      )}
      {action === "void" && <p>{m("voidNote")}</p>}
      {revoke && <p>{m("ownerRevokeNote")}</p>}
      {(revoke || resend) && mask(original.invite?.email ?? original.revokedOwnerEmail ?? "")}
      {review ? (
        <>
          <p>
            {ticket} · {reason}
          </p>
          <b>
            {c.members.find((x) => x.owner)?.name} → {mask(email)}
          </b>
          <p>{m(existing ? "existing" : "newEmail")}</p>
          <label className="mg-switch">
            <input type="checkbox" required />
            {m("strong")}
          </label>
        </>
      ) : (
        <>
          {transfer && (
            <>
              <div className="mc-stack">
                {[true, false].map((v) => (
                  <label key={String(v)}>
                    <input
                      type="radio"
                      checked={v === existing}
                      onChange={() => {
                        setExisting(v);
                        setEmail("");
                      }}
                    />{" "}
                    {m(v ? "existing" : "newEmail")}
                  </label>
                ))}
              </div>
              <label>
                {m("ticket")} *
                <Input
                  required
                  value={ticket}
                  onChange={(e) => setTicket(e.target.value)}
                />
              </label>
            </>
          )}
          {transfer && existing ? (
            <label>
              {m("member")}
              <DemoSelect
                searchable
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              >
                <option value="">—</option>
                {c.members
                  .filter(
                    (x) =>
                      !x.owner &&
                      !x.disabled &&
                      !data.blocked.includes(x.email),
                  )
                  .map((x) => (
                    <option key={x.email} value={x.email}>
                      {x.name} · {mask(x.email)}
                    </option>
                  ))}
              </DemoSelect>
            </label>
          ) : (
            (replace || transfer) && (
              <label>
                {m("email")} *
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )
          )}
          {!replace && !resend && !revoke && (
            <label>
              {m("reason")} *
              <textarea
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
          )}
        </>
      )}
    </Dialog>
  );
}
