"use client";
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { LOCALE_DEFINITIONS } from "@ai-live/i18n";
import {
  AudioLines,
  Building2,
  CircleUserRound,
  BarChart3,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Database,
  Folder,
  Languages,
  LayoutDashboard,
  Menu,
  Monitor,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  BookOpenCheck,
  Sun,
  Users,
} from "lucide-react";
import { ScenarioProvider, useScenario } from "../scenario/scenario-context";
import {
  preferenceScope,
  PreferenceScope,
  useDemoPreferences,
} from "../../components/providers";
import type { DemoApp } from "../data/demo-types";
import { workspaceDirectory } from "../data/workspace-directory";
import { DesignBrand } from "./design-brand";
import { AdminNavEntry } from "./admin-nav-entry";
import { DesignLayer, dismissLayer } from "./design-layer";
import {
  adminPages,
  samplePages,
  clearDemoSession,
  demoAccount,
  demoSignedOut,
  FrameContext,
  sessionWorkspace,
  stored,
  store,
  useFrame,
  webPages,
  webNavigation,
  type Prefs,
} from "./frame-context";
import { FramePanels } from "./frame-panels";
import { useChangeLocale } from "./language-theme";
import { ScenarioPanel } from "./scenario-panel";
import { Toast } from "./ui";
import { BrandLoading } from "./loading-feedback";
import {
  activePerson,
  adminIdentities,
  platform,
  staffOrgAccess,
} from "../scenario/admin-access-model";
import {
  ManagedBanner,
  ManagedWorkspace,
  useManagedSpaces,
} from "../../modules/web/managed-workspace";
import { useAccess } from "../scenario/admin-access-store";
import { people } from "../scenario/organization-model";
import { ManagementGate } from "../../modules/admin/management-gate";
import { adminHomeView } from "../../modules/admin/shell-entry";
import { keepFieldsForLocale } from "../../modules/admin/locale-state";
import { adminRoutes, planned } from "../../modules/admin/navigation";
import { adminLoginTarget } from "../../modules/admin/shell-entry";
import { VoiceUnread } from "../../modules/voices/notices";
import { useTrainingClock } from "../../modules/voices/store";

const webMainIcons = [
  LayoutDashboard,
  Folder,
  LayoutDashboard,
  BarChart3,
] as const;
const webResourceIcons = [Folder, Users, Database] as const;

const listenBrowserStorage = (fn: () => void) => {
  window.addEventListener("storage", fn);
  window.addEventListener("demo-session", fn);
  window.addEventListener("demo-workspace", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("demo-session", fn);
    window.removeEventListener("demo-workspace", fn);
  };
};
function Navigation({
  collapsed,
  toggle,
  closeMenu,
}: {
  collapsed: boolean;
  toggle: () => void;
  closeMenu?: () => void;
}) {
  const { app, view, space, go, open, sample, caseId, orgLabel, managed } =
    useFrame();
  const access = useAccess(),
    { personaId } = useScenario(),
    person = activePerson(access, personaId);
  const routes = adminRoutes(access, personaId),
    has = (key: string) => routes.includes(key);
  const customers = ["customerList", "customer-groups", "agencies"].filter(has);
  const assets = [
    "publicVoices",
    "voice-review",
    "publicAnchors",
    "cloneReview",
    "templates",
  ].filter(has);
  const safety = ["words", "comments", "bans"].filter(has);
  const team = ["staff", "roles", "audit"].filter(has);
  const t = useTranslations("design");
  const m = useTranslations("management");
  const identities =
    app === "admin" ? adminIdentities(access, personaId) : [];
  const multiIdentity = identities.length > 1;
  const activeRole = person
    ? access.roles.find((r) => r.id === person.role && r.org === person.org)
    : undefined;
  const roleLabel = activeRole
    ? activeRole.custom
      ? activeRole.label
      : m(activeRole.label)
    : "";
  // 只替换试排场景的侧栏文字，不改页面名称、菜单去向或权限。
  const hasCustomerParam = useSearchParams().has("customer");
  const longNames = app === "admin" && caseId === "nav-long";
  const voicePage = ["voice-review","publicVoices","voice-settings","publicAnchors","cloneReview"].includes(view);
  const [groups, setGroups] = useState<Record<string, boolean>>({
    systemMenu: view === "voice-settings",
    analytics: ["turnover", "reports", "regions"].includes(view),
    analysisGroup: true,
    commercial: true,
    assetMenu: assets.includes(view),
    safety: safety.includes(view),
    business: true,
    customerGroup: !voicePage,
    digitalAssets: true,
    resourceGroup: true,
    workspaceSettings: !!managed || ["organization", "word-rules"].includes(view),
    manageUsers: !voicePage,
  });
  const group = (id: string) =>
    setGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  const item = (id: string, Icon = ChevronRight, level = 0) => {
    const assignedList = id === "customerList" && view === "customers";
    const label =
      managed && id === "overview"
        ? t("workspaceTitle")
        : t(
            longNames && id === "adminHome"
              ? "reviewLongMenu"
              : id === "agencies" && person?.org !== platform
                ? "myAccess"
                : id === "staff" && person?.org !== platform
                  ? "team"
                  : id,
          );
    const onClick =
      assignedList && !hasCustomerParam
        ? closeMenu
        : () =>
            go(
              id === "adminHome"
                ? "overviewAdmin"
                : id === "customerList" && !sample
                  ? "customers"
                  : id,
            );
    const current = view === id || assignedList ? "page" : undefined;
    if (app === "admin")
      return (
        <AdminNavEntry
          key={id}
          className={`nav-row level-${level}`}
          label={label}
          collapsed={collapsed}
          leading={
            level === 2 ? <span className="nav-dot" /> : <Icon size={16} />
          }
          onClick={onClick}
          aria-current={current}
        />
      );
    return (
      <button
        key={id}
        className={`nav-row level-${level}`}
        onClick={onClick}
        aria-current={current}
        title={label}
      >
        <Icon size={16} />
        <span>{label}</span>
      </button>
    );
  };
  const activeGroup = (id: string) => {
    if (id === "business")
      return (
        view === "customers" ||
        customers.includes(view) ||
        assets.includes(view) ||
        safety.includes(view) ||
        view === "liveOps"
      );
    if (id === "commercial") return view === "resources";
    if (id === "manageUsers") return team.includes(view);
    if (id === "systemMenu") return view === "voice-settings";
    return false;
  };
  const toggleGroup = (id: string, Icon = Folder, level = 0) => (
    <AdminNavEntry
      className={`nav-row group-row level-${level}${collapsed && level === 0 && activeGroup(id) ? " is-active-group" : ""}`}
      label={t(longNames && id === "tools" ? "reviewMediumGroup" : id)}
      collapsed={collapsed}
      leading={level === 0 && <Icon size={16} />}
      trailing={
        groups[id] ? <ChevronDown size={14} /> : <ChevronRight size={14} />
      }
      aria-expanded={!!groups[id]}
      onClick={() => {
        if (collapsed) {
          toggle();
          setGroups((prev) => ({ ...prev, [id]: true }));
        } else group(id);
      }}
    />
  );
  return (
    <div className={`nav-body ${app}-nav${collapsed ? " is-collapsed" : ""}`}>
      {app === "web" ? (
        <>
          <button
            className="brand-home"
            aria-label={t("overview")}
            onClick={() => go("overview")}
          >
            <DesignBrand />
          </button>
          <button className="work-switch" onClick={() => open("swap")}>
            <span>
              <small>{t("workspace")}</small>
              <b>{space || t("noSpace")}</b>
            </span>
            <ChevronDown size={16} />
          </button>
          <div className="nav-scroll scroll-area" data-scroll-area="navigation">
            <nav>
              {managed ? (
                <>
                  {item("overview", LayoutDashboard)}
                  {item("avatars", CircleUserRound)}
                  {item("voices", AudioLines)}
                  <button className="nav-section" onClick={() => group("workspaceSettings")} aria-expanded={groups.workspaceSettings}>
                    {t("workspaceSettings")}<ChevronDown size={14} />
                  </button>
                  {groups.workspaceSettings && <>{item("organization", Users)}{item("word-rules", BookOpenCheck)}</>}
                </>
              ) : (
                <>
                  <button
                    className="nav-section asset-section"
                    onClick={() => group("digitalAssets")}
                    aria-expanded={groups.digitalAssets}
                  >
                    {t("digitalAssets")}
                    <ChevronDown size={14} />
                  </button>
                  {groups.digitalAssets && (
                    <>
                      {item("avatars", CircleUserRound)}
                      {item("voices", AudioLines)}
                    </>
                  )}
                  <h3>{t("mainGroup")}</h3>
                  {webNavigation.main.map((id, i) => item(id, webMainIcons[i]))}
                  <button
                    className="nav-section"
                    onClick={() => group("resourceGroup")}
                    aria-expanded={groups.resourceGroup}
                  >
                    {t("resourceGroup")}
                    <ChevronDown size={14} />
                  </button>
                  {groups.resourceGroup &&
                    webNavigation.resources.map((id, i) =>
                      item(id, webResourceIcons[i]),
                    )}
                  <button
                    className="nav-section"
                    onClick={() => group("workspaceSettings")}
                    aria-expanded={groups.workspaceSettings}
                  >
                    {t("workspaceSettings")}
                    <ChevronDown size={14} />
                  </button>
                  {groups.workspaceSettings && <>{item("organization", Users)}{item("word-rules", BookOpenCheck)}</>}
                </>
              )}
            </nav>
          </div>
          <div className="nav-foot">
            {!managed && (
              <div className="plan-box">
                <b>{t("plan")}</b>
                <small>{t("soon")}</small>
                <button onClick={() => open("plan")}>{t("managePlan")}</button>
              </div>
            )}
            <button className="nav-row" onClick={() => open("helpMenu")}>
              <Settings size={16} />
              {t("helpMenu")}
            </button>
          </div>
        </>
      ) : (
        <>
          <AdminNavEntry
            className={`ops-badge ${multiIdentity ? "is-switchable" : "is-static"}`}
            label={longNames ? t("reviewLongName") : orgLabel}
            detail={roleLabel}
            collapsed={collapsed}
            leading={<Building2 size={20} />}
            trailing={
              multiIdentity && !collapsed ? (
                <ChevronsUpDown size={15} className="ops-caret" />
              ) : undefined
            }
            disabled={!multiIdentity}
            title={
              multiIdentity ? t("adminSwap") : t("singleIdentityHint")
            }
            onClick={multiIdentity ? () => open("adminSwap") : undefined}
          />
          <div className="nav-scroll scroll-area" data-scroll-area="navigation">
            <nav>
              {(sample || has("adminHome")) &&
                item("adminHome", LayoutDashboard)}
              {sample ? (
                <>
                  {[
                    "customerList",
                    "sessions",
                    "reports",
                    "turnover",
                    "regions",
                  ].map((key) => item(key, BarChart3))}
                </>
              ) : (
                <>
                  {(customers.length + assets.length + safety.length > 0 ||
                    has("liveOps")) &&
                    toggleGroup("business")}
                  {groups.business && !collapsed && (
                    <div className="admin-subnav">
                      {!!customers.length &&
                        toggleGroup("customerGroup", Folder, 1)}
                      {groups.customerGroup &&
                        customers.map((key) => item(key, Folder, 2))}
                      {!!assets.length && toggleGroup("assetMenu", Folder, 1)}
                      {groups.assetMenu &&
                        assets.map((key) => item(key, Folder, 2))}
                      {!!safety.length && toggleGroup("safety", Folder, 1)}
                      {groups.safety &&
                        safety.map((key) => item(key, Folder, 2))}
                      {has("liveOps") && item("liveOps", BarChart3, 1)}
                    </div>
                  )}
                  {has("resources") && toggleGroup("commercial", Database)}
                  {has("resources") && groups.commercial && !collapsed && (
                    <div className="admin-subnav">
                      {item("resources", Folder, 2)}
                    </div>
                  )}
                  {!!team.length && toggleGroup("manageUsers", Users)}
                  {!!team.length && groups.manageUsers && !collapsed && (
                    <div className="admin-subnav">
                      {team.map((k) => item(k, Folder, 2))}
                    </div>
                  )}
                  {has("voice-settings") && toggleGroup("systemMenu", Settings)}
                  {has("voice-settings") && groups.systemMenu && !collapsed && (
                    <div className="admin-subnav">
                      {item("voice-settings", Folder, 2)}
                    </div>
                  )}
                </>
              )}
            </nav>
          </div>
          <div className="nav-foot">
            <AdminNavEntry
              className="nav-row collapse-nav"
              label={t(collapsed ? "expand" : "collapse")}
              collapsed={collapsed}
              leading={
                collapsed ? (
                  <ChevronRight size={16} />
                ) : (
                  <ChevronLeft size={16} />
                )
              }
              onClick={toggle}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Toolbar({ mobileNav }: { mobileNav: () => void }) {
  const { app, view, prefs, profileName, open, go, save, managed } = useFrame();
  const t = useTranslations("design"),
    root = useTranslations(),
    locale = useLocale();
  const currentLang = LOCALE_DEFINITIONS.find(
    (x) => x.code === locale,
  )?.nativeName;
  const admin = app === "admin";
  return (
    <header className={`frame-toolbar ${app}-bar`}>
      <button
        className="mobile-only icon-control"
        onClick={mobileNav}
        aria-label={t("menu")}
      >
        <Menu size={18} />
      </button>
      {admin ? (
        <button className="admin-brand" onClick={() => go("adminHome")}>
          <DesignBrand icon />
          <b>AI Live</b>
          <small>{t("admin")}</small>
        </button>
      ) : (
        <>
          <span className="desktop-only top-crumb">
            {t("space")}　/　
            {["voices", "avatars"].includes(view) && (
              <>{t("digitalAssets")}　/　</>
            )}
            {managed && view === "overview"
              ? t("workspaceTitle")
              : t.has(view)
                ? t(view)
                : root(`nav.${view}`)}
          </span>
          <button
            className="mobile-only"
            onClick={() => go("overview")}
            aria-label={t("overview")}
          >
            <DesignBrand />
          </button>
        </>
      )}
      <div className="bar-actions">
        <button
          className="bar-action search-trigger"
          aria-label={t("globalSearch")}
          onClick={() => open("globalSearch")}
        >
          <Search size={admin ? 16 : 19} />
          <span>{t(admin ? "globalSearch" : "search")}</span>
          {admin && <kbd>⌘ K</kbd>}
        </button>
        <button
          aria-label={root("language.switch")}
          className="bar-action languages desktop-only"
          onClick={() => open("language")}
        >
          <Languages size={16} />
          {locale === "zh-CN" ? t("zhLabel") : currentLang}
          {admin && <ChevronDown size={12} />}
        </button>
        {admin ? (
          <div className="theme-options desktop-only">
            {(["light", "dark", "system"] as const).map((v, i) => {
              const Icon = [Sun, Moon, Monitor][i] ?? Monitor;
              return (
                <button
                  key={v}
                  title={t(v)}
                  aria-label={t(v)}
                  aria-pressed={prefs.theme === v}
                  onClick={() => save({ ...prefs, theme: v })}
                >
                  <Icon size={16} />
                </button>
              );
            })}
          </div>
        ) : (
          <button
            className="bar-action desktop-only"
            onClick={() => open("appearance")}
          >
            <Sun size={16} />
            {t("appearance")}
          </button>
        )}
        <button
          className="bar-action"
          aria-label={t("notice")}
          onClick={() => open("notice")}
        >
          <span className="voice-bell">
            <Bell size={admin ? 19 : 16} />
            {!admin && <VoiceUnread />}
          </span>
          {!admin && <span>{t("notice")}</span>}
        </button>
        <button
          className="bar-action avatar-trigger"
          aria-label={t("account")}
          onClick={() => open("account")}
        >
          <b className="avatar">
            {admin ? (
              <>
                <span className="desktop-only">{profileName[0]}</span>
                <Users className="mobile-only" size={18} />
              </>
            ) : (
              profileName[0]
            )}
          </b>
          {!admin && (
            <span>
              {profileName}
              <ChevronDown size={13} />
            </span>
          )}
        </button>
      </div>
    </header>
  );
}

type WorkspaceIdentity = { name: string; email: string };

function Workspace({
  app,
  children,
  identity,
}: {
  app: DemoApp;
  children: ReactNode;
  identity?: WorkspaceIdentity;
}) {
  useTrainingClock();
  const q = useSearchParams(),
    path = usePathname(),
    locale = useLocale(),
    router = useRouter(),
    changeLocale = useChangeLocale(),
    { prefs, savePrefs } = useDemoPreferences(),
    t = useTranslations("design");
  const { personaId, notify, viewState } = useScenario();
  const access = useAccess(),
    actor = activePerson(access, personaId);
  const route = path.replace(/\/$/, "").split("/").pop()!;
  const root = route === app;
  const allowed = app === "admin" ? adminPages : webPages;
  const requested = q.get("view");
  const view = root
    ? requested && allowed.some((v) => v === requested)
      ? requested
      : requested
        ? "missingPage"
        : app === "admin"
          ? "adminHome"
          : "overview"
    : route === "login"
      ? "adminLogin"
      : route;
  const [panel, setPanel] = useState<string | null>(() =>
      initialPanel(q.get("panel")),
    ),
    [collapsed, setCollapsed] = useState(false),
    [anchor, setAnchor] = useState<DOMRect | null>(null);
  const initialFocus = useRef<HTMLElement | null>(null);
  const lastPage = useRef<string | null>(null);
  const id = identity?.email ?? (app === "web" ? demoAccount() : personaId);
  const sk = `demo.web.workspace.${id}`;
  const requestedCase = q.get("case") ?? "";
  const workspaceScope =
    app === "web" && view === "organization" ? "organization" : "general";
  const sessionGrant = useSyncExternalStore(
    listenBrowserStorage,
    () => sessionWorkspace(id),
    () => null,
  );
  // The standalone review opens in the seeded C-001 member workspace.
  const operator =
    q.get("operator") ??
    (app === "web" &&
    ["voices","avatars","word-rules"].includes(view) &&
    demoAccount() === "mei@example.com" &&
    !q.has("workspace")
      ? "platform-operator-a"
      : null);
  const account = operator
    ? (access.people.find((p) => p.id === operator)?.email ?? "")
    : demoAccount();
  const { choices, spaces } = useManagedSpaces(
    access,
    app === "web" ? account : "",
  );
  const managed =
    app === "web" &&
    (!!operator ||
      q.has("workspace") ||
      !!choices.length ||
      access.blocked.includes(account) ||
      access.people.some((p) => p.email === account));
  const selected = q.has("workspace")
    ? choices.find(
        (x) =>
          x.customer.id === q.get("workspace") && x.source === q.get("source"),
      )
    : choices[0];
  const workspaces = managed
    ? spaces
    : app === "web" && requestedCase !== "no-workspace"
      ? workspaceDirectory(id, sessionGrant, workspaceScope)
      : [];
  const rememberedSpace = useSyncExternalStore(
    listenBrowserStorage,
    () => stored(sk),
    () => null,
  );
  const space = managed
    ? (selected?.customer.name ?? "")
    : (workspaces.find((entry) => entry.name === rememberedSpace)?.name ??
      workspaces[0]?.name ??
      "");
  const settingsFault = useRef("");
  const save = (p: Prefs) => {
    if (
      q.get("case") === "apply-fail" &&
      settingsFault.current !== "apply-fail"
    ) {
      settingsFault.current = "apply-fail";
      notify(t("applyFailed"));
      return false;
    }
    const ok = savePrefs(p, q.get("case") !== "local-only");
    if (p.lang !== locale) {
      if (app === "admin") keepFieldsForLocale(p.lang);
      changeLocale(p.lang);
    }
    if (!ok) notify(t("localOnly"));
    return ok;
  };
  const open = useCallback((id: string) => {
    const el = document.activeElement as HTMLElement | null;
    if (!document.querySelector("dialog[open]")) {
      initialFocus.current = el;
      setAnchor(el?.getBoundingClientRect() ?? null);
    }
    setPanel(id);
  }, []);
  const close = () =>
    dismissLayer(() => {
      setPanel(null);
      requestAnimationFrame(
        () =>
          initialFocus.current?.isConnected &&
          initialFocus.current.focus({ preventScroll: true }),
      );
    });
  const landing = app === "admin" ? adminHomeView(access, personaId) : null;
  const canOpenSample =
    adminRoutes(access, personaId).includes("adminHome") &&
    !!landing &&
    viewState === "normal" &&
    view !== "adminLogin" &&
    view !== "missingPage" &&
    !["session", "forbidden"].includes(requestedCase);
  // 示例只使用这几页的固定数据，不放宽人员、角色、客户分工等管理页的判断。
  const sample =
    canOpenSample &&
    root &&
    q.get("sample") === "1" &&
    samplePages.some((id) => id === view);
  const caseId =
    app === "web" &&
    !managed &&
    !workspaces.length &&
    requestedCase !== "session"
      ? "no-workspace"
      : requestedCase;
  const push = (url: string) => {
    const move = () => {
      setPanel(null);
      router.push(url, { scroll: true });
    };
    if (
      window.dispatchEvent(
        new CustomEvent("demo-leave", { cancelable: true, detail: move }),
      )
    )
      move();
  };
  const go = (
    id: string,
    extra?: { org?: string; customer?: string; ruleId?: string; tab?: string },
  ) => {
    if (app === "admin" && id === "adminHome" && !sample)
      id = landing ?? "adminLogin";
    if (id === "overviewAdmin") id = "adminHome";
    if (app === "admin" && id === "customerList" && !sample) id = "customers";
    if (id === "previous") {
      if (lastPage.current) {
        push(lastPage.current);
        lastPage.current = null;
      } else {
        push(`/${locale}/${app}/`);
      }
      return;
    }
    if (
      [
        "settings",
        "helpMenu",
        "account",
        "globalSearch",
        "help",
        "swap",
      ].includes(id)
    ) {
      open(id);
      return;
    }
    const params = new URLSearchParams();
    if (app === "admin") params.set("as", personaId);
    if (managed) {
      if (operator) params.set("operator", operator);
      for (const k of ["source", "workspace"])
        if (q.get(k)) params.set(k, q.get(k)!);
    }
    if (extra?.org) params.set("org", extra.org);
    if (extra?.customer) params.set("customer", extra.customer);
    if (extra?.ruleId) params.set("ruleId",extra.ruleId);
    if (extra?.tab) params.set("tab", extra.tab);
    if (sample && samplePages.some((page) => page === id))
      params.set("sample", "1");
    if (q.has("presentation")) params.set("presentation", "1");
    if (caseId) params.set("case", caseId);
    const newRoute =
      (app === "web" &&
        ["organization", "login", "live", "avatars", "voices", "word-rules"].includes(id)) ||
      (app === "admin" &&
        [
          "voice-review",
          "words", "comments", "bans",
          "publicVoices",
          "voice-settings",
          "publicAnchors",
          "cloneReview",
          "templates",
          "customers",
          "customer-groups",
          "staff",
          "agencies",
          "roles",
          "resources",
          "audit",
        ].includes(id))
        ? `/${id}`
        : app === "admin" && id === "adminLogin"
          ? "/login"
          : "";
    if (app === "web" && !newRoute && id !== "overview")
      lastPage.current = path + (q.size ? "?" + q.toString() : "");
    if (!newRoute && id !== "overview" && (id !== "adminHome" || !sample))
      params.set("view", id);
    push(
      `/${locale}/${app}${newRoute}/${params.size ? "?" + params.toString() : ""}`,
    );
  };
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (document.querySelector("dialog[open]")) return;
      const edit =
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          /INPUT|SELECT|TEXTAREA/.test(e.target.tagName));
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        open("globalSearch");
      } else if (!edit && e.shiftKey && (e.key === "?" || e.code === "Slash")) {
        e.preventDefault();
        open("keys");
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [open]);
  const setSample = (on: boolean) => {
    if (!canOpenSample || !landing) return;
    const params = new URLSearchParams({ as: personaId });
    if (q.has("presentation")) params.set("presentation", "1");
    if (on) params.set("sample", "1");
    const destination = !on ? `${landing}/` : "";
    push(`/${locale}/admin/${destination}?${params}`);
  };
  return (
    <FrameContext.Provider
      value={{
        app,
        view,
        sample,
        canOpenSample,
        space,
        workspaces,
        managed,
        selection: selected
          ? selected.source + ":" + selected.customer.id
          : space,
        profileEmail: managed
          ? account
          : (identity?.email ?? (app === "web" ? demoAccount() : "")),
        orgLabel:
          app === "admin" && actor?.org === platform
            ? t("platformConsole")
            : (access.agencies.find((a) => a.id === actor?.org)?.name ?? "—"),
        profileName: managed
          ? ((selected?.source === "member"
              ? selected.customer.members.find((x) => x.email === account)?.name
              : access.people.find((x) => x.email === account)?.name) ?? "—")
          : (identity?.name ??
            (app === "admin"
              ? (access.people.find((p) => p.id === id)?.name ?? t("ops"))
              : id === "mei@example.com"
                ? t("profileName")
                : (id.split("@")[0] ?? id))),
        prefs,
        open,
        go,
        setSample,
        setSpace(s) {
          if (managed) {
            const choice = choices.find(
              (x) => x.source + ":" + x.customer.id === s,
            );
            if (!choice) return;
            const params = new URLSearchParams({
              source: choice.source,
              workspace: choice.customer.id,
            });
            if (operator) params.set("operator", operator);
            if (q.has("presentation")) params.set("presentation", "1");
            router.push(
              "/" +
                locale +
                (["voices","avatars","word-rules"].includes(view) ? "/web/"+view+"/?" : "/web/?") +
                params,
            );
            return;
          }
          if (!workspaces.some((entry) => entry.name === s)) return;
          store(sk, s);
          window.dispatchEvent(new Event("demo-workspace"));
        },
        save,
        caseId,
      }}
    >
      <div
        className={`workspace-frame ${app}-frame${collapsed ? " compact-nav" : ""}`}
      >
        <a className="skip-content" href="#frame-main">
          {t("skip")}
        </a>
        {managed && selected && selected.source !== "member" ? (
          <div className="mc-sticky">
            <Toolbar mobileNav={() => open("nav")} />
            <ManagedBanner choice={selected} />
          </div>
        ) : (
          <Toolbar mobileNav={() => open("nav")} />
        )}
        <aside className="frame-nav">
          <Navigation
            collapsed={collapsed}
            toggle={() => setCollapsed(!collapsed)}
          />
        </aside>
        <main id="frame-main" tabIndex={-1} className="frame-main">
          {app === "web" && (
            <div className="mobile-space">
              <button onClick={() => open("swap")}>
                {space || t("noSpace")}
                <ChevronDown size={16} />
              </button>
              <small>{t.has(view) ? t(view) : t("space")}</small>
            </div>
          )}
          {["forbidden", "session", "no-workspace"].includes(caseId) ||
          view === "missingPage" ? (
            <div className="planned-page frame-recovery">
              <h1>
                {t(
                  caseId === "no-workspace"
                    ? "noSpace"
                    : view === "missingPage"
                      ? "missingPage"
                      : caseId,
                )}
              </h1>
              <p>
                {t(
                  caseId === "session"
                    ? "sessionNote"
                    : view === "missingPage"
                      ? "missingNote"
                      : caseId === "forbidden"
                        ? "forbiddenNote"
                        : "noSpaceNote",
                )}
              </p>
              <div className="panel-buttons">
                <button
                  onClick={() => {
                    if (app === "admin") {
                      const params = new URLSearchParams({ as: personaId });
                      if (caseId === "session") {
                        params.set("returnView", view);
                        for (const key of ["org", "customer"])
                          if (q.get(key)) params.set(key, q.get(key)!);
                        push(`/${locale}/admin/login/?${params}`);
                      } else push(`/${locale}/admin/?${params}`);
                      return;
                    }
                    if (app === "web" && caseId === "session")
                      clearDemoSession();
                    push(
                      `/${locale}/${app}/${caseId === "session" ? "login/" : ""}`,
                    );
                  }}
                >
                  {t(
                    caseId === "session"
                      ? "login"
                      : caseId === "no-workspace"
                        ? "recheck"
                        : app === "admin"
                          ? "adminHome"
                          : "overview",
                  )}
                </button>
                {caseId === "forbidden" && app === "web" && (
                  <button onClick={() => open("swap")}>{t("swap")}</button>
                )}
                {caseId === "no-workspace" && (
                  <button onClick={() => open("logout")}>{t("logout")}</button>
                )}
              </div>
            </div>
          ) : app === "admin" &&
            !sample &&
            view !== "adminLogin" &&
            (!actor ||
              (view === "staff"
                ? !staffOrgAccess(access, personaId, q.get("org") ?? actor.org)
                : !adminRoutes(access, personaId).includes(
                    view === "customers" ? "customerList" : view,
                  ))) ? (
            <ManagementGate />
          ) : managed && (!["voices","avatars","word-rules"].includes(view) || !selected) ? (
            <ManagedWorkspace
              key={selected?.source + ":" + selected?.customer.id + ":" + view}
              choice={selected}
              email={account}
            />
          ) : app === "admin" && Object.hasOwn(planned, view) ? (
            <div className="planned-page">
              <h1>{t(view)}</h1>
              <p>{t("later")}</p>
            </div>
          ) : (
            children
          )}
        </main>
        {panel === "nav" ? (
          <DesignLayer kind="nav" title={t("menu")} close={close}>
            <Navigation collapsed={false} toggle={close} closeMenu={close} />
          </DesignLayer>
        ) : (
          panel && (
            <FramePanels
              key={`${panel === "settings" || panel === "saveFail" ? "preferences" : panel}`}
              panel={panel}
              anchor={anchor}
              close={close}
            />
          )
        )}
      </div>
    </FrameContext.Provider>
  );
}
function initialPanel(p: string | null) {
  return p &&
    [
      "notice",
      "settings",
      "help",
      "swap",
      "globalSearch",
      "account",
      "logout",
      "language",
      "appearance",
      "forbidden",
      "session",
      "saveFail",
      "switchFailed",
      "keys",
    ].includes(p)
    ? p
    : null;
}
const listenSession = (fn: () => void) => {
  window.addEventListener("demo-session", fn);
  window.addEventListener("pageshow", fn);
  window.addEventListener("popstate", fn);
  return () => {
    window.removeEventListener("demo-session", fn);
    window.removeEventListener("pageshow", fn);
    window.removeEventListener("popstate", fn);
  };
};
function Shell({ app, children }: { app: DemoApp; children: ReactNode }) {
  const q = useSearchParams(),
    path = usePathname(),
    t = useTranslations();
  const { scenario, resetKey, personaId } = useScenario();
  const [review, setReview] = useState(false);
  const isLogin = path.replace(/\/$/, "").endsWith("/login");
  const router = useRouter(),
    locale = useLocale();
  const hydrated = useSyncExternalStore(
    listenSession,
    () => true,
    () => false,
  );
  const signedOut = useSyncExternalStore(
    listenSession,
    demoSignedOut,
    () => false,
  );
  const blocked = app === "web" && !isLogin && signedOut;
  useEffect(() => {
    if (blocked) router.replace(`/${locale}/web/login/`);
  }, [blocked, locale, router]);
  const isOrganization = path.replace(/\/$/, "").endsWith("/web/organization");
  const workspaceIdentity =
    app === "web" && !q.has("workspace") && isOrganization
      ? people[personaId]
      : undefined;
  const board = isLogin ? q.get("board") : null;
  const scope = preferenceScope(
    app,
    path,
    board,
    q.get("operator") ??
      workspaceIdentity?.email ??
      (app === "web" ? demoAccount() : personaId),
  );
  const access = useAccess();
  const landing = app === "admin" ? adminHomeView(access, personaId) : null;
  const routeHome =
    app === "admin" &&
    path.replace(/\/$/, "").endsWith("/admin") &&
    !q.has("view") &&
    !q.has("case") &&
    !(landing && q.get("sample") === "1");
  useEffect(() => {
    if (!routeHome || review) return;
    const params = new URLSearchParams(q.toString());
    params.set("as", personaId);
    params.delete("view");
    params.delete("sample");
    router.replace(
      adminLoginTarget(access, personaId, locale, params) ??
        `/${locale}/admin/login/?${params}`,
    );
  }, [routeHome, review, q, personaId, router, locale, landing, access]);
  useEffect(() => {
    if (app !== "admin") return;
    const key = isLogin
      ? "adminLogin"
      : (q.get("view") ?? path.split("/").filter(Boolean).pop() ?? "adminHome");
    const page =
      key === "customers"
        ? "customerList"
        : key === "admin"
          ? "adminHome"
          : key;
    document.title =
      (t.has("design." + page) ? t("design." + page) : t("design.admin")) +
      " - " +
      t("management.consoleTitle");
  }, [app, isLogin, path, q, t]);
  const loading =
    !hydrated ||
    (routeHome && !review) ||
    blocked ||
    q.get("case") === "boot-preview";
  return (
    <PreferenceScope
      key={scope.preferenceKey ?? board}
      {...scope}
      defaultZone={app === "web" ? "Singapore" : "UTC"}
    >
      {loading ? (
        <BrandLoading />
      ) : (
        <>
          <div
            key={`${resetKey}:${scenario.id}:${isOrganization ? "organization" : personaId}:${q.get("panel") ?? ""}`}
          >
            {isLogin ? (
              children
            ) : (
              <Workspace app={app} identity={workspaceIdentity}>
                {children}
              </Workspace>
            )}
          </div>
          {q.get("presentation") !== "1" && (
            <button
              className="review-launch"
              data-page-end={
                path.endsWith("/admin/customers") ||
                path.endsWith("/admin/customers/") ||
                undefined
              }
              aria-label={t("demo.scenario")}
              title={t("demo.scenarioTitle")}
              onClick={() => setReview(true)}
            >
              <SlidersHorizontal size={13} />
              {t("demo.scenario")}
            </button>
          )}
          <ScenarioPanel
            app={app}
            open={review}
            onClose={(after) =>
              dismissLayer(() => {
                setReview(false);
                after?.();
              })
            }
          />
          <Toast />
        </>
      )}
    </PreferenceScope>
  );
}
export function DemoShell({
  app,
  children,
}: {
  app: DemoApp;
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<BrandLoading />}>
      <ScenarioProvider app={app}>
        <Shell app={app}>{children}</Shell>
      </ScenarioProvider>
    </Suspense>
  );
}
