"use client";
import { DemoSelect } from "./demo-select";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { LOCALE_DEFINITIONS } from "@ai-live/i18n";
import { Button, Input } from "@ai-live/ui";
import {
  ArrowRight,
  Bell,
  BellOff,
  Building2,
  Check,
  ChevronRight,
  Clock3,
  Globe,
  KeyRound,
  LoaderCircle,
  Monitor,
  Moon,
  Sun,
  Users,
} from "lucide-react";
import { accounts } from "../../modules/admin/design-data";
import {VoiceNotices,useNotices} from "../../modules/voices/notices";
import {
  clearDemoSession,
  store,
  useFrame,
  zones,
} from "./frame-context";
import { DesignLayer } from "./design-layer";
import { FrameSearch } from "./frame-search";
import { WorkspacePicker } from "./workspace-picker";
import {useManagement} from "../../modules/admin/management-ui";
import { adminHomeView } from "../../modules/admin/shell-entry";
import { adminRoutes } from "../../modules/admin/navigation";
import { signupPasswordError } from "../../modules/web/auth-model";
import {
  adminIdentities,
  platform,
} from "../scenario/admin-access-model";
import { useScenario } from "../scenario/scenario-context";

function Choice({
  label,
  chosen,
  action,
  Icon = Globe,
}: {
  label: string;
  chosen: boolean;
  action: () => void;
  Icon?: typeof Globe;
}) {
  return (
    <button className="layer-row" aria-pressed={chosen} onClick={action}>
      <span>
        <Icon size={16} />
        {label}
      </span>
      {chosen && <Check size={16} />}
    </button>
  );
}

// 直接执行退出；只有模拟请求失败时才需要用户操作。
function DirectSignOut({
  app,
  fault,
  close,
}: {
  app: "web" | "admin";
  fault: boolean;
  close: () => void;
}) {
  const router = useRouter(),
    locale = useLocale(),
    t = useTranslations("design");
  const [retry, setRetry] = useState(false);
  const failed = fault && !retry;
  useEffect(() => {
    if (failed) return;
    if (app === "web") clearDemoSession();
    router.replace(`/${locale}/${app}/login/`);
  }, [app, failed, locale, router]);
  if (!failed) return null;
  return (
    <DesignLayer title={t("logoutFailed")} close={close}>
      <p role="alert">{t("logoutFailedNote")}</p>
      <div className="panel-buttons">
        <Button variant="outline" onClick={close}>
          {t("close")}
        </Button>
        <Button onClick={() => setRetry(true)}>{t("retry")}</Button>
      </div>
    </DesignLayer>
  );
}

export function FramePanels({
  panel,
  anchor,
  close,
}: {
  panel: string;
  anchor: DOMRect | null;
  close: () => void;
}) {
  const f = useFrame(),
    t = useTranslations("design"),
    root = useTranslations(),
    router = useRouter(),
    q = useSearchParams(),
    locale = useLocale(),
    { notify, personaId, setPersonaId } = useScenario();
  const admin = f.app === "admin";
  const {inbox} = useNotices();
  const [draft, setDraft] = useState(f.prefs),
    [stage, setStage] = useState(
      panel === "saveFail"
        ? "saveFail"
        : panel === "help" && f.caseId === "help-fail"
          ? "loadFail"
          : "",
    ),
    [after, setAfter] = useState("");
  const { data, person, roleName, run } = useManagement();
  const [nickname, setNickname] = useState(
    admin ? (person?.name ?? f.profileName) : f.profileName,
  );
  const [newPassword, setNewPassword] = useState("");
  const [accountError, setAccountError] = useState("");
  const identities = admin ? adminIdentities(data, personaId) : [];
  const recovery = useRef(panel === "saveFail"),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(f.prefs) ||
    (admin &&
      !!person &&
      (nickname.trim() !== person.name || newPassword.length > 0));
  const edit = panel === "settings" || panel === "saveFail";
  const customer = f.sample && accounts.find((x) => x.id === panel) || undefined;
  const liveSession = f.sample && accounts.find((x) => x.session === panel) || undefined;
  function dismiss(next = "") {
    if (["saving", "changing"].includes(stage)) return;
    if (edit && dirty && stage !== "discard") {
      setStage("discard");
      setAfter(next);
      return;
    }
    if (next) f.open(next);
    else close();
  }
  function save() {
    if (admin && person) {
      if (newPassword) {
        const pwdErr = signupPasswordError(newPassword);
        if (pwdErr) {
          setAccountError(root("auth." + pwdErr));
          return;
        }
      }
      const trimmed = nickname.trim();
      if (
        !trimmed ||
        Array.from(trimmed).length > 60 ||
        /[\r\n\p{Cc}\p{Extended_Pictographic}]/u.test(trimmed)
      ) {
        setAccountError(t("nicknameHint"));
        return;
      }
      setAccountError("");
    }
    setStage("saving");
    timer.current = setTimeout(async () => {
      if (f.caseId === "save-fail" && !recovery.current) {
        recovery.current = true;
        setStage("saveFail");
        return;
      }
      const prefsChanged = JSON.stringify(draft) !== JSON.stringify(f.prefs);
      const saved = prefsChanged ? f.save(draft) : true;
      if (!saved && f.caseId === "apply-fail") {
        setStage("saveFail");
        return;
      }
      if (admin && person) {
        const nameChanged = nickname.trim() !== person.name;
        const pwdChanged = newPassword.length > 0;
        if (nameChanged || pwdChanged) {
          const err = await run(
            {
              type: "accountProfile",
              name: nameChanged ? nickname.trim() : undefined,
              passwordChanged: pwdChanged,
            },
            pwdChanged ? t("passwordSaved") : root("actions.saved"),
          );
          if (err) {
            setAccountError(err);
            setStage("");
            return;
          }
        } else if (saved) notify(root("actions.saved"));
      } else if (saved) notify(root("actions.saved"));
      close();
    }, 480);
  }
  const row = (id: string, action = () => f.open(id), trailing?: string) => (
    <button className="layer-row" key={id} onClick={action}>
      <span>{t(id)}</span>
      {trailing ? <small>{trailing}</small> : <ChevronRight size={15} />}
    </button>
  );
  if (panel === "globalSearch") return <FrameSearch close={close} />;
  if (!admin && (panel === "swap" || panel === "switchFailed"))
    return <WorkspacePicker close={close} failed={panel === "switchFailed"} />;
  if (panel === "logout")
    return (
      <DirectSignOut
        app={f.app}
        fault={f.caseId === "logout-fail"}
        close={close}
      />
    );
  const menu = [
    "account",
    "adminSwap",
    "appearance",
    "language",
    "helpMenu",
    "notice",
  ].includes(panel);
  const webNotice = !admin && (panel === "notice" || panel === "noticeSetup");
  const kind =
    panel === "help" || webNotice ? "drawer" : menu ? "menu" : "modal";
  const title =
    stage === "discard"
        ? "discard"
        : edit
          ? "settings"
          : webNotice && panel === "notice"
            ? "noticeCenter"
            : customer
              ? "sampleDetails"
              : liveSession
                ? liveSession.session
                : panel === "language" && admin
                  ? "region"
                  : panel === "plan" && admin
                    ? "planInfo"
                    : panel;
  return (
    <DesignLayer
      kind={kind}
      name={panel}
      title={customer?.name ?? t(title)}
      icon={customer && <Users size={17} />}
      eyebrow={customer && t("sampleDetails")}
      variant={customer ? "record" : undefined}
      anchor={anchor}
      close={() => dismiss()}
    >
      {panel === "adminSwap" ? (
        <>
          <p className="pref-note">{t("adminSwapNote")}</p>
          {identities.map((item) => {
            const isPlatform = item.org === platform;
            const orgTitle = isPlatform
              ? t("platformConsole")
              : (data.agencies.find((a) => a.id === item.org)?.name ??
                item.org);
            const rLabel = roleName(
              data.roles.find((r) => r.id === item.role && r.org === item.org),
            );
            const chosen = item.id === personaId;
            return (
              <button
                key={item.id}
                type="button"
                className="layer-row admin-identity-row"
                aria-pressed={chosen}
                onClick={() => {
                  if (chosen) {
                    close();
                    return;
                  }
                  const move = () => {
                    store("demo.admin.lastOrg." + item.email, item.org);
                    const currentKey =
                      f.view === "customers" ? "customerList" : f.view;
                    const allowedRoutes = adminRoutes(data, item.id);
                    const canStay = allowedRoutes.includes(currentKey);
                    const home = adminHomeView(data, item.id);
                    const nextParams = new URLSearchParams({ as: item.id });
                    if (q.has("presentation"))
                      nextParams.set("presentation", "1");
                    close();
                    notify(
                      t("switchedIdentity", { org: orgTitle, role: rLabel }),
                    );
                    if (canStay && f.view !== "adminHome") {
                      router.replace(
                        `/${locale}/admin/${f.view}/?${nextParams}`,
                        { scroll: false },
                      );
                    } else if (home) {
                      router.push(`/${locale}/admin/${home}/?${nextParams}`);
                    } else {
                      setPersonaId(item.id);
                    }
                  };
                  if (
                    window.dispatchEvent(
                      new CustomEvent("demo-leave", {
                        cancelable: true,
                        detail: move,
                      }),
                    )
                  )
                    move();
                }}
              >
                <span className="admin-identity-meta">
                  <Building2 size={16} />
                  <span>
                    <b>{orgTitle}</b>
                    <small>
                      {t(isPlatform ? "platformOrgTag" : "agencyOrgTag")} ·{" "}
                      {rLabel}
                    </small>
                  </span>
                </span>
                {chosen && <Check size={16} />}
              </button>
            );
          })}
        </>
      ) : panel === "appearance" ? (
        ["light", "dark", "system"].map((v, i) => (
          <Choice
            key={t(v)}
            label={t(v)}
            chosen={f.prefs.theme === v}
            action={() => {
              f.save({ ...f.prefs, theme: v });
              close();
            }}
            Icon={[Sun, Moon, Monitor][i]}
          />
        ))
      ) : panel === "language" ? (
        <>
          {LOCALE_DEFINITIONS.map((x) => (
            <Choice
              key={x.nativeName}
              label={x.code === "zh-CN" ? t("zhLabel") : x.nativeName}
              chosen={locale === x.code}
              action={() => {
                f.save({ ...f.prefs, lang: x.code });
                close();
              }}
            />
          ))}
          <p className="pref-note">{t("langUrlNote")}</p>
        </>
      ) : panel === "help" &&
        (stage === "loadFail" || stage === "readingList") ? (
        <div className="layer-empty" role="status">
          <p>{t(stage === "readingList" ? "readingList" : "helpFail")}</p>
          {stage === "loadFail" && (
            <Button
              onClick={() => {
                setStage("readingList");
                timer.current = setTimeout(() => setStage(""), 440);
              }}
            >
              {t("reloadContent")}
            </Button>
          )}
        </div>
      ) : panel === "account" ? (
        <>
          <div className="account-detail">
            <span className="avatar">
              {f.profileName[0]}
            </span>
            <div>
              <b>{f.profileName}</b>
              <small>{admin ? f.orgLabel+" · "+roleName(data.roles.find(r=>r.id===person?.role&&r.org===person.org)) : f.profileEmail}</small>
            </div>
          </div>
          {row("settings")}
          {admin ? (
            <>
              {row("switchIdentity", () => f.go("adminLogin"))}
              {f.canOpenSample && row(f.sample ? "exitSample" : "viewSample", () => f.setSample(!f.sample))}
              {row("helpMenu")}

            </>
          ) : (
            <>
              {row("security", undefined, t("soon"))}
              {row("members", () => f.go("organization"))}
            </>
          )}
          <div className="mobile-controls">
            {row("language")}
            {row("appearance")}
          </div>
          {row("logout")}
        </>
      ) : panel === "helpMenu" ? (
        <>
          {row("settings")}
          {admin ? (
            <>
              {row("helpSearch")}
              {row("helpReport")}
            </>
          ) : (
            <>
              {row("help")}
              {row("keys", undefined, "Shift /")}
              {!f.managed&&row("plan", undefined, t("soon"))}
              {row("support", undefined, t("soon"))}
            </>
          )}
        </>
      ) : panel === "help" ? (
        <>
          <p>{t("helpIntro")}</p>
          {(
            [
              ["helpSpaces", "helpSpacesNote"],
              ["helpPrefs", "prefsNote"],
              ["helpSoon", "soonNote"],
            ] as const
          ).map(([k, v]) => (
            <section className="help-block" key={k}>
              <h3>{t(k)}</h3>
              <p>{t(v)}</p>
            </section>
          ))}
          {row("keys")}
          {row("support", undefined, t("soon"))}
        </>
      ) : panel === "helpSearch" || panel === "keys" ? (
        <>
          {admin && panel === "helpSearch" && <p>{t("adminSearchScope")}</p>}
          <div className="layer-row">
            {t("keyboardHint")}
            <kbd>⌘ K / Ctrl K</kbd>
          </div>
          <div className="layer-row">
            {t("keys")}
            <kbd>Shift /</kbd>
          </div>
          <div className="layer-row">
            {t("close")}
            <kbd>Esc</kbd>
          </div>
        </>
      ) : panel === "helpReport" ? (
        <p>{t("helpReportNote")}</p>
      ) : webNotice && panel==="notice" && inbox.length ? <VoiceNotices close={close}/> : webNotice ? (
        <>
          <p className="drawer-subtitle">
            {t(panel === "notice" ? "workspaceNotice" : "noticeCenter")}
          </p>
          <div className="notice-content">
            <span className="layer-symbol" aria-hidden="true">
              <BellOff size={22} />
            </span>
            <h3>{t(panel === "notice" ? "noticePlanned" : "soonTitle")}</h3>
            <p>
              {t(
                panel === "notice" ? "workspaceNoticeNote" : "noticeSetupNote",
              )}
            </p>
            <Button
              variant="outline"
              className="notice-action"
              onClick={() =>
                f.open(panel === "notice" ? "noticeSetup" : "notice")
              }
            >
              {t(panel === "notice" ? "noticeSetup" : "backToNotice")}
            </Button>
          </div>
        </>
      ) : panel === "notice" ? (
        <>
          <div className="layer-empty">
            <Bell size={25} />
            <b>{t("emptyNotice")}</b>
            <p>{t("noticeNote")}</p>
          </div>
        </>
      ) : admin && panel === "plan" ? (
        <>
          <p>{t("adminPlanUnavailable")}</p>
          {row("account", () => f.open("account"))}
        </>
      ) : edit ? (
        stage === "discard" ? (
          <>
            <p>{t("prefsNote")}</p>
            <div className="panel-buttons">
              <Button variant="outline" onClick={() => setStage("")}>
                {t("keep")}
              </Button>
              <Button
                onClick={() => {
                  if (after) f.open(after);
                  else close();
                }}
              >
                {t("abandon")}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p>{t("prefsNote")}</p>
            <div className="pref-fields">
              {!admin && (
                <>
                  <label>
                    {t("language")}
                    <span>
                      <Globe size={16} />
                      <DemoSelect
                        value={draft.lang}
                        onChange={(e) =>
                          setDraft({ ...draft, lang: e.target.value })
                        }
                      >
                        {LOCALE_DEFINITIONS.map((x) => (
                          <option key={x.code} value={x.code}>
                            {x.code === "zh-CN" ? t("zhLabel") : x.nativeName}
                          </option>
                        ))}
                      </DemoSelect>
                    </span>
                  </label>
                  <label>
                    {t("interfaceAppearance")}
                    <span>
                      <Sun size={16} />
                      <DemoSelect
                        value={draft.theme}
                        onChange={(e) =>
                          setDraft({ ...draft, theme: e.target.value })
                        }
                      >
                        {["light", "dark", "system"].map((k) => (
                          <option key={k} value={k}>
                            {t(k)}
                          </option>
                        ))}
                      </DemoSelect>
                    </span>
                  </label>
                </>
              )}
              {admin ? (
                <>
                  <fieldset>
                    <legend>{t("zone")}</legend>
                    {zones.map((k) => (
                      <label className="radio-row" key={k}>
                        <input
                          name="zone"
                          type="radio"
                          value={k}
                          checked={k === draft.zone}
                          onChange={() => setDraft({ ...draft, zone: k })}
                        />
                        {t(k)}
                      </label>
                    ))}
                  </fieldset>
                  {person && (
                    <fieldset className="pref-account-box">
                      <legend>{t("accountProfileSection")}</legend>
                      <label>
                        {t("nicknameLabel")}
                        <Input
                          maxLength={60}
                          value={nickname}
                          onChange={(e) => {
                            setNickname(e.target.value);
                            setAccountError("");
                          }}
                        />
                        <small>{t("nicknameHint")}</small>
                      </label>
                      <label>
                        {t("passwordLabel")}
                        <span>
                          <KeyRound size={15} />
                          <Input
                            type="password"
                            autoComplete="new-password"
                            maxLength={25}
                            placeholder={t("passwordPlaceholder")}
                            value={newPassword}
                            onChange={(e) => {
                              setNewPassword(e.target.value);
                              setAccountError("");
                            }}
                          />
                        </span>
                        <small>{t("passwordHint")}</small>
                      </label>
                      {accountError && (
                        <p className="mc-danger" role="alert">
                          {accountError}
                        </p>
                      )}
                    </fieldset>
                  )}
                </>
              ) : (
                <label>
                  {t("zone")}
                  <span>
                    <Clock3 size={16} />
                    <DemoSelect
                      value={draft.zone}
                      onChange={(e) =>
                        setDraft({ ...draft, zone: e.target.value })
                      }
                    >
                      {zones.map((k) => (
                        <option key={k} value={k}>
                          {t(k)}
                        </option>
                      ))}
                    </DemoSelect>
                  </span>
                </label>
              )}
            </div>
            {!admin && (
              <button className="pref-help" onClick={() => dismiss("help")}>
                {t("helpLink")}
              </button>
            )}
            {stage === "saveFail" && <p role="alert">{t("saveFail")}</p>}
            <div className="panel-buttons">
              <Button
                variant="outline"
                disabled={stage === "saving"}
                onClick={close}
              >
                {t("cancel")}
              </Button>
              <Button
                disabled={
                  stage === "saving" || (!dirty && stage !== "saveFail")
                }
                onClick={save}
              >
                {stage === "saving" && (
                  <LoaderCircle size={15} className="spin" />
                )}
                {t(
                  stage === "saving"
                    ? "saving"
                    : stage === "saveFail"
                      ? "retry"
                      : "save",
                )}
              </Button>
            </div>
          </>
        )
      ) : customer && f.sample ? (
        <>
          {(
            [
              ["serviceStatus", t(customer.status)],
              ["serviceMode", t(customer.mode)],
              ["customerMarket", t(customer.market)],
              ["shops", t("connectedShopCount", { n: customer.shops })],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="record-row">
              <span>{t(k)}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </>
      ) : liveSession && f.sample ? (
        <>
          <p>{liveSession.name}</p>
          <div className="layer-row">
            <b>{t(liveSession === accounts[2] ? "awaitLive" : "liveBadge")}</b>
            <span>{liveSession.note}</span>
          </div>
        </>
      ) : panel === "session" ? (
        <>
          <p role="status">{t("sessionNote")}</p>
          <div className="panel-buttons">
            <Button
              variant="outline"
              onClick={close}
            >
              {t("cancel")}
            </Button>
            <Button
              onClick={() => {
                if (!admin) clearDemoSession();
                router.replace(`/${locale}/${f.app}/login/`);
              }}
            >
              {t("login")}
              <ArrowRight size={15} />
            </Button>
          </div>
        </>
      ) : (
        <>
          <p>
            {t(
              panel === "forbidden"
                ? "noSpaceNote"
                : panel === "switchFailed"
                  ? "retryNote"
                  : "soonNote",
            )}
          </p>
          <div className="panel-buttons">
            <Button
              variant="outline"
              onClick={panel === "switchFailed" ? () => f.open("swap") : close}
            >
              {t(panel === "switchFailed" ? "retry" : "leave")}
            </Button>
          </div>
        </>
      )}
    </DesignLayer>
  );
}
