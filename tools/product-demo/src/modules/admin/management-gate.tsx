"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import { LockKeyhole, ArrowRight } from "lucide-react";
import {
  useFrame,
  startDemoSession,
  stored,
  store,
} from "../../shared/components/frame-context";
import { DesignBrand } from "../../shared/components/design-brand";
import { LanguageTheme } from "../../shared/components/language-theme";
import {
  activePerson,
  adminIdentities,
  defaultAdminIdentity,
  inviteExpired,
} from "../../shared/scenario/admin-access-model";
import { adminHomeView, adminLoginTarget } from "./shell-entry";
import { adminEntryLocale } from "../../components/providers";
import { writeAccess } from "../../shared/scenario/admin-access-store";
import { useScenario } from "../../shared/scenario/scenario-context";
import { ManagementPage, useManagement } from "./management-ui";
import { Tabs } from "./controls";
export function ManagementGate() {
  const { data, id, m, name, roleName, t } = useManagement(),
    f = useFrame(),
    router = useRouter(),
    locale = useLocale();
  const others = adminIdentities(data, id).filter((x) => x.id !== id);
  return (
    <ManagementPage page="manageUsers">
      <div className="mg-empty mg-panel">
        <LockKeyhole size={25} />
        <h2>{t("states.forbiddenTitle")}</h2>
        <p>{m("accessNote")}</p>
        {others.length > 0 && (
          <div className="mc-stack">
            <small>{m("otherIdentityAvailable")}</small>
            <div className="mg-actions">
              {others.map((alt) => {
                const orgName = name(alt.org);
                const rName = roleName(
                  data.roles.find(
                    (r) => r.id === alt.role && r.org === alt.org,
                  ),
                );
                const target = adminHomeView(data, alt.id);
                return (
                  <Button
                    key={alt.id}
                    onClick={() => {
                      store("demo.admin.lastOrg." + alt.email, alt.org);
                      router.push(
                        `/${locale}/admin/${target ? target + "/" : ""}?as=${encodeURIComponent(alt.id)}`,
                      );
                    }}
                  >
                    {m("switchToIdentity", { org: orgName, role: rName })}
                  </Button>
                );
              })}
            </div>
          </div>
        )}
        <div className="mg-actions">
          <Button variant={others.length ? "outline" : "default"} onClick={() => f.go("adminHome")}>{m("goHome")}</Button>
          <Button variant="outline" onClick={() => f.go("adminLogin")}>
            {m("switchIdentity")}
          </Button>
        </div>
      </div>
    </ManagementPage>
  );
}
export function IdentityLogin() {
  const { data, id, m, name, roleName } = useManagement(),
    { notify } = useScenario(),
    router = useRouter(),
    query = useSearchParams(),
    locale = useLocale(),
    token = query.get("invite");
  const [email, setEmail] = useState(
      token ? "" : (data.people.find((p) => p.id === id)?.email ?? ""),
    ),
    [mode, setMode] = useState("passwordMode"),
    [secret, setSecret] = useState(""),
    [error, fail] = useState(""),
    [who, setWho] = useState(id),
    [declined, setDeclined] = useState(false);
  const address = email.trim().toLowerCase(),
    matches = data.people.filter((p) => p.email === address),
    lastOrg = address ? stored("demo.admin.lastOrg." + address) : null,
    preferred = defaultAdminIdentity(data, address, lastOrg),
    person = token
      ? matches.find((p) => p.invite?.token === token) ?? matches[0]
      : matches.find((p) => p.id === who) ?? preferred ?? matches[0];
  const target = token
    ? data.customers.find((c) => c.invite?.token === token)
    : undefined;
  const link = token
    ? (target?.invite ??
      data.people.find((x) => x.invite?.token === token)?.invite)
    : undefined;
  const expired =
    !!token &&
    (!link ||
      inviteExpired(link) ||
      target?.disabled ||
      data.blocked.includes(link.email));
  const invited = !!token || person?.status === "invited";
  return (
    <div className="mc-login">
      <LanguageTheme />
      <div className="mc-signin">
        <DesignBrand />
        <h1>{m(invited ? "accept" : "loginHeading")}</h1>
        {!token && (
          <label>
            {m("quickIdentity")}
            <DemoSelect
              searchable
              value={who}
              onChange={(e) => {
                const p = data.people.find((p) => p.id === e.target.value);
                setWho(e.target.value);
                setEmail(p?.email ?? "customer@demo.local");
                setSecret("");
                fail("");
              }}
            >
              {data.people.map((p) => {
                const isMulti = adminIdentities(data, p.email).length > 1;
                return (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {isMulti ? `（${m("dualIdentityBadge")}）` : ""} ·{" "}
                    {name(p.org)} ·{" "}
                    {roleName(
                      data.roles.find((r) => r.id === p.role && r.org === p.org),
                    )}{" "}
                    · {m(p.status)}
                  </option>
                );
              })}
              <option value="client">{m("clientOnly")}</option>
            </DemoSelect>
          </label>
        )}
        {!invited && (
          <Tabs
            items={["passwordMode", "codeMode", "googleMode"]}
            value={mode}
            change={(v) => {
              setMode(v);
              setSecret("");
              fail("");
            }}
          />
        )}
        <form
          className="mc-stack"
          onSubmit={async (e) => {
            e.preventDefault();
            let s = data;
            if (!invited && !person) return fail(m("noAdmin"));
            if (!invited && person?.status === "disabled")
              return fail(m("loginDisabled"));
            if (invited) {
              const key = token ?? person?.invite?.token ?? "";
              const result = await writeAccess(person?.id ?? "member", {
                type: "accept",
                email: address,
                token: key,
              });
              if (!result.ok) return fail(m(result.error));
              s = result.data;
              if (target) {
                startDemoSession(address, null);
                router.push(
                  "/" +
                    locale +
                    "/web/?workspace=" +
                    target.id +
                    "&source=member",
                );
                return;
              }
            } else if (
              mode !== "googleMode" &&
              secret !== (mode === "codeMode" ? "123456" : "Demo123")
            )
              return fail(m("wrongAuth"));
            if (!person) return fail(m("noAdmin"));
            const landingPerson =
              !invited && !matches.some((p) => p.id === who)
                ? (defaultAdminIdentity(s, address, lastOrg) ?? person)
                : person;
            if (!activePerson(s, landingPerson.id))
              return fail(
                m(
                  invited
                    ? "awaitEnable"
                    : landingPerson.status === "disabled"
                      ? "loginDisabled"
                      : "noAdmin",
                ),
              );
            store(
              "demo.admin.lastOrg." + landingPerson.email,
              landingPerson.org,
            );
            const url = adminLoginTarget(
              s,
              landingPerson.id,
              adminEntryLocale(landingPerson.id, locale),
              query,
            );
            if (url) router.push(url);
            else fail(m("noAvailablePage"));
          }}
        >
          <label>
            {m("email")}
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                fail("");
              }}
            />
          </label>
          {invited ? (
            <>
              {declined ? (
                <p role="status">{m("declinedOk")}</p>
              ) : expired ? (
                <p role="status" className="mc-danger">
                  {m("inviteInvalidNow")}
                </p>
              ) : (
                <small>{m("declineCheck")}</small>
              )}
              {!declined && (
                <label className="mg-switch">
                  <input required type="checkbox" />
                  {m("inviteAccept")}
                </label>
              )}
            </>
          ) : (
            mode !== "googleMode" && (
              <>
                <label>
                  {m(mode === "codeMode" ? "code" : "password")}
                  <Input
                    type={mode === "codeMode" ? "text" : "password"}
                    autoComplete="off"
                    required
                    value={secret}
                    onChange={(e) => setSecret(e.target.value)}
                  />
                </label>
                <small>{m("demoAuth")}</small>
              </>
            )
          )}
          {error && (
            <p className="mc-danger" role="alert">
              {error}
            </p>
          )}
          <div className="mg-actions">
            {!declined && (
              <Button type="submit">
                {m(invited ? "accept" : mode === "googleMode" ? mode : "signIn")}
                <ArrowRight size={16} />
              </Button>
            )}
            {invited && !expired && !declined && (
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  const key = token ?? person?.invite?.token ?? "";
                  const result = await writeAccess(person?.id ?? "invitee", {
                    type: "decline",
                    token: key,
                    email: address,
                  });
                  if (!result.ok) return fail(m(result.error));
                  fail("");
                  setDeclined(true);
                  notify(m("declinedOk"));
                }}
              >
                {m("decline")}
              </Button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
