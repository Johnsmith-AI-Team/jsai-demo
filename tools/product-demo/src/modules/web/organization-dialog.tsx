"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button, Input, Field, FieldLabel } from "@ai-live/ui";
import { DesignLayer } from "../../shared/components/design-layer";
import {
  activeMember,
  type Command,
  type Organization,
  type Person,
} from "../../shared/scenario/organization-model";
import { localDate, type Overlay } from "./organization-tables";
import styles from "../organization-layout.module.css";

export function OrgDialog({
  dialog,
  org,
  actor,
  available,
  commit,
  close,
  open,
  switchTo,
}: {
  dialog: Overlay;
  org: Organization;
  actor: Person;
  available: Organization[];
  commit: (cmd: Command) => string | null;
  close: () => void;
  open: (d: Overlay) => void;
  switchTo: (id: string) => void;
}) {
  const o = useTranslations("organization"),
    t = useTranslations(),
    locale = useLocale();
  const [email, setEmail] = useState(""),
    [days, setDays] = useState(7),
    [name, setName] = useState(org.name),
    [chosen, setChosen] = useState(""),
    [error, setError] = useState(""),
    [discard, setDiscard] = useState(false);
  const kind = dialog.kind,
    person =
      "email" in dialog
        ? (org.members.find((m) => m.email === dialog.email)?.name ??
          dialog.email)
        : "",
    owner = activeMember(org, org.owner)!,
    next = org.successor ? activeMember(org, org.successor) : undefined;
  const candidates = org.members.filter(
    (m) => m.active && m.email !== org.owner,
  );
  const requestClose = () => {
    if (
      !discard &&
      ((kind === "settings" && name !== org.name) ||
        (kind === "invite" && (email || days !== 7)) ||
        (kind === "offer" && chosen))
    )
      setDiscard(true);
    else close();
  };
  const item = (k: string, v: ReactNode) => (
    <div key={k}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
  const field = (label: string, node: ReactNode) => (
    <Field>
      <FieldLabel htmlFor="org-field">{label}</FieldLabel>
      {node}
    </Field>
  );
  const select =
    "h-10 w-full rounded-md border border-input bg-surface px-3 text-sm";
  let title = o(
      kind === "details"
        ? "details"
        : kind === "acceptOffer"
          ? "acceptTitle"
          : kind === "pending"
            ? "pending"
            : kind,
      { person: next?.name ?? "" },
    ),
    body: ReactNode,
    cta: string = o("done"),
    cmd: Command | undefined;
  switch (kind) {
    case "invite":
      cta = t("actions.sendInvite");
      cmd = { kind: "invite", email, days };
      body = (
        <>
          <p>{o("inviteNote", { org: org.name })}</p>
          {field(
            t("org.inviteEmail"),
            <Input
              id="org-field"
              type="email"
              required
              data-initial-focus
              value={email}
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? "org-error" : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                setError("");
              }}
            />,
          )}
          <Field>
            <FieldLabel htmlFor="org-days">{o("days")}</FieldLabel>
            <DemoSelect
              id="org-days"
              className={select}
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[1, 3, 7].map((n) => (
                <option key={n} value={n}>
                  {o("duration", { n })}
                </option>
              ))}
            </DemoSelect>
          </Field>
        </>
      );
      break;
    case "disable":
    case "restore":
    case "revoke":
      cta = kind === "revoke" ? o("revoke") : o(`${kind}Cta`);
      cmd = { kind, email: dialog.email };
      body = <p>{o(`${kind}Note`, { person, org: org.name })}</p>;
      break;
    case "settings":
      cta = o("save");
      cmd = { kind: "rename", name };
      body = (
        <>
          {field(
            o("orgName"),
            <Input
              id="org-field"
              value={name}
              required
              data-initial-focus
              aria-invalid={!!error}
              aria-describedby={error ? "org-error" : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setError("");
              }}
            />,
          )}
          <dl className={styles.facts}>{item(t("org.owner"), owner.name)}</dl>
          <Button
            variant="ghost"
            size="sm"
            className="justify-self-start px-0 text-primary"
            disabled={name !== org.name || !candidates.length}
            onClick={() => open({ kind: next ? "pending" : "offer" })}
          >
            {o(next ? "reviewOffer" : "offer")}
          </Button>
          {!candidates.length && <p>{o("noSuccessor")}</p>}
        </>
      );
      break;
    case "offer":
      cta = o("offerCta");
      cmd = { kind: "offer", email: chosen };
      body = (
        <>
          <p>{o("offerNote", { org: org.name })}</p>
          {field(
            o("successor"),
            <DemoSelect
              searchable
              id="org-field"
              data-initial-focus
              required
              className={select}
              value={chosen}
              onChange={(e) => setChosen(e.target.value)}
            >
              <option value="">{o("choose")}</option>
              {candidates.map((m) => (
                <option key={m.email} value={m.email}>
                  {m.name} · {m.email}
                </option>
              ))}
            </DemoSelect>,
          )}
        </>
      );
      break;
    case "pending":
      cta = o("cancelOffer");
      cmd = { kind: "cancelOffer" };
      body = (
        <>
          <p>{o("offerNote", { org: org.name })}</p>
          <dl className={styles.facts}>
            {item(t("org.owner"), owner.name)}
            {item(o("successor"), next?.name)}
          </dl>
        </>
      );
      break;
    case "acceptOffer":
      cta = o("acceptOffer");
      cmd = { kind: "acceptOffer" };
      body = (
        <>
          <p>{o("acceptNote", { person: owner.name, org: org.name })}</p>
          <dl className={styles.facts}>
            {item(t("org.owner"), owner.name)}
            {item(o("successor"), actor.name)}
          </dl>
        </>
      );
      break;
    case "switch":
      cta = o("switch");
      body = (
        <>
          {field(
            o("switch"),
            <DemoSelect
              searchable
              id="org-field"
              className={select}
              data-initial-focus
              value={chosen || org.id}
              onChange={(e) => setChosen(e.target.value)}
            >
              {available.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ·{" "}
                  {t(x.owner === actor.email ? "org.owner" : "org.member")}
                </option>
              ))}
            </DemoSelect>,
          )}
        </>
      );
      break;
    case "details": {
      const e = dialog.entry;
      const delta =
        e.action === "disable"
          ? [o("active"), t("org.disabled")]
          : e.action === "restore"
            ? [t("org.disabled"), o("active")]
            : [e.before, e.after];
      body = (
        <dl className={styles.facts}>
          {item(o("item"), e.delegatedAction??o(e.action))}
          {item(
            o("actor"),
            e.delegatedAction?e.actor.name:`${e.actor.name} · ${t(e.wasOwner ? "org.owner" : "org.member")}`,
          )}
          {item(o("target"), e.target)}
          {delta[0] && item(o("before"), delta[0])}
          {delta[1] && item(o("after"), delta[1])}
          {item(o("when"), localDate(e.at, locale, true))}
          {item(o("result"), o("ok"))}
        </dl>
      );
      break;
    }
  }
  if (discard) {
    title = o("discard");
    return (
      <DesignLayer
        name="organization"
        title={title}
        close={() => setDiscard(false)}
      >
        <div className={`mt-5 ${styles.footer}`}>
          <Button variant="outline" onClick={() => setDiscard(false)}>
            {o("keep")}
          </Button>
          <Button onClick={close}>{o("discardCta")}</Button>
        </div>
      </DesignLayer>
    );
  }
  return (
    <DesignLayer name="organization" title={title} close={requestClose}>
      <form
        className="mt-4 grid gap-4 text-sm [&_p]:leading-6 [&_p]:text-muted-foreground"
        onSubmit={(e) => {
          e.preventDefault();
          if (kind === "switch") {
            switchTo(chosen || org.id);
            close();
          } else if (cmd) {
            const key = commit(cmd);
            if (key) setError(o(key));
            else close();
          } else close();
        }}
      >
        {body}
        {error && (
          <div id="org-error" role="alert" className="text-destructive">
            {error}
          </div>
        )}
        <footer className={styles.footer}>
          {kind !== "details" && (
            <Button variant="outline" onClick={requestClose}>
              {t("actions.cancel")}
            </Button>
          )}
          <Button
            type="submit"
            variant={
              kind === "disable" || kind === "revoke" || kind === "pending"
                ? "destructive"
                : "default"
            }
            disabled={kind === "switch" && (!chosen || chosen === org.id)}
          >
            {cta}
          </Button>
        </footer>
      </form>
    </DesignLayer>
  );
}
