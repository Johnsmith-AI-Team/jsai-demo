"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useId, useState } from "react";
import {
  SlidersHorizontal,
  SearchX,
  Building2,
  CircleCheck,
  Timer,
  Mail,
  CircleDashed,
  Hourglass,
  CirclePause,
  X,
} from "lucide-react";
import { useLocaleState } from "./locale-state";
import { useLocale } from "@ai-live/i18n/react";

import { Input } from "@ai-live/ui";
import {
  customerMarkets,
  customers as samples,
} from "../../shared/data/fixtures";
import {
  agencyOn,
  can,
  platform,
  type Profile,
  type CustomerAccount,
} from "../../shared/scenario/admin-access-model";
import { service, serviceStates } from "../../shared/scenario/entitlements";
import { SearchField, useManagement } from "./management-ui";
import { Checks, Filter, MotionRail, options } from "./controls";

export const blankProfile: Profile = {
  name: "",
  country: "",
  countries: [],
  lang: "",
  langs: [],
  zone: "UTC",
  industry: "",
  currency: "",
  note: "",
};
const unique = (i: 0 | 1 | 2 | 3) => [
  ...new Set<string>(customerMarkets.map((row) => row[i])),
];
export function useMarketName() {
  const locale = useLocale();
  const names = new Intl.DisplayNames(locale, { type: "region" });
  return (code: string) => /^[A-Z]{2}$/.test(code) ? names.of(code) ?? code : code;
}

export function ProfileFields({
  profile: v,
  set,
  groups,
  setGroups,
  email,
  setEmail,
  agency,
  setAgency,
}: {
  profile: Profile;
  set: (v: Profile) => void;
  groups: string[];
  setGroups: (g: string[]) => void;
  email?: string;
  setEmail?: (v: string) => void;
  agency?: string;
  setAgency?: (v: string) => void;
}) {
  const { m, t, data, person, id } = useManagement(),
    locale = useLocale(),
    internal = person?.org === platform;
  const lang = new Intl.DisplayNames([locale], { type: "language" });
  const marketName = useMarketName();
  const selectedCountries = v.countries ?? (v.country ? [v.country] : []);
  const selectedLangs = v.langs ?? (v.lang ? [v.lang] : []);
  const field = (k: "name" | "zone" | "industry" | "currency" | "note") => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) =>
      set({ ...v, [k]: e.target.value }),
  });
  const choices = (
    k: "zone" | "industry" | "currency",
    label: string,
    values: string[],
    format?: (x: string) => string,
  ) => (
    <label>
      {m(label)}
      <DemoSelect
        searchable={k === "zone" || undefined}
        {...field(k)}
      >
        {options(values, format)}
      </DemoSelect>
    </label>
  );
  const currentAgencyName =
    data.agencies.find((a) => a.id === person?.org)?.name ?? "";
  return (
    <>
      <div className="mc-fields">
        <label>
          {m("orgName")} *
          <Input
            data-initial-focus
            required
            maxLength={60}
            {...field("name")}
          />
          {setEmail &&
            data.customers.some(
              (c) => !c.voided && c.name === v.name.trim(),
            ) && <small>{m("sameName")}</small>}
        </label>
        {setEmail && (
          <label>
            {m("ownerEmail")} *
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {data.customers.some(
              (c) =>
                !c.voided &&
                (c.members.some(
                  (x) => x.owner && x.email === email?.toLowerCase(),
                ) ||
                  (!!c.invite && c.invite.email === email?.toLowerCase())),
            ) && <small>{m("sameEmail")}</small>}
          </label>
        )}
        {choices("zone", "timezone", ["UTC", ...unique(2), "Asia/Shanghai"])}
        {choices("currency", "currency", ["", ...unique(3)], (k) => k || "—")}
        {choices(
          "industry",
          "industry",
          [...new Set(["", ...samples.map((x) => x.industryKey), v.industry])],
          (k) =>
            !k ? "—" : t.has("industries." + k) ? t("industries." + k) : k,
        )}
        {setAgency && internal && (
          <label>
            {m("partner")}
            <DemoSelect
              searchable
              value={agency}
              onChange={(e) => setAgency(e.target.value)}
            >
              <option value="">{m("direct")}</option>
              {data.agencies
                .filter((a) => agencyOn(a))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </DemoSelect>
          </label>
        )}
        {setEmail && !internal && (
          <label>
            {m("partner")}
            <Input readOnly value={currentAgencyName} />
            <small>{m("lockedAgency")}</small>
          </label>
        )}
      </div>
      <fieldset>
        <legend>{m("market")}</legend>
        <Checks
          items={unique(0).map((k) => ({
            id: k,
            name: marketName(k) + " · " + k,
          }))}
          ids={selectedCountries}
          change={(countries) =>
            set({ ...v, countries, country: countries[0] ?? "" })
          }
        />
      </fieldset>
      <fieldset>
        <legend>{m("language")}</legend>
        <Checks
          items={unique(1).map((k) => ({
            id: k,
            name: lang.of(k) ?? k,
          }))}
          ids={selectedLangs}
          change={(langs) => set({ ...v, langs, lang: langs[0] ?? "" })}
        />
      </fieldset>
      {internal && can(data, id, "customer_groups.manage") && (
        <fieldset>
          <legend>{m("group")}</legend>
          <Checks
            items={data.groups.filter((g) => (g.ownerOrgId ?? platform) === platform)}
            ids={groups}
            change={setGroups}
          />
        </fieldset>
      )}
      {internal && (
        <label>
          {m("internalNote")}
          <textarea rows={3} maxLength={500} {...field("note")} />
        </label>
      )}
    </>
  );
}
export function useCustomerFilters(
  customers: CustomerAccount[],
  compact = false,
) {
  const { m, data, person } = useManagement(),
    [q, setQ] = useLocaleState("customer-fields-q", ""),
    [state, setState] = useLocaleState("customer-fields-state", ""),
    [country, setCountry] = useLocaleState("customer-fields-country", ""),
    [groupId, setGroup] = useLocaleState("customer-fields-group", ""),
    [agencyId, setAgency] = useLocaleState("customer-fields-agency", ""),
    [live, setLive] = useLocaleState("customer-fields-live", ""),
    [origin, setOrigin] = useLocaleState("customer-fields-origin", "");
  const facetsId = useId();
  const marketName = useMarketName();
  const internal = person?.org === platform;
  const [expanded, expand] = useState(false);
  const group =
    internal &&
    !compact &&
    data.groups.some(
      (g) => g.id === groupId && (person?.all || person?.groups.includes(g.id)),
    )
      ? groupId
      : "";
  const agency =
    internal &&
    data.agencies.some(
      (a) =>
        a.id === agencyId &&
        agencyOn(a) &&
        customers.some((c) => a.ids.includes(c.id)),
    )
      ? agencyId
      : "";
  const count = [compact ? state : live, origin, country, agency, group].filter(
    Boolean,
  ).length;
  const clear = () => {
    setQ("");
    setState("");
    setLive("");
    setOrigin("");
    setCountry("");
    setGroup("");
    setAgency("");
  };
  const base = customers.filter(
    (c) =>
      (c.id + " " + c.name).toLowerCase().includes(q.trim().toLowerCase()) &&
      (!country ||
        c.country === country ||
        (c.countries ?? []).includes(country)) &&
      (!origin || (c.origin ?? "admin") === origin) &&
      (!live || !!c.live === (live === "onAir")) &&
      (!group ||
        data.groups.some((g) => g.id === group && g.ids.includes(c.id))) &&
      (!agency ||
        data.agencies.some(
          (a) => a.id === agency && agencyOn(a) && a.ids.includes(c.id),
        )),
  );
  const states = new Map(base.map((c) => [c.id, service(data, c)]));
  const totals = new Map<string, number>();
  for (const status of states.values())
    totals.set(status, (totals.get(status) ?? 0) + 1);
  const list = base.filter((c) => !state || states.get(c.id) === state);
  const icons = {
    all: Building2,
    activeService: CircleCheck,
    soonService: Timer,
    pending: Mail,
    unopened: CircleDashed,
    ended: Hourglass,
    disabled: CirclePause,
  };
  const rail = (
    <MotionRail
      className="mc-rail mc-status-board"
      value={state}
      label={m("serviceOverview")}
    >
      {(["all", ...serviceStates] as const).map((key) => {
        const value = key === "all" ? "" : key;
        const Icon = icons[key];
        const total = value ? (totals.get(value) ?? 0) : base.length;
        return (
          <button
            type="button"
            key={key}
            data-state={key}
            aria-pressed={state === value}
            onClick={() => setState(value)}
          >
            <span className="mc-state-label">{m(key)}</span>
            <strong key={total}>{total}</strong>
            <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
          </button>
        );
      })}
    </MotionRail>
  );
  const facets = [
    {
      value: compact ? state : live,
      label: m(compact ? "service" : "liveActivity"),
      text: m((compact ? state : live) || "all"),
      reset: compact ? setState : setLive,
    },
    {
      value: origin,
      label: m("origin"),
      text: m(origin === "self" ? "originSelf" : "originAdmin"),
      reset: setOrigin,
    },
    { value: country, label: m("market"), text: marketName(country), reset: setCountry },
    {
      value: group,
      label: m("group"),
      text: data.groups.find((g) => g.id === group)?.name,
      reset: setGroup,
    },
    {
      value: agency,
      label: m("partner"),
      text: data.agencies.find((a) => a.id === agency)?.name,
      reset: setAgency,
    },
  ].filter((facet) => facet.value);
  const filters = (
    <div
      data-filtered={Boolean(q || state || count)}
      className={
        "mg-tools mc-tools mc-customer-filters" +
        (compact ? "" : " mc-directory-tools")
      }
    >
      <SearchField value={q} onChange={setQ} label={m("searchCustomers")} />
      <button
        type="button"
        className="mc-toggle"
        aria-expanded={expanded}
        aria-controls={facetsId}
        onClick={() => expand(!expanded)}
      >
        <SlidersHorizontal size={15} />
        {m("filterToggle")}
        {count > 0 && " · " + count}
      </button>
      <div id={facetsId} className="mc-facets" data-open={expanded}>
        <div>
          {compact ? (
            <Filter label={m("service")} value={state} set={setState}>
              {options(serviceStates, m)}
            </Filter>
          ) : (
            <Filter label={m("liveActivity")} value={live} set={setLive}>
              {options(["onAir", "offAir"], m)}
            </Filter>
          )}
          <Filter label={m("origin")} value={origin} set={setOrigin}>
            {options(["admin", "self"], (k) =>
              m(k === "self" ? "originSelf" : "originAdmin"),
            )}
          </Filter>
          <div className="mc-extra-filters">
            <Filter
              searchable
              label={m("market")}
              value={country}
              set={setCountry}
            >
              {options(unique(0), (code) => marketName(code) + " · " + code)}
            </Filter>
            {internal && !compact && (
              <Filter
                searchable
                label={m("group")}
                value={group}
                set={setGroup}
              >
                {data.groups
                  .filter((g) => person?.all || person?.groups.includes(g.id))
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </Filter>
            )}
            {internal && (
              <Filter
                searchable
                label={m("partner")}
                value={agency}
                set={setAgency}
              >
                {data.agencies
                  .filter(
                    (a) =>
                      agencyOn(a) &&
                      customers.some((c) => a.ids.includes(c.id)),
                  )
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </Filter>
            )}
          </div>
        </div>
      </div>
      {!compact && !expanded && facets.length > 0 && (
        <div className="mc-filter-chips">
          {facets.map(({ label, text, reset }) => (
            <button
              type="button"
              key={label}
              aria-label={m("removeFacet", { name: label })}
              onClick={() => reset("")}
            >
              {label} · {text}
              <X size={12} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <small className="mc-count" role="status">
        {m("matchCount", { n: list.length })}
      </small>
      {list.length > 0 &&
        (state || live || origin || country || agency || group || q) && (
          <button type="button" className="mg-link" onClick={clear}>
            {m("clearAll")}
          </button>
        )}
    </div>
  );
  const empty = (
    <div className="mg-empty mc-empty">
      <SearchX size={26} />
      <strong>{m("emptyFiltered")}</strong>
      <span>{m("emptyHint")}</span>
      <button type="button" className="mg-link" onClick={clear}>
        {m("clearAll")}
      </button>
    </div>
  );
  return { filters, rail, list, empty };
}
