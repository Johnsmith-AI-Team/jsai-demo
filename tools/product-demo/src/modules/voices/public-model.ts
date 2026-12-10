import type { AccessData } from "../../shared/scenario/admin-access-model";
import { audit as anchorAudit } from "../anchors/events";
import { administrator } from "../anchors/access";
import { canManage, canReview, isAdmin, staff } from "./access";
import { audit, normalized } from "./model";
import { fill, startPreview } from "./previews";
import {
  checkClip,
  provider,
  type Dictionary,
  type Option,
  type PublicFields,
  type PublicTrainFields,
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
    const nonEmptySamples = o.samples
      .map((x) => x.trim())
      .filter(Boolean);
    if (
      (o.enabled &&
        (o.script.trim().length < 10 ||
          o.script.length > 300 ||
          /\p{Cc}/u.test(o.script))) ||
      nonEmptySamples.length > 5 ||
      nonEmptySamples.some((x) => x.length > 150)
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
    v.name,
    v.note,
    v.providerId,
    v.clip?.name ?? "",
    v.gender,
    v.lang,
    v.languages.join(", "),
    v.accent,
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
// Stage 1: Lightweight upload-to-train submission for a new public voice (no review step).
export function trainPublic(
  s: AccessData,
  id: string,
  fields: PublicTrainFields,
  fault = false,
  at = Date.now(),
) {
  if (!canManage(s, id)) return "forbidden";
  const data = s.voices;
  const name = fields.name.trim();
  if (!normalized(name) || name.length > 40) return "missingName";
  if (
    !["female", "male"].includes(fields.gender) ||
    !data.languages.some((x) => x.code === fields.lang && x.enabled)
  )
    return "invalidFields";
  const clipError = checkClip(fields.clip);
  if (clipError) return clipError;
  const next: PublicVoice = {
    id:
      "PV-" +
      new Date(at).toISOString().slice(0, 7).replace("-", "") +
      "-" +
      String(++data.serial).padStart(3, "0"),
    name,
    note: "",
    accent: "",
    lang: fields.lang,
    languages: [fields.lang],
    gender: fields.gender,
    styles: [],
    customers: [],
    groups: [],
    limited: false,
    weight: 0,
    clip: fields.clip,
    provider,
    providerId: "",
    updated: at,
    status: "queued",
    publish: "unpublished",
    due: at + 1400,
    fault,
    previews: {},
    hosts: 0,
    live: 0,
    planned: 0,
  };
  data.public.unshift(next);
  audit(s, staff(s, id)!, "trainPublic", next.id, [], snapshot(next), at);
  return null;
}
// Stage 2: Configure publishing metadata, applicable languages, optional accent, styles, and audience scope.
export function savePublic(
  s: AccessData,
  id: string,
  fields: PublicFields,
  previous: PublicVoice,
  failLang?: string,
  fault = false,
  at = Date.now(),
) {
  if (!canManage(s, id)) return "forbidden";
  const data = s.voices,
    v = data.public.find((x) => x.id === previous.id);
  if (
    !v ||
    v.updated !== previous.updated ||
    v.status !== previous.status ||
    v.publish !== previous.publish
  )
    return "stale";
  const d = {
    name: fields.name.trim(),
    note: fields.note.trim(),
    lang: fields.lang,
    gender: fields.gender,
    accent: fields.accent,
    styles: fields.styles,
    languages: fields.languages,
    customers: fields.customers,
    groups: fields.groups,
    limited: fields.limited,
    weight: fields.weight,
    clip: fields.clip,
    providerId: fields.providerId.trim(),
  };
  const clipChanged = JSON.stringify(v.clip) !== JSON.stringify(d.clip);
  if (
    v.lang !== d.lang ||
    v.providerId !== d.providerId ||
    (v.status !== "failed" && clipChanged)
  )
    return "stale";
  if (
    !normalized(d.name) ||
    d.name.length > 40 ||
    d.note.length > 200 ||
    !["female", "male"].includes(d.gender) ||
    !Number.isInteger(d.weight) ||
    d.weight < 0 ||
    d.weight > 9999 ||
    !d.languages.includes(d.lang) ||
    [d.languages, d.styles, d.groups, d.customers].some(
      (a) => new Set(a).size !== a.length,
    ) ||
    d.styles.length > 3
  )
    return "invalidFields";
  const valid = (key: Dictionary, code: string, existing?: string[]) =>
    data[key].some(
      (x) => x.code === code && (x.enabled || existing?.includes(code)),
    );
  if (
    (d.accent && !valid("accents", d.accent, v.accent ? [v.accent] : [])) ||
    !valid("languages", d.lang, [v.lang]) ||
    !d.languages.every((x) => valid("languages", x, v.languages)) ||
    !d.styles.every((x) => valid("styles", x, v.styles))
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
  const retrain = v.status === "failed" && !!d.clip && clipChanged;
  if (retrain) {
    const error = checkClip(d.clip);
    if (error) return error;
  }
  const before = snapshot(v);
  Object.assign(v, d, { updated: Math.max(v.updated + 1, at) });
  if (retrain) {
    v.status = "queued";
    v.error = undefined;
    v.fault = fault;
    v.failLang = failLang;
    v.due = at + 1400;
  } else if (v.status === "ready") {
    fill(v, d.languages, at, failLang);
  }
  audit(s, staff(s, id)!, "editPublic", v.id, before, snapshot(v), at);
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
      v.status = "queued";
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
  // Lightweight custom-text TTS test does not pollute admin audit logs; manual preview regeneration is audited.
  if (!input) {
    audit(
      s,
      staff(s, id)!,
      "regenerate",
      "org" in v ? v.org : v.id,
      [],
      [v.id, lang],
      Date.now(),
    );
  }
  return null;
}
