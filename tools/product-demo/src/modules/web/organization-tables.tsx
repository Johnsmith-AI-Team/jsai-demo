"use client";
import {useAccess} from "../../shared/scenario/admin-access-store";
import { useState } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import { History, Mail, Plus, Search, Users } from "lucide-react";
import type {
  Entry,
  Organization,
  Invitation,
  Person,
} from "../../shared/scenario/organization-model";
import { OrganizationTable } from "../organization-table";
import styles from "../organization-layout.module.css";

export type Tab = "members" | "invitations" | "records";
export type Overlay =
  | {
      kind:
        "invite" | "settings" | "offer" | "pending" | "acceptOffer" | "switch";
    }
  | { kind: "disable" | "restore" | "revoke"; email: string }
  | { kind: "details"; entry: Entry };
export function localDate(
  value: number | string,
  locale: string,
  time = false,
) {
  return new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    ...(time
      ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" as const }
      : {}),
    timeZone: "Asia/Shanghai",
  }).format(new Date(value));
}

export function OrgTable({
  tab,
  org,
  actor,
  owner,
  invites,
  open,
}: {
  tab: Tab;
  org: Organization;
  actor: Person;
  owner: boolean;
  invites: Invitation[];
  open: (o: Overlay) => void;
}) {
  const t = useTranslations(),
    o = useTranslations("organization"),
    locale = useLocale();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const people = org.members.filter(
    (m) =>
      (owner || m.email === actor.email) &&
      `${m.name} ${m.email}`.toLowerCase().includes(needle),
  );
  const data=useAccess();
  const delegated:Entry[]=data.log.filter(e=>e.web&&e.target===org.id&&e.org!==org.id&&e.result==="success").map(e=>({
    at:Date.parse(e.at),action:"open",delegatedAction:t("management."+e.action),
    actor:{name:e.org==="platform"?t("management.official"):t("management.agentLabel",{name:data.agencies.find(a=>a.id===e.org)?.name??"—"}),email:""},
    wasOwner:false,target:org.name
  }));
  const events = [...delegated,...org.history].sort((a,b)=>b.at-a.at).filter(
    (e) =>
      (owner || (e.action === "join" && e.actor.email === actor.email)) &&
      `${(e.delegatedAction??o(e.action))} ${e.actor.name} ${e.target} ${localDate(e.at, locale, true)} ${new Date(e.at).toISOString().slice(0, 10)} ${o("ok")}`
        .toLowerCase()
        .includes(needle),
  );
  const title = o(!owner ? "mine" : tab === "members" ? "roster" : tab),
    find = o(tab === "records" ? "searchLog" : "search");
  const action = { key: "action", label: t("customers.actions") };
  const button = (label: string, target: Overlay) => (
    <button
      type="button"
      className={styles["row-action"]}
      onClick={() => open(target)}
    >
      {label}
    </button>
  );
  const empty = (text: string, Icon: typeof Search) => (
    <div className={styles.empty}>
      <Icon size={22} aria-hidden="true" />
      <p>{text}</p>
      {needle && (
        <Button size="sm" variant="outline" onClick={() => setQuery("")}>
          {o("clear")}
        </Button>
      )}
    </div>
  );
  return (
    <section aria-label={title} className={styles.panel}>
      <div className={styles.toolbar}>
        <h2>{title}</h2>
        {owner && tab !== "invitations" && (
          <label className={styles.search}>
            <span className="sr-only">{find}</span>
            <Search size={16} aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={find}
            />
          </label>
        )}
        {owner && tab !== "records" && (
          <Button onClick={() => open({ kind: "invite" })}>
            <Plus size={16} aria-hidden="true" />
            {o("invite")}
          </Button>
        )}
      </div>
      {tab === "members" ? (
        people.length ? (
          <OrganizationTable
            kind={owner ? "members" : "mine"}
            label={title}
            columns={[
              { key: "identity", label: t("org.name") },
              { key: "role", label: t("org.role") },
              { key: "status", label: t("org.status") },
              { key: "date", label: o("joined"), compactLabel: true },
              ...(owner ? [action] : []),
            ]}
            rows={people.map((m) => ({
              id: m.email,
              values: {
                identity: (
                  <div className={styles.identity}>
                    <span
                      className={styles.avatar}
                      data-owner={m.email === org.owner}
                      aria-hidden="true"
                    >
                      {m.name.slice(0, 1)}
                    </span>
                    <div>
                      <strong>
                        {m.name}
                        {m.email === actor.email && (
                          <span className={styles.self}>{o("self")}</span>
                        )}
                      </strong>
                      <small>
                        <bdi>{m.email}</bdi>
                      </small>
                    </div>
                  </div>
                ),
                role: t(m.email === org.owner ? "org.owner" : "org.member"),
                status: (
                  <span
                    className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${m.active ? "border-badge-success-foreground/40 bg-badge-success-background text-badge-success-foreground" : "border-transparent bg-muted text-muted-foreground"}`}
                  >
                    {m.active ? o("active") : t("org.disabled")}
                  </span>
                ),
                date: (
                  <time dateTime={m.joined}>{localDate(m.joined, locale)}</time>
                ),
                action:
                  owner && m.email !== actor.email && m.email !== org.owner ? (
                    button(
                      t(m.active ? "actions.deactivate" : "actions.activate"),
                      {
                        kind: m.active ? "disable" : "restore",
                        email: m.email,
                      },
                    )
                  ) : (
                    <span className="text-muted-foreground" aria-hidden="true">
                      –
                    </span>
                  ),
              },
            }))}
          />
        ) : (
          empty(o("noMatch"), needle ? Search : Users)
        )
      ) : tab === "invitations" ? (
        invites.length ? (
          <OrganizationTable
            kind="invitations"
            label={title}
            columns={[
              { key: "identity", label: t("org.inviteEmail") },
              { key: "role", label: t("org.role") },
              { key: "date", label: o("expires"), compactLabel: true },
              action,
            ]}
            rows={invites.map((i) => ({
              id: i.email,
              values: {
                identity: (
                  <span className={styles.identity}>
                    <Mail
                      size={16}
                      className="shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <bdi>{i.email}</bdi>
                  </span>
                ),
                role: t("org.member"),
                date: (
                  <time dateTime={new Date(i.expires).toISOString()}>
                    {localDate(i.expires, locale, true)}
                  </time>
                ),
                action: button(o("revoke"), { kind: "revoke", email: i.email }),
              },
            }))}
          />
        ) : (
          empty(o("noInvites"), Mail)
        )
      ) : events.length ? (
        <OrganizationTable
          kind="records"
          label={title}
          columns={[
            { key: "identity", label: o("item") },
            { key: "person", label: o("actor"), compactLabel: true },
            { key: "target", label: o("target"), compactLabel: true },
            { key: "date", label: o("when"), compactLabel: true },
            action,
          ]}
          rows={events.map((e, i) => ({
            id: `${e.at}-${i}`,
            values: {
              identity: <strong className="font-medium">{(e.delegatedAction??o(e.action))}</strong>,
              person: e.actor.name,
              target: <bdi>{e.target}</bdi>,
              date: (
                <time dateTime={new Date(e.at).toISOString()}>
                  {localDate(e.at, locale, true)}
                </time>
              ),
              action: button(t("actions.details"), {
                kind: "details",
                entry: e,
              }),
            },
          }))}
        />
      ) : (
        empty(o("noRecords"), needle ? Search : History)
      )}
      {!owner &&
        org.history.some(
          (e) => e.action === "join" && e.actor.email === actor.email,
        ) && (
          <p className="mt-3 text-xs text-muted-foreground">
            {o("joinedToast")} ·{" "}
            {localDate(
              org.members.find((m) => m.email === actor.email)!.joined,
              locale,
              true,
            )}{" "}
            (UTC+8)
          </p>
        )}
    </section>
  );
}
