"use client";
import { useEffect, useRef, useState } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { Button, Input } from "@ai-live/ui";
import { ChevronRight, Search, Settings } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { PageState } from "../../shared/components/ui";
import { DesignChart } from "../../shared/components/design-chart";
import {
  DesignLayer,
  dismissLayer,
} from "../../shared/components/design-layer";
import { useScenario } from "../../shared/scenario/scenario-context";
import { AdminPageHeader } from "./admin-page-header";
import { accounts } from "./design-data";
import {IdentityLogin} from "./management-gate";
import {CustomersPage} from "./customers-page";
import {useAccess} from "../../shared/scenario/admin-access-store";
import {can} from "../../shared/scenario/admin-access-model";

function Customers() {
  const { sample, open, go } = useFrame(),
    t = useTranslations("design");
  const [query, setQuery] = useState(""),
    [status, setStatus] = useState("allStatus"),
    [filter, setFilter] = useState(false);
  const rows = accounts.filter(
    (x) =>
      x.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (status === "allStatus" || status === x.status),
  );
  return (
    <section className="admin-card admin-customers">
      <div className="card-title">
        <button onClick={() => go("customerList")}>
          <h2>{t("customerList")}</h2>
        </button>
        <small>{t(sample ? "threeOrgs" : "unconnected")}</small>
      </div>
      {sample ? (
        <>
          <div className="customer-filters">
            <label>
              <Search size={16} />
              <Input
                aria-label={t("searchCustomers")}
                placeholder={t("searchCustomers")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              className="status-filter"
              aria-haspopup="dialog"
              onClick={() => setFilter(true)}
            >
              {t(status)}
              <ChevronRight size={14} />
            </button>
            {filter && (
              <DesignLayer
                name="filter"
                title={t("filterCustomers")}
                variant="record"
                eyebrow={t("customerStatus")}
                icon={<Settings size={17} />}
                close={() => dismissLayer(() => setFilter(false))}
              >
                {["allStatus", "active", "trial"].map((k) => (
                  <Button
                    variant="outline"
                    key={k}
                    className="record-filter"
                    aria-pressed={k === status}
                    onClick={() => {
                      setStatus(k);
                      dismissLayer(() => setFilter(false));
                    }}
                  >
                    {t(k)}
                  </Button>
                ))}
              </DesignLayer>
            )}
          </div>
          <div className="customer-table scroll-area">
            <table>
              <thead>
                <tr>
                  {[
                    "orgName",
                    "serviceStatus",
                    "serviceMode",
                    "market",
                    "shopCount",
                  ].map((k) => (
                    <th key={k}>{t(k)}</th>
                  ))}
                  <th aria-label={t("sampleDetails")} />
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} onClick={() => open(a.id)}>
                    <td>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          open(a.id);
                        }}
                      >
                        {a.name}
                      </button>
                      <small>{t(a.industry)}</small>
                    </td>
                    <td>
                      <span className={`account-status ${a.status}`}>
                        {t(a.status)}
                      </span>
                    </td>
                    <td>{t(a.mode)}</td>
                    <td>{t(a.market)}</td>
                    <td>{a.shops}</td>
                    <td>
                      <ChevronRight size={16} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="admin-empty">{t("noResults")}</p>}
          </div>
        </>
      ) : (
        <div className="admin-empty">
          <b>{t("noList")}</b>
          <p>{t("noListNote")}</p>
        </div>
      )}
    </section>
  );
}
function Sessions() {
  const f = useFrame(),
    t = useTranslations("design");
  return (
    <section className="admin-card">
      <div className="card-title">
        <button onClick={() => f.go("sessions")}>
          <h2>{t("sessions")}</h2>
        </button>
      </div>
      {f.sample ? (
        accounts.map((a, i) => (
          <button
            className="session-row"
            key={a.id}
            onClick={() => f.open(a.session)}
          >
            <small>{t(i === 2 ? "awaitLive" : "liveBadge")}</small>
            <b>{t(a.session)}</b>
            <span>
              {a.note}
              {i < 2 ? " " + t("viewers") : ""}
            </span>
          </button>
        ))
      ) : (
        <p className="admin-empty">{t("noSessions")}</p>
      )}
    </section>
  );
}
function Reports() {
  const f = useFrame(),
    t = useTranslations("design");
  const trend = f.view !== "regions",
    regional = f.view !== "turnover";
  return (
    <>
      <div className="card-title report-title">
        <button onClick={() => f.go("reports")}>
          <h2>{t("reports")}</h2>
        </button>
        <small>{f.sample ? t("reportDate") : "UTC"}</small>
      </div>
      {f.sample ? (
        <div className="report-grid">
          {trend && (
            <section className="admin-card">
              <div className="card-title">
                <button onClick={() => f.go("turnover")}>
                  <h2>{t("turnover")}</h2>
                </button>
                <small>{t("weekUSD")}</small>
              </div>
              <div className="trend-total">
                <strong>$128,450</strong>
                <span>{t("lastWeek")}</span>
              </div>
              <DesignChart
                name={t("turnover")}
                heights={[49, 66, 57, 76, 67, 87, 100]}
                emphasis={1}
                labels={t("weekdays").split(",")}
              />
            </section>
          )}
          {regional && (
            <section className="admin-card region-card">
              <div className="card-title">
                <button onClick={() => f.go("regions")}>
                  <h2>{t("regions")}</h2>
                </button>
                <small>{t("totalUSD")}</small>
              </div>
              {(
                [
                  ["us", "$62,400", 48.6],
                  ["sea", "$41,280", 32.1],
                  ["eu", "$24,770", 19.3],
                ] as const
              ).map(([k, v, n]) => (
                <div key={k} className="region-row">
                  <div>
                    <b>{t(String(k))}</b>
                    <b>{v}</b>
                  </div>
                  <meter
                    value={Number(n)}
                    max={100}
                    aria-label={t(String(k))}
                  />
                  <small>{t("share", { n })}</small>
                </div>
              ))}
            </section>
          )}
        </div>
      ) : (
        <section className="admin-card admin-empty">{t("noReports")}</section>
      )}
    </>
  );
}
function Diagnostics() {
  const t = useTranslations("design"),
    { caseId } = useFrame();
  const [state, setState] = useState(
    caseId === "diag-fail" ? "failed" : "unchecked",
  );
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <section className="admin-card diagnostic">
      <h2>{t("service")}</h2>
      <p role="status">{t(state)}</p>
      <Button
        disabled={state === "checking"}
        onClick={() => {
          setState("checking");
          timer.current = setTimeout(() => setState("connected"), 580);
        }}
      >
        {t(state === "failed" ? "retry" : "check")}
      </Button>
    </section>
  );
}
export function AdminOverview() {
  const f = useFrame(),
    t = useTranslations("design"),
    { viewState, personaId } = useScenario();
  const data=useAccess();
  const home = f.view === "adminHome",
    login = f.view === "adminLogin";
  const crumb = home
    ? []
    : f.view === "customerList"
      ? ["business", "customerGroup"]
      : f.view === "sessions"
        ? ["business", "liveGroup"]
        : login || f.view === "diagnostics"
          ? ["tools"]
          : ["analytics", "analysisGroup"];
  if (viewState !== "normal") return <PageState state={viewState} layout={f.view === "adminHome" ? "overview" : "table"} />;
  if(login)return <IdentityLogin/>;
  if(!f.sample&&(f.view==="customerList" || (home&&!can(data,personaId,"roles")&&can(data,personaId,"customers"))))return <CustomersPage/>;
  return (
    <div
      className="admin-dashboard"
      data-design-node={f.sample ? "2985:353" : "3060:228"}
    >
      <AdminPageHeader title={t(f.view)} path={[...crumb, f.view]}>
        {f.sample && !login && <b>{t("sample")}</b>}
        <p>
          {t(
            login
              ? "platformLoginNote"
              : f.sample
                ? "demoScope"
                : "unconnected",
          )}
        </p>
        {!login && (
          <button onClick={() => f.setSample(!f.sample)}>
            {t(f.sample ? "exitSample" : "viewSample")}
          </button>
        )}
      </AdminPageHeader>
      <div
        className={`admin-data${!f.sample ? " unconnected" : ""}`}
        key={`${f.view}:${f.sample}`}
      >
        {home && (
          <section className="admin-metrics">
            {(
              [
                ["last7", "US$128,450", "lastWeek"],
                ["customerList", "3", "twoActive"],
                ["shops", "15", "threeChannels"],
                ["liveNow", "2", "oneLater"],
              ] as const
            ).map(([k, v, n], i) => (
              <div key={k}>
                <h2>{t(k)}</h2>
                <strong>{f.sample ? v : "—"}</strong>
                <small>{t(f.sample ? n : i ? "current" : "historical")}</small>
                {!f.sample && !i && (
                  <small className="mobile-only">{t("dataNone")}</small>
                )}
              </div>
            ))}
          </section>
        )}
        {home ? (
          <div className="admin-primary">
            <Customers />
            <Sessions />
          </div>
        ) : f.view === "customerList" ? (
          <Customers />
        ) : f.view === "sessions" ? (
          <Sessions />
        ) : null}
        {(home || ["reports", "turnover", "regions"].includes(f.view)) && (
          <Reports />
        )}
        {f.view === "diagnostics" && <Diagnostics />}
        {login && (
          <section className="admin-card diagnostic">
            <h2>{t("platformLogin")}</h2>
            <p>{t("platformLoginNote")}</p>
            <Button variant="outline" onClick={() => f.go("adminHome")}>
              {t("adminBack")}
            </Button>
          </section>
        )}
      </div>
    </div>
  );
}
