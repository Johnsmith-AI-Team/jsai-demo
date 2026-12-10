"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button } from "@ai-live/ui";
import {
  ArrowLeftRight,
  Clock3,
  Mail,
  MailWarning,
  RefreshCw,
  Settings,
  ShieldOff,
  Users,
} from "lucide-react";
import styles from "../organization-layout.module.css";
import { useScenario } from "../../shared/scenario/scenario-context";
import { ContentSkeleton } from "../../shared/components/loading-feedback";
import { useFrame } from "../../shared/components/frame-context";
import {
  activeMember,
  applyOrganization,
  clockStart,
  initialOrganizations,
  isOwner,
  openInvites,
  people,
  type Command,
  type Organization,
  type Person,
} from "../../shared/scenario/organization-model";
import { OrganizationTrail } from "./organization-frame";
import { OrgDialog } from "./organization-dialog";
import {
  localDate,
  OrgTable,
  type Overlay,
  type Tab,
} from "./organization-tables";

const success: Record<Command["kind"], string> = {
  invite: "sent",
  revoke: "revoked",
  disable: "updated",
  restore: "updated",
  rename: "saved",
  offer: "offered",
  cancelOffer: "canceled",
  acceptOffer: "handed",
  join: "joinedToast",
};

function Workspace({
  org,
  orgs,
  actor,
  now,
  commit,
  switchTo,
}: {
  org: Organization;
  orgs: Organization[];
  actor: Person;
  now: number;
  commit: (c: Command) => string | null;
  switchTo: (id: string) => void;
}) {
  const t = useTranslations(),
    o = useTranslations("organization");
  const owner = isOwner(org, actor.email),
    me = activeMember(org, actor.email)!;
  const [tab, setTab] = useState<Tab>("members"),
    [dialog, setDialog] = useState<Overlay | null>(null);
  const invites = openInvites(org, now);
  const tabs: Tab[] = ["members", "invitations", "records"];
  const manage = (c: Command) => {
    const err = commit(c);
    if (!err && c.kind === "invite") setTab("invitations");
    return err;
  };
  return (
    <>
      <header className="border-b border-border bg-surface px-4 pt-5 sm:px-8 xl:px-11">
        <OrganizationTrail />
        <div className={styles.hero}>
          <span className="grid size-11 place-items-center rounded-md bg-badge-primary-background text-primary sm:size-14">
            <Users aria-hidden="true" size={27} />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="break-words text-2xl leading-tight font-bold sm:text-[30px]">
              {org.name}
            </h1>
            <dl className={styles.metadata}>
              <div>
                <dt>{o("code")}</dt>
                <dd>{org.id}</dd>
              </div>
              <div>
                <dt>{o("currentIdentity")}</dt>
                <dd>
                  {me.name} · {t(me.email === org.owner ? "org.owner" : "org.member")}
                </dd>
              </div>
            </dl>
          </div>
          <div className={styles["hero-actions"]}>
            {orgs.length > 1 && (
              <Button
                variant="outline"
                onClick={() => setDialog({ kind: "switch" })}
              >
                <ArrowLeftRight size={15} />
                {o("switch")}
              </Button>
            )}
            {owner && (
              <Button
                variant="outline"
                onClick={() => setDialog({ kind: "settings" })}
              >
                <Settings size={15} />
                {o("settings")}
              </Button>
            )}
            {org.successor && (owner || org.successor === me.email) && (
              <Button
                variant={owner ? "outline" : "default"}
                onClick={() =>
                  setDialog({ kind: owner ? "pending" : "acceptOffer" })
                }
              >
                {o("reviewOffer")}
              </Button>
            )}
          </div>
        </div>
        {owner && (
          <div
            className={styles.tabs}
            role="tablist"
            aria-label={t("nav.organization")}
          >
            {tabs.map((id, i) => (
              <button
                key={id}
                id={`tab-${id}`}
                type="button"
                role="tab"
                aria-controls="org-content"
                aria-selected={tab === id}
                tabIndex={tab === id ? 0 : -1}
                onKeyDown={(e) => {
                  const k = e.key;
                  const index =
                    k === "ArrowRight"
                      ? (i + 1) % 3
                      : k === "ArrowLeft"
                        ? (i + 2) % 3
                        : k === "Home"
                          ? 0
                          : k === "End"
                            ? 2
                            : -1;
                  if (index !== -1) {
                    e.preventDefault();
                    setTab(tabs[index]!);
                    document.getElementById(`tab-${tabs[index]}`)?.focus();
                  }
                }}
                onClick={() => setTab(id)}
                className={styles.tab}
              >
                {o(id)}
                {id !== "records" && (
                  <span className={styles["tab-count"]}>
                    {id === "members" ? org.members.length : invites.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </header>
      <div
        className="px-3 py-4 pb-12 sm:px-8 sm:py-6 xl:px-11"
        id="org-content"
        role={owner ? "tabpanel" : undefined}
        aria-labelledby={owner ? `tab-${tab}` : undefined}
      >
        <OrgTable
          key={tab}
          org={org}
          actor={actor}
          owner={owner}
          tab={owner ? tab : "members"}
          invites={invites}
          open={setDialog}
        />
      </div>
      {dialog && (
        <OrgDialog
          key={dialog.kind}
          dialog={dialog}
          org={org}
          actor={actor}
          available={orgs}
          commit={manage}
          open={setDialog}
          close={() => setDialog(null)}
          switchTo={switchTo}
        />
      )}
    </>
  );
}

function OrganizationSession({ empty }: { empty: boolean }) {
  const { scenario, personaId, viewState, setViewState, notify } =
    useScenario();
  const { space, setSpace } = useFrame();
  const actor = people[personaId];
  const t = useTranslations(),
    o = useTranslations("organization"),
    locale = useLocale();
  const [orgs, setOrgs] = useState(() => {
    const list = initialOrganizations(scenario.id);
    const first = list[0]!;
    if (scenario.id === "WEB-ORG-HANDOVER-01")
      first.successor = people["customer-member"]!.email;
    if (empty) {
      first.members = first.members.slice(0, 1);
      first.history = first.history.slice(-1);
      first.invites = [];
      first.successor = null;
    }
    return list;
  });
  const current = useRef(orgs),
    [started] = useState(() => Date.now()),
    [now, setNow] = useState(clockStart),
    [last, setLast] = useState<Record<string, string>>({});
  useEffect(() => {
    const refresh = () => setNow(clockStart + Date.now() - started);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      window.removeEventListener("focus", refresh);
      clearInterval(timer);
    };
  }, [started]);
  const available = actor
    ? orgs.filter((x) => activeMember(x, actor.email))
    : [];
  // 打开定向邀请时，先核对收件人，即使这个账号已可以进入另一家公司。
  const invitationRoute = ["WEB-ORG-JOIN-01", "WEB-ORG-EXPIRED-01"].includes(
    scenario.id,
  );
  const wrongAccount =
    invitationRoute && actor?.email !== people["customer-invitee"]!.email;
  const linked = orgs[0]!;
  const reviewingInvite =
    invitationRoute &&
    (wrongAccount || !actor || !activeMember(linked, actor.email));
  const org = reviewingInvite
    ? undefined
    : (available.find((x) => x.id === (last[personaId] ?? available.find((item) => item.name === space)?.id)) ?? available[0]);
  const normal = viewState === "normal" || viewState === "empty";
  const inviteOrg =
    !wrongAccount &&
    actor &&
    !org &&
    (invitationRoute ? [linked] : orgs).find((x) =>
      openInvites(x, now).some((i) => i.email === actor.email),
    );
  const oldInvite =
    actor &&
    !org &&
    orgs.some((x) => x.invites.some((i) => i.email === actor.email));
  const target = org ?? inviteOrg;
  function commit(cmd: Command) {
    if (!target || !actor || !normal) return "unavailable";
    const time = clockStart + Date.now() - started;
    const row = current.current.find((x) => x.id === target.id);
    if (!row) return "unavailable";
    const result = applyOrganization(row, actor, cmd, time);
    if (!result.ok) return result.error;
    const next = current.current.map((x) =>
      x.id === row.id ? result.organization : x,
    );
    current.current = next;
    setNow(time);
    setOrgs(next);
    notify(o(success[cmd.kind]));
    return null;
  }
  const owner = inviteOrg
    ? activeMember(inviteOrg, inviteOrg.owner)
    : undefined;
  const invitation =
    inviteOrg &&
    openInvites(inviteOrg, now).find((i) => i.email === actor?.email);
  const isExpired = oldInvite && !inviteOrg;
  const stateTitle =
    viewState === "error"
        ? "loadError"
        : wrongAccount && normal
          ? "wrongAccount"
          : (isExpired || reviewingInvite) && normal
            ? "expired"
            : "noAccess";
  const StateIcon =
    stateTitle === "loadError"
        ? RefreshCw
        : stateTitle === "expired"
          ? Clock3
          : stateTitle === "wrongAccount"
            ? MailWarning
            : ShieldOff;
  return (
    <div className={styles.page}>
      {viewState === "loading" ? <div className="p-5"><ContentSkeleton layout="table" /></div> : normal && org && actor ? (
        <Workspace
          key={`${personaId}:${org.id}:${org.owner}`}
          org={org}
          orgs={available}
          actor={actor}
          now={now}
          commit={commit}
          switchTo={(id) => {
            const next = available.find((x) => x.id === id);
            if (next) {
              setLast((s) => ({ ...s, [personaId]: id }));
              setSpace(next.name);
              notify(t("states.workspaceSwitched"));
            }
          }}
        />
      ) : (
        <div className={styles["state-wrap"]}>
          <div className={styles.state} role="status">
            {normal && inviteOrg && invitation ? (
              <>
                <span className={styles["state-icon"]} data-valid="true">
                  <Mail size={21} aria-hidden="true" />
                </span>
                <div>
                  <h1>{o("joinTitle", { org: inviteOrg.name })}</h1>
                  <p className="mt-1">
                    {o("joinNote", { person: owner?.name ?? "" })}
                  </p>
                </div>
                <dl className={styles.facts}>
                  <div>
                    <dt>{t("org.inviteEmail")}</dt>
                    <dd>
                      <bdi>{actor.email}</bdi>
                    </dd>
                  </div>
                  <div>
                    <dt>{o("expires")}</dt>
                    <dd>{localDate(invitation.expires, locale, true)}</dd>
                  </div>
                </dl>
                <Button
                  onClick={() => {
                    const err = commit({ kind: "join" });
                    if (err) {
                      setNow(clockStart + Date.now() - started);
                      notify(o(err));
                    }
                  }}
                >
                  {o("joinCta")}
                </Button>
              </>
            ) : (
              <>
                <span className={styles["state-icon"]}>
                  <StateIcon size={21} aria-hidden="true" />
                </span>
                <h1>{o(stateTitle)}</h1>
                {viewState === "error" ? (
                  <Button onClick={() => setViewState("normal")}>
                    {t("actions.retry")}
                  </Button>
                ) : (
                    <p className="text-muted-foreground">
                      {o(
                        stateTitle === "wrongAccount"
                          ? "useInvitedEmail"
                          : stateTitle === "expired"
                            ? "askAgain"
                            : "askOwner",
                      )}
                    </p>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function OrganizationPage() {
  const { viewState, scenario, resetKey } = useScenario();
  return (
    <OrganizationSession
      key={`${scenario.id}:${resetKey}:${viewState === "empty"}`}
      empty={viewState === "empty"}
    />
  );
}
