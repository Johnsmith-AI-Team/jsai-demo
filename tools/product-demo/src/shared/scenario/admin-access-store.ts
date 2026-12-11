"use client";
import { clearTemplateFiles } from "../../modules/templates/blob-store";
import { seedTemplates } from "../../modules/templates/library";
import { upgradeSafety } from "../../modules/safety/migrate";
import { migrateAnchors } from "../../modules/anchors/seed";
import { forgetRecordings } from "../../modules/voices/files";
import {
  seedVoices,
  seedRequests,
  migrateVoices,
} from "../../modules/voices/catalogue";
import { useSyncExternalStore } from "react";
import {
  agencyTiers,
  applyAccess,
  defaultSystemConfig,
  platform,
  recordRejection,
  seedAccess,
  type AccessData,
  type AgencyTier,
  type Command,
  type Result,
} from "./admin-access-model";
import { settleExpiries, today } from "./entitlements";

const key = "demo.admin.module1.v1";
const seed = () => settleExpiries(seedAccess(today() + "T00:00:00.000Z"));
const initial = seed();
let cached = initial,
  last: string | null = null;
let timer: number | undefined;
const listeners = new Set<() => void>();
function valid(s: AccessData) {
  return (
    !!s &&
    [
      s.people,
      s.roles,
      s.agencies,
      s.log,
      s.ledger,
      s.groups,
      s.lots,
      s.customers,
      s.blocked,
    ].every(Array.isArray) &&
    s.customers.every(
      (c) =>
        c &&
        typeof c.id === "string" &&
        [c.members, c.streams, c.shops, c.products, c.settings?.channels].every(
          Array.isArray,
        ),
    ) &&
    s.people.every(
      (p) => p && Array.isArray(p.ids) && Array.isArray(p.groups),
    ) &&
    [...s.roles, ...s.agencies].every(
      (r) => r && Array.isArray(r.permissions),
    ) &&
    [...s.groups, ...s.agencies].every((g) => g && Array.isArray(g.ids))
  );
}
function read(strict = false) {
  if (typeof window === "undefined") return initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== last) {
      const value = raw === null ? seed() : JSON.parse(raw);
      if (!valid(value)) throw new Error();
      if (!value.voices) {
        value.voices = seedVoices();
        seedRequests(value);
        for (const item of [
          ...value.agencies,
          ...value.roles.filter(
            (r: AccessData["roles"][number]) => r.org !== "platform",
          ),
        ]) {
          item.permissions = item.permissions.filter(
            (k: string) => k !== "voices.review" && k !== "voices.manage",
          );
        }
      } else {
        migrateVoices(value);
      }
      if (!value.templates) {
        value.templates = seedTemplates();
        const observerId = "platform-observer";
        if (!value.people.some((p: AccessData["people"][number]) => p.id === observerId)) {
          const observer = seed().people.find((p) => p.id === observerId);
          if (observer) value.people.push(observer);
        }
        for (const role of value.roles as AccessData["roles"]) {
          if (role.org !== "platform" || role.custom) continue;
          if (["operator", "admin", "readonly"].includes(role.id)) {
            const grants = role.id === "readonly"
              ? (["templates.view"] as const)
              : (["templates.view", "templates.manage"] as const);
            role.permissions = [...new Set([...role.permissions, ...grants])];
          }
        }
      }
      if (!value.safety) upgradeSafety(value, seed());
      migrateAnchors(value, Date.parse(today()));
      for (const c of value.customers as AccessData["customers"]) {
        if (!c.origin) c.origin = c.id === "C-006" ? "self" : "admin";
        if (!c.countries) c.countries = c.country ? [c.country] : [];
        if (!c.langs) c.langs = c.lang ? [c.lang] : [];
        for (const shop of c.shops) {
          if (!shop.country) shop.country = c.country || "SG";
          if (!shop.currency) shop.currency = c.currency || "USD";
        }
      }
      for (const g of value.groups as AccessData["groups"]) {
        if (!g.ownerOrgId) g.ownerOrgId = platform;
      }
      for (const a of value.agencies as AccessData["agencies"]) {
        const tier: AgencyTier =
          a.tier ??
          (a.id === "agency-aurora" || a.permissions.includes("customers.create")
            ? "channel"
            : "basic");
        a.tier = tier;
        if (a.consoleAccess === undefined) a.consoleAccess = true;
        a.permissions = a.consoleAccess ? [...agencyTiers[tier]] : [];
      }
      for (const role of value.roles as AccessData["roles"]) {
        role.permissions = role.permissions.filter(
          (k) =>
            (k as string) !== "customers.capability" &&
            (k as string) !== "safety.export",
        );
        if (
          role.org === platform &&
          (role.id === "super" || role.id === "admin") &&
          !role.permissions.includes("system_config.view")
        ) {
          role.permissions = [
            ...new Set([
              ...role.permissions,
              "system_config.view",
              "system_config.manage",
            ] as const),
          ];
        }
        if (role.org !== platform) {
          role.permissions = role.permissions.filter(
            (k) => k !== "roles.view" && k !== "roles.manage",
          );
          if (
            role.id === "agencyManager" &&
            !role.permissions.includes("customers.create")
          )
            role.permissions = [...agencyTiers.channel];
        }
      }
      if (!value.systemConfig) value.systemConfig = defaultSystemConfig();
      const poseMap: Record<string, string> = {
        close: "closeup",
        desk: "half_body",
        standing: "full_body",
      };
      for (const item of (value.templates?.items ??
        []) as AccessData["templates"]["items"]) {
        if (item.meta.internalNote === undefined) {
          item.meta.internalNote =
            item.meta.descriptions?.zh || item.meta.descriptions?.en || "";
        }
        item.meta.platforms = [
          ...new Set(
            item.meta.platforms.map((p) =>
              p === "TikTok Shop" ? "TikTok" : p,
            ),
          ),
        ];
        for (const v of [item.online, item.draft, ...(item.history ?? [])]) {
          if (v && poseMap[v.pose]) v.pose = poseMap[v.pose]!;
        }
      }
      if (
        !(value.people as AccessData["people"]).some(
          (x) => x.id === "platform-dual",
        )
      ) {
        const defaults = seed().people.filter(
          (x) => x.id === "platform-dual" || x.id === "agency-dual",
        );
        value.people.push(...defaults);
      }
      cached = settleExpiries(value);
      last = raw;
    }
  } catch (error) {
    // Rendering can use the last snapshot, but never commit over unreadable storage.
    if (strict) throw error;
  }
  return cached;
}
function schedule() {
  window.clearTimeout(timer);
  if (!listeners.size) return;
  const now = Date.now();
  const nextMidnight = Date.parse(today()) + 86400000;
  const next = [...cached.people, ...cached.customers].reduce((n, x) => {
    const expiry = x.invite ? Date.parse(x.invite.expires) : 0;
    return expiry > now ? Math.min(n, expiry) : n;
  }, nextMidnight);
  timer = window.setTimeout(refresh, next - now + 20);
}
function emit() {
  listeners.forEach((fn) => fn());
  schedule();
}
function refresh() {
  // Also re-evaluate open views after returning from a suspended tab.
  const state = read();
  cached = { ...settleExpiries(state) };
  emit();
}
function sync(e: StorageEvent) {
  if (e.key === key || e.key === null) {
    read();
    emit();
  }
}
function subscribe(fn: () => void) {
  if (!listeners.size) {
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
  }
  listeners.add(fn);
  schedule();
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      window.clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    }
  };
}
export function useAccess() {
  return useSyncExternalStore(subscribe, read, () => initial);
}

// Serialize the full read / validate / write sequence across same-origin tabs.
// Hold the lock until local media and its metadata are both committed.
let fallbackTransaction: Promise<unknown> = Promise.resolve();
async function transact(commit: () => Result | Promise<Result>): Promise<Result> {
  try {
    if (navigator.locks) return await navigator.locks.request(key, commit);
    const next = fallbackTransaction.then(commit);
    fallbackTransaction = next.catch(() => undefined);
    return await next;
  } catch {
    return { ok: false, error: "saveFailed" };
  }
}
function persist(next: AccessData) {
  const raw = JSON.stringify(next);
  localStorage.setItem(key, raw);
  last = raw;
  cached = next;
  emit();
}
export function writeAssetTransaction(
  reduce: (draft: AccessData) => string | null,
  prepareMedia?: () => Promise<void | (() => Promise<void>)>,
) {
  return transact(async () => {
    const data = structuredClone(settleExpiries(read(true)));
    const error = reduce(data);
    if (error) return { ok: false, error };
    const undoMedia = prepareMedia ? await prepareMedia() : undefined;
    try {
      persist(data);
    } catch (error) {
      if (undoMedia) await undoMedia();
      throw error;
    }
    return { ok: true, data };
  });
}
export function writeAccess(id: string, cmd: Command) {
  return transact(() => {
    const current = settleExpiries(read(true));
    const eventId = crypto.randomUUID(),
      at = new Date().toISOString();
    const result = applyAccess(current, id, cmd, at, eventId);
    const next = result.ok
      ? result.data
      : recordRejection(current, id, cmd, result.error, at, eventId);
    if (next === current) return result;
    persist(next);
    return result;
  });
}
export async function resetAccess() {
  let recordings: string[] = [];
  const result = await transact(async () => {
    await clearTemplateFiles();
    const { voices } = read(true);
    recordings = [...voices.requests, ...voices.public].flatMap(v => v.clip?.key ? [v.clip.key] : []);
    localStorage.removeItem(key);
    last = null;
    cached = seed();
    emit();
    return { ok: true, data: cached };
  });
  if (result.ok) await forgetRecordings(recordings).catch(() => undefined);
  return result;
}
