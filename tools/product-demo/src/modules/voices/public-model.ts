import type { AccessData } from "../../shared/scenario/admin-access-model";
import { audit as anchorAudit } from "../anchors/events";
import { administrator } from "../anchors/access";
import { canManage, canReview, isAdmin, staff } from "./access";
import { audit } from "./model";
import { fill, startPreview } from "./previews";
import {
  checkClip,
  provider,
  type Dictionary,
  type Option,
  type PublicFields,
  type PublicVoice,
} from "./types";

function validCode(code: string) {
  try {
    return (
      /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(code) &&
      !!Intl.getCanonicalLocales(code).length
    );
  } catch {
    return false;
  }
}
export function configure(
  s: AccessData,
  id: string,
  key: Dictionary | "hostStyles" | "categories",
  o: Option,
  previous?: Option,
) {
  const host=key==="hostStyles" || key==="categories";
  if (!(host ? administrator(s,id) : isAdmin(s, id))) return "forbidden";
  const list = key==="hostStyles"?s.anchors.styles:key==="categories"?s.anchors.categories:s.voices[key],
    old = list.find((x) => x.code.toLowerCase() === o.code.toLowerCase());
  if (old && !previous) return "duplicateCode";
  if (
    old?.code !== previous?.code ||
    JSON.stringify(old) !== JSON.stringify(previous)
  )
    return "stale";
  if (
    !o.name.en.trim() ||
    Object.values(o.name).some((n) => n.length > 40) ||
    !Number.isSafeInteger(o.weight) ||
    !/^[\w-]{1,32}$/.test(o.code) ||
    ["__proto__", "constructor", "prototype"].includes(o.code)
  )
    return "invalidFields";
  if (key === "languages") {
    if (!validCode(o.code)) return "invalidCode";
    if (
      o.enabled &&
      (o.script.trim().length < 10 ||
        o.script.length > 300 ||
        /\p{Cc}/u.test(o.script) ||
        o.samples.length < 3 ||
        o.samples.length > 5 ||
        o.samples.some((x) => x.trim().length < 15 || x.length > 150))
    )
      return "invalidSamples";
  }
  const info = (v: Option) => [
    v.code,
    ...Object.values(v.name),
    v.enabled ? "enabled" : "disabled",
    String(v.weight),
    v.script,
    ...v.samples,
  ];
  const before=old ? info(old) : [];
  if(host) anchorAudit(s,staff(s,id)!,key==="hostStyles"?"styles":key,o.code,before,info(o));
  else audit(s,staff(s,id)!,key,o.code,before,info(o),Date.now());
  if (old) list[list.indexOf(old)] = o;
  else list.push(o);
  return null;
}
function snapshot(v: PublicVoice) {
  return [
    v.id,
    ...Object.values(v.name),
    ...Object.values(v.description),
    v.providerId,
    v.clip?.name ?? "",
    v.gender,
    v.lang,
    v.languages.join(", "),
    v.region,
    ...v.styles,
    v.limited ? [...v.groups, ...v.customers].join(", ") : "allCustomers",
    String(v.weight),
    v.status,
    v.publish,
  ];
}
export function providerTaken(
  data: AccessData["voices"],
  providerId: string,
  except?: string,
) {
  const key = providerId.trim();
  return (
    !!key &&
    (data.public.some((v) => v.id !== except && v.providerId === key) ||
      data.requests.some((v) => v.providerId === key))
  );
}
export function savePublic(
  s: AccessData,
  id: string,
  fields: PublicFields,
  previous?: PublicVoice,
  failLang?: string,
  fault = false,
  at = Date.now(),
) {
  if (!canManage(s, id)) return "forbidden";
  const data = s.voices,
    v = data.public.find((x) => x.id === previous?.id);
  if (
    previous &&
    (!v ||
      v.updated !== previous.updated ||
      v.status !== previous.status ||
      v.publish !== previous.publish)
  )
    return "stale";
  const {
    name,
    description,
    lang,
    gender,
    region,
    styles,
    languages,
    customers,
    groups,
    limited,
    weight,
    clip,
  } = fields;
  const d = {
    name,
    description,
    lang,
    gender,
    region,
    styles,
    languages,
    customers,
    groups,
    limited,
    weight,
    clip,
    providerId: fields.providerId.trim(),
  };
  const fixed = v && v.publish !== "unpublished";
  if (
    v &&
    (!!v.clip !== !!d.clip ||
      ((fixed || v.clip) && v.lang !== d.lang) ||
      (fixed && v.providerId !== d.providerId) ||
      (v.clip &&
        v.status !== "failed" &&
        JSON.stringify(v.clip) !== JSON.stringify(d.clip)))
  )
    return "stale";
  if (
    !d.name.en.trim() ||
    !d.description.en.trim() ||
    Object.values(d.name).some((n) => n.length > 60) ||
    Object.values(d.description).some((n) => n.length > 200) ||
    !["female", "male"].includes(d.gender) ||
    !Number.isInteger(d.weight) ||
    d.weight < 0 ||
    d.weight > 9999 ||
    !d.languages.includes(d.lang) ||
    [d.languages, d.styles, d.groups, d.customers].some(
      (a) => new Set(a).size !== a.length,
    ) ||
    d.styles.length > 5
  )
    return "invalidFields";
  const valid = (key: Dictionary, code: string, existing?: string[]) =>
    data[key].some(
      (x) => x.code === code && (x.enabled || existing?.includes(code)),
    );
  if (
    !valid("regions", d.region, v ? [v.region] : []) ||
    !valid("languages", d.lang, v ? [v.lang] : []) ||
    !d.languages.every((x) => valid("languages", x, v?.languages)) ||
    !d.styles.every((x) => valid("styles", x, v?.styles))
  )
    return "invalidFields";
  if (
    d.limited &&
    ((!d.customers.length && !d.groups.length) ||
      d.customers.some(
        (c) => !s.customers.some((x) => x.id === c && !x.voided),
      ) ||
      d.groups.some((g) => !s.groups.some((x) => x.id === g)))
  )
    return "scopeRequired";
  if (!d.limited) {
    d.groups = [];
    d.customers = [];
  }
  if (d.clip) {
    const error = checkClip(d.clip);
    if (error) return error;
    d.providerId = v?.providerId ?? "";
  } else if (!d.providerId || d.providerId.length > 128) return "invalidFields";
  if (providerTaken(data, d.providerId, v?.id)) return "duplicateId";
  const before = v ? snapshot(v) : [];
  const restart =
    !v ||
    v.lang !== d.lang ||
    v.providerId !== d.providerId ||
    v.status === "failed";
  const next: PublicVoice = v ?? {
    ...d,
    id:
      "PV-" +
      new Date(at).toISOString().slice(0, 7).replace("-", "") +
      "-" +
      String(++data.serial).padStart(3, "0"),
    provider,
    updated: at,
    status: "pending",
    publish: "unpublished",
    previews: {},
    hosts: 0,
    live: 0,
    planned: 0,
  };
  if (v && v.providerId !== d.providerId) next.previews = {};
  Object.assign(next, d, { updated: v ? Math.max(v.updated + 1, at) : at });
  if (!v || restart) Object.assign(next, { failLang, fault });
  if (restart) {
    next.status = "pending";
    next.error = undefined;
    next.due = at + 1400;
  } else if (next.status === "ready") fill(next, d.languages, at, failLang);
  if (!v) data.public.unshift(next);
  audit(
    s,
    staff(s, id)!,
    v ? "editPublic" : d.clip ? "trainPublic" : "importPublic",
    next.id,
    before,
    snapshot(next),
    at,
  );
  return null;
}
export const publishable = (v: PublicVoice) =>
  v.status === "ready" && !!v.previews[v.lang]?.src;
export type PublicAction = "publish" | "offline" | "remove" | "retryPublic";
export function changePublic(
  s: AccessData,
  id: string,
  expected: PublicVoice,
  action: PublicAction,
  reason = "",
  at = Date.now(),
) {
  if (!canManage(s, id)) return "forbidden";
  const v = s.voices.public.find((x) => x.id === expected.id);
  if (
    !v ||
    v.updated !== expected.updated ||
    v.status !== expected.status ||
    v.publish !== expected.publish
  )
    return "stale";
  const before = snapshot(v);
  switch (action) {
    case "publish":
      if (!publishable(v) || v.publish === "published") return "notReady";
      v.publish = "published";
      delete v.reason;
      break;
    case "offline":
      if (v.publish !== "published") return "stale";
      if (!reason.trim() || reason.length > 200) return "reasonRequired";
      v.publish = "offline";
      v.reason = reason.trim();
      break;
    case "remove":
      if (v.publish !== "unpublished") return "stale";
      s.voices.public = s.voices.public.filter((x) => x !== v);
      break;
    case "retryPublic":
      if (v.status !== "failed") return "stale";
      v.status = "pending";
      v.due = at + 1400;
      delete v.fault;
      delete v.error;
      break;
  }
  v.updated = Math.max(v.updated + 1, at);
  audit(
    s,
    staff(s, id)!,
    action,
    v.id,
    before,
    action === "remove" ? [] : snapshot(v),
    at,
    reason,
  );
  return null;
}
export type TestInput = { text: string; speed: number; volume: number };
export function testVoice(
  s: AccessData,
  id: string,
  voice: string,
  lang: string,
  input?: TestInput,
  fault = false,
) {
  const v =
    s.voices.public.find((x) => x.id === voice) ??
    s.voices.requests.find((x) => x.id === voice);
  if (!v || !("org" in v ? canReview(s, id, v.org) : canManage(s, id)))
    return "forbidden";
  if (
    v.status !== "ready" ||
    !s.voices.languages.some((o) => o.enabled && o.code === lang)
  )
    return "notReady";
  if (input) {
    if (
      !input.text.trim() ||
      input.text.length > 200 ||
      !(
        input.speed >= 0.5 &&
        input.speed <= 2 &&
        input.volume >= 50 &&
        input.volume <= 120
      ) ||
      input.volume % 5 ||
      Number(input.speed.toFixed(2)) !== input.speed
    )
      return "invalidFields";
  } else {
    if ("languages" in v && !v.languages.includes(lang)) return "stale";
    const current = v.previews[lang];
    if (
      current?.state === "generating" &&
      current.due &&
      current.due > Date.now()
    )
      return "stale";
    startPreview(v, lang, Date.now(), fault);
  }
  audit(
    s,
    staff(s, id)!,
    input ? "test" : "regenerate",
    "org" in v ? v.org : v.id,
    [],
    [
      v.id,
      lang,
      ...(input ? [input.text, String(input.speed), String(input.volume)] : []),
    ],
    Date.now(),
  );
  return null;
}
