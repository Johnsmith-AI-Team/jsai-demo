"use client";
import Image from "next/image";
import { AnchorMemberPermissions } from "../anchors/member-permissions";
import { designAsset } from "../../shared/components/design-brand";
import { useState } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import {
  ArrowLeftRight,
  ArrowUpRight,
  Radio,
  PackageOpen,
  ShieldCheck,
  Plus,
} from "lucide-react";
import {
  platform,
  workspaceChoices,
  type AccessData,
} from "../../shared/scenario/admin-access-model";
import {
  balance,
  service,
  startBlock,
} from "../../shared/scenario/entitlements";
import {
  useAccess,
  writeAccess,
} from "../../shared/scenario/admin-access-store";
import { useScenario } from "../../shared/scenario/scenario-context";
import { useFrame } from "../../shared/components/frame-context";
import { MemberTable } from "../admin/customer-tabs";
import { Panel, Tabs } from "../admin/controls";
import { DataTable, Dialog, useManagement } from "../admin/management-ui";
import { PageState } from "../../shared/components/ui";

export type Choice = ReturnType<typeof workspaceChoices>[number];
export function useManagedSpaces(s: AccessData, email: string) {
  const m = useTranslations("management");
  const choices = workspaceChoices(s, email);
  const spaces = choices.map(({ customer: c, source, owner }) => {
    const p = s.people.find((x) => x.id === source),
      a = s.agencies.find((a) => a.id === p?.org);
    return {
      name: c.name,
      handle: c.id,
      owner,
      source,
      group: !p
        ? m("workspacesOwn")
        : a
          ? m("workspacesAgency", { name: a.name })
          : m("workspacesPlatform"),
      tags:
        p?.org === platform
          ? s.groups
              .filter(
                (g) =>
                  g.ids.includes(c.id) && (p.all || p.groups.includes(g.id)),
              )
              .map((g) => g.name)
              .join(" · ")
          : "",
    };
  });
  return { choices, spaces };
}
export function ManagedBanner({ choice }: { choice: Choice }) {
  const { m, data, name } = useManagement(),
    locale = useLocale(),
    f = useFrame(),
    p = data.people.find((x) => x.id === choice.source);
  if (!p) return null;
  return (
    <div className="mc-banner">
      <span>
        <ShieldCheck size={16} />
        <b>{m("managedMode")}</b> · {name(p.org)} · {p.name} →{" "}
        <strong>
          {choice.customer.name} · {choice.customer.id}
        </strong>
      </span>
      <div>
        <button onClick={() => f.open("swap")}>
          <ArrowLeftRight size={14} />
          {m("switchCustomer")}
        </button>
        <a href={`/jsai-demo/${locale}/admin/customers/?as=${p.id}`}>
          {m("returnAdmin")}
          <ArrowUpRight size={14} />
        </a>
      </div>
      {!choice.customer.activated && <small>{m("pendingBlock")}</small>}
    </div>
  );
}
export function ManagedWorkspace({
  choice,
  email,
}: {
  choice?: Choice;
  email: string;
}) {
  const { m, name, time } = useManagement(),
    s = useAccess(),
    f = useFrame(),
    { viewState, notify } = useScenario();
  const [tab, select] = useState("members"),
    [action, open] = useState<
      "prepare" | "requestVoice" | "requestAnchor" | "finish"
    >(),
    [starting, setStarting] = useState(false),
    [product, setProduct] = useState(""),
    [script, setScript] = useState(""),
    [error, fail] = useState("");
  if (!choice)
    return (
      <div className="planned-page">
        <h1>{m("workspaceLost")}</h1>
        <p>{m("noAssignments")}</p>
        <Button onClick={() => f.open("swap")}>{m("switchCustomer")}</Button>
      </div>
    );
  if (viewState !== "normal")
    return <PageState state={viewState} layout="table" />;
  const { customer: c, source } = choice,
    p = s.people.find((x) => x.id === source),
    capacity = balance(s, c.id, "live_concurrency"),
    block = startBlock(s, c, p?.org),
    readonly = service(s, c) === "ended";
  const close = () => {
    open(undefined);
    fail("");
    setProduct("");
    setScript("");
  };
  async function execute(
    type: "prepare" | "start" | "finish" | "requestVoice" | "requestAnchor",
  ) {
    const r = await writeAccess(source, {
      type,
      id: c.id,
      source,
      email,
      name: product,
      script,
    });
    if (!r.ok) {
      if (action) fail(m(r.error));
      else notify(m(r.error));
      return;
    }
    close();
    notify(m(type) + " · " + m("success"));
  }
  const team = f.view === "organization";
  const reservations = s.ledger.filter(
    (x) =>
      x.to === c.id &&
      !x.anchorBatch && !x.voiceRequest &&
      x.action === "reserve" &&
      !s.ledger.some((y) => y.reservation === x.id),
  );
  return (
    <div className="mc-web mg-page">
      <div className="mc-web-head">
        <div>
          <small>
            {c.name} · {c.id} · {c.country}
          </small>
          <h1>{m(team ? "workspaceTeam" : "workspaceTitle")}</h1>
        </div>
        <Button
          variant="outline"
          onClick={() => f.go(team ? "overview" : "organization")}
        >
          {m(team ? "workspaceTitle" : "workspaceTeam")}
        </Button>
      </div>
      {team ? (
        <Panel>
          <Tabs items={["members", "audit"]} value={tab} change={select} />
          {tab === "members" ? (
            <>
              {p && <p className="mc-info">{m("memberBoundary")}</p>}
              <MemberTable c={c} />
              <AnchorMemberPermissions w={{org:c.id,source,email}}/>
            </>
          ) : (
            <DataTable
              label={m("audit")}
              cols={["time", "actor", "action", "result"].map((k) => m(k))}
              rows={s.log
                .filter((e) => e.web && e.target === c.id)
                .map((e) => ({
                  id: e.id,
                  cells: [
                    time(e.at),
                    e.org === platform
                      ? m("official")
                      : e.org === c.id
                        ? e.actorName
                        : m("agentLabel", { name: name(e.org) }),
                    m(e.action),
                    m(e.result),
                  ],
                }))}
            />
          )}
        </Panel>
      ) : (
        <>
          <div className="mc-studio">
            <div className="mc-studio-details">
              <span className="mc-capacity" aria-hidden="true">
                <svg viewBox="0 0 88 88" fill="none" strokeWidth="6">
                  <circle cx="44" cy="44" r="39" stroke="var(--line)" />
                  <circle
                    cx="44"
                    cy="44"
                    r="39"
                    pathLength="100"
                    strokeDasharray="100"
                    strokeDashoffset={
                      100 * (1 - Math.min(1, c.live / Math.max(1, capacity)))
                    }
                    stroke="currentColor"
                    strokeLinecap="round"
                    transform="rotate(-90 44 44)"
                  />
                </svg>
                <Radio size={26} />
              </span>
              <div>
                <h2>
                  {m("liveActivity")}　{c.live} / {capacity}
                </h2>
                <p>
                  {m("live_duration")} ·{" "}
                  {m("minutes", { n: balance(s, c.id, "live_duration") })}
                </p>
                <p>{m(block || "streamUnit")}</p>
              </div>
            </div>
            <div className="mg-actions">
              <Button
                disabled={!!block || starting}
                title={block ? m(block) : undefined}
                onClick={async () => {
                  if (starting) return;
                  setStarting(true);
                  try {
                    await Promise.all([
                      execute("start"),
                      new Promise((resolve) => window.setTimeout(resolve, 450)),
                    ]);
                  } finally {
                    setStarting(false);
                  }
                }}
              >
                {m("start")}
              </Button>
              {c.live > 0 && (
                <Button variant="outline" onClick={() => open("finish")}>
                  {m("finish")}
                </Button>
              )}
            </div>
          </div>
          <Panel
            title={m("products")}
            action={
              <Button
                variant="outline"
                disabled={readonly}
                onClick={() => open("prepare")}
              >
                <Plus size={15} />
                {m("prepare")}
              </Button>
            }
          >
            {c.products.length ? (
              <DataTable
                label={m("products")}
                cols={[m("productName"), m("script")]}
                rows={c.products.map((x, i) => ({
                  id: String(i),
                  cells: [
                    <div key="product" className="mg-identity">
                      {x.image && (
                        <Image
                          src={designAsset(x.image)}
                          alt=""
                          width={40}
                          height={40}
                          className="rounded-lg"
                        />
                      )}
                      <b>{x.name}</b>
                    </div>,
                    x.script || "—",
                  ],
                }))}
              />
            ) : (
              <div className="mg-empty">
                <PackageOpen size={30} />
                {m("prepNote")}
              </div>
            )}
          </Panel>
          <div className="mg-actions">
            {(["requestVoice", "requestAnchor"] as const).map((k, i) => (
              <Button
                key={k}
                disabled={
                  readonly ||
                  !balance(
                    s,
                    c.id,
                    i ? "cloned_anchor_slots" : "custom_voice_slots",
                  )
                }
                variant="outline"
                onClick={() =>
                  k === "requestVoice"
                    ? f.go("voices", { tab: "create" })
                    : f.go("avatars",{tab:"create"})
                }
              >
                {m(k)} ·{" "}
                {balance(
                  s,
                  c.id,
                  i ? "cloned_anchor_slots" : "custom_voice_slots",
                )}
              </Button>
            ))}
          </div>
          {reservations.map((row) => (
            <div className="mg-actions" key={row.id}>
              <small>
                {m(row.kind)} · {m("reserve")} · {time(row.at)}
              </small>
              <button
                className="mg-link"
                onClick={async () => {
                  const result = await writeAccess(source, {
                    type: "cancelRequest",
                    reservation: row.id,
                    source,
                    id: c.id,
                    email,
                  });
                  notify(
                    m(result.ok ? result.data.ledger[0]!.action : result.error),
                  );
                }}
              >
                {m("cancelRequest")}
              </button>
            </div>
          ))}
        </>
      )}
      {action && (
        <Dialog
          title={m(action)}
          close={close}
          save={() => execute(action)}
          error={error}
          dirty={!!product || !!script}
          submit={m("confirm")}
        >
          {action === "prepare" ? (
            <>
              <label>
                {m("productName")}
                <Input
                  data-initial-focus
                  required
                  maxLength={100}
                  value={product}
                  onChange={(e) => setProduct(e.target.value)}
                />
              </label>
              <label>
                {m("script")}
                <textarea
                  rows={5}
                  maxLength={1500}
                  value={script}
                  onChange={(e) => setScript(e.target.value)}
                />
              </label>
            </>
          ) : action === "finish" ? (
            c.name
          ) : (
            m("slotNote")
          )}
        </Dialog>
      )}
    </div>
  );
}
