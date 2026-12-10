"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useState } from "react";
import { SlidersHorizontal, SearchX } from "lucide-react";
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
  country: "SG",
  lang: "en",
  zone: "Asia/Singapore",
  industry: "",
  currency: "",
  note: "",
};
const unique = (i: 0 | 1 | 2 | 3) => [
  ...new Set<string>(customerMarkets.map((row) => row[i])),
];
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
  const lang = new Intl.DisplayNames([locale], { type: "language" }),
    region = new Intl.DisplayNames([locale], { type: "region" });
  const field = (k: keyof Profile) => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) =>
      set({ ...v, [k]: e.target.value }),
  });
  const choices = (
    k: keyof Profile,
    label: string,
    values: string[],
    format?: (x: string) => string,
  ) => (
    <label>
      {m(label)}
      <DemoSelect searchable={["country","lang","zone"].includes(k) || undefined} {...field(k)}>{options(values, format)}</DemoSelect>
    </label>
  );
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
        {choices(
          "country",
          "market",
          unique(0),
          (k) => region.of(k) + " · " + k,
        )}
        {choices("lang", "language", unique(1), (k) => lang.of(k) ?? k)}
        {choices("zone", "timezone", ["UTC", ...unique(2), "Asia/Shanghai"])}
        {choices("currency", "currency", ["", ...unique(3)], (k) => k || "—")}
        {choices(
          "industry",
          "industry",
          [...new Set(["", ...samples.map((x) => x.industryKey), v.industry])],
          (k) =>
            !k ? "—" : t.has("industries." + k) ? t("industries." + k) : k,
        )}
        {setAgency && (
          <label>
            {m("partner")}
            <DemoSelect searchable value={agency} onChange={(e) => setAgency(e.target.value)}>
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
      </div>
      {internal && can(data, id, "customer_groups.manage") && (
        <fieldset>
          <legend>{m("group")}</legend>
          <Checks items={data.groups} ids={groups} change={setGroups} />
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
      (!country || c.country === country) &&
      (!origin || (c.origin ?? "admin") === origin) &&
      (!live || !!c.live === (live === "onAir")) &&
      (!group ||
        data.groups.some((g) => g.id === group && g.ids.includes(c.id))) &&
      (!agency ||
        data.agencies.some(
          (a) => a.id === agency && agencyOn(a) && a.ids.includes(c.id),
        )),
  );
  const list = base.filter((c) => !state || service(data, c) === state);
  const rail = (
    <MotionRail className="mc-rail" value={state} label={m("service")}>
      {["", ...serviceStates].map((key) => (
        <button
          key={key}
          aria-pressed={state === key}
          onClick={() => setState(key)}
        >
          {m(key || "all")}
          <span>
            {key
              ? base.filter((c) => service(data, c) === key).length
              : base.length}
          </span>
        </button>
      ))}
    </MotionRail>
  );
  const filters = (
    <div className="mg-tools mc-tools mc-customer-filters">
      <SearchField value={q} onChange={setQ} label={m("searchCustomers")} />
      <button
        type="button"
        className="mc-toggle"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <SlidersHorizontal size={15} />
        {m("filterToggle")}
        {count > 0 && " · " + count}
      </button>
      <div className="mc-facets" data-open={expanded}>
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
          <Filter label={m("market")} value={country} set={setCountry}>
            {options(unique(0))}
          </Filter>
          {internal && !compact && (
            <Filter searchable label={m("group")} value={group} set={setGroup}>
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
            <Filter searchable label={m("partner")} value={agency} set={setAgency}>
              {data.agencies
                .filter(
                  (a) =>
                    agencyOn(a) && customers.some((c) => a.ids.includes(c.id)),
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
