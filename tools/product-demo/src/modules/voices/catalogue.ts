import {
  languages,
  styles,
  accents,
  regions,
  catalogue,
} from "../../shared/i18n/voice-fixtures";
import type { AccessData } from "../../shared/scenario/admin-access-model";
import {
  provider,
  sampleClip,
  system,
  type VoiceData,
  type PublicVoice,
  type Application,
  type Option,
  type Status,
} from "./types";
import { synthesized } from "./previews";
import { balance } from "../../shared/scenario/entitlements";

function option([code, en, zh, ja, script = "", ...samples]: readonly [
  string,
  string,
  string,
  string,
  ...string[],
]): Option {
  return {
    code,
    name: { en, zh, ja },
    enabled: true,
    weight: 0,
    script,
    samples,
  };
}
export function seedVoices(): VoiceData {
  const data: VoiceData = {
    languages: languages.map(option),
    styles: styles.map(option),
    accents: accents.map(option),
    regions: regions.map(option),
    serial: catalogue.length,
    requests: [],
    public: [],
    notices: [],
    read: {},
    daily: {},
    favorites: {},
  };
  const at = Date.parse("2026-11-24T04:00:00Z");
  data.public = catalogue.map(([name, accent, langs, tags, note], i): PublicVoice => {
    const selected = langs.split(" ").filter(Boolean),
      lang = selected[0]!,
      id = "PV-202611-" + String(i + 1).padStart(3, "0"),
      failed = i === 13,
      training = i === 14;
    const v: PublicVoice = {
      id,
      name,
      note,
      accent,
      lang,
      gender: i % 2 ? "male" : "female",
      styles: tags ? tags.split(" ").filter(Boolean) : [],
      languages: selected,
      customers: [],
      groups: i === 2 ? ["beauty"] : [],
      limited: i === 2,
      weight: 100 - i,
      updated: at - i * 3600000,
      provider,
      providerId:
        failed || training ? "" : "demo_" + (accent || lang) + "_" + (i + 1),
      status: failed ? "failed" : training ? "training" : "ready",
      publish:
        i === 11
          ? "offline"
          : i === 10 || i === 12 || failed || training
            ? "unpublished"
            : "published",
      reason: i === 11 ? "Campaign ended" : undefined,
      clip: failed || training ? sampleClip(lang) : undefined,
      error: failed ? "trainingError" : undefined,
      hosts: i === 0 ? 2 : 0,
      live: i === 0 ? 1 : 0,
      planned: i === 0 ? 3 : 0,
      previews: {},
    };
    if (!failed && !training)
      for (const code of selected)
        v.previews[code] =
          i === 1 && code === "th"
            ? { state: "stopped", failures: 5, at, error: "synthesisError" }
            : synthesized(
                data.languages.find((o) => o.code === code)!,
                at,
              );
    return v;
  });
  return data;
}
const legacyAccentMap: Record<string, string> = {
  US: "en_us",
  UK: "en_gb",
  SG: "en_sg",
  AU: "en_au",
  CN: "zh_cn",
};
const legacyStyleMap: Record<string, string> = {
  bright: "energetic",
  light: "energetic",
  warm: "warm",
  pro: "professional",
  deep: "professional",
  clear: "crisp",
  soft: "calm",
};
// Migrate persisted localStorage snapshots from the previous demo schema safely.
export function migrateVoices(s: AccessData) {
  const data = s.voices;
  if (!data) return;
  if (!Array.isArray(data.accents)) data.accents = accents.map(option);
  if (
    Array.isArray(data.styles) &&
    data.styles.some((o) => o.code === "bright" || o.code === "deep")
  )
    data.styles = styles.map(option);
  for (const voice of data.public) {
    const v = voice as Omit<PublicVoice, "name" | "status"> & {
      name: string | { en?: string; zh?: string; ja?: string };
      status: string;
      region?: string;
      description?: unknown;
    };
    if (typeof v.name !== "string")
      v.name = v.name?.en || v.name?.zh || v.name?.ja || v.id;
    if (v.accent === undefined)
      v.accent = v.region ? (legacyAccentMap[v.region] ?? "") : "";
    if (v.note === undefined) v.note = "";
    if (v.status === "pending") v.status = "queued";
    if (Array.isArray(v.styles))
      v.styles = [
        ...new Set(v.styles.map((code) => legacyStyleMap[code] ?? code)),
      ].slice(0, 3);
    delete v.region;
    delete v.description;
  }
}
// A historical grant and reservation account for each seeded request without changing a pre-existing module-one balance.
export function seedRequests(s: AccessData) {
  const rows: [string, string, string, string, Status, string][] = [
    ["VT-1124-031", "C-001", "知夏", "zh-CN", "ready", "护肤讲解"],
    ["VT-1124-028", "C-001", "阿澈", "en", "pending", "新品发布"],
    ["VT-1123-019", "C-001", "日和", "ja", "rejected", "美妆导购"],
    ["VT-1123-018", "C-002", "午间选品", "ms", "exception", "午间直播"],
    ["VT-1123-017", "C-003", "Sari", "id", "blocked", "Home tour"],
    ["VT-1123-016", "C-011", "清晨快讯", "en", "pending", "数码测评"],
    ["VT-1123-015", "C-001", "晚宁", "en", "ready", "品牌旁白"],
  ];
  for (const [
    i,
    [id, org, name, lang, status, description],
  ] of rows.entries()) {
    const customer = s.customers.find((c) => c.id === org),
      member = customer?.members.find((m) => m.owner);
    if (!member) continue;
    const at = Date.parse("2026-11-24T01:12:00Z") - i * 3600000;
    const author = {
      id: member.email,
      name: member.name,
      org,
      email: member.email,
    };
    const reviewer = {
      id: "platform-reviewer",
      name: "夏言",
      org: "platform",
      email: "review@demo.local",
    };
    const ready = status === "ready" || status === "blocked";
    const r: Application = {
      id,
      voice: id,
      org,
      name,
      lang,
      status,
      description,
      at,
      author,
      gender: i % 2 ? "male" : "female",
      provider,
      providerId: ready ? "demo_" + id : "",
      clip: sampleClip(lang, name + (i === 1 ? ".mp4" : ".wav")),
      updated: at,
      events: [{ at, kind: "pending", by: author }],
      retries: 0,
      live: i === 0 ? 1 : 0,
      planned: ready ? 2 : 0,
      previews: {},
    };
    if (status === "rejected")
      r.events.push({
        at: at + 120000,
        kind: status,
        by: reviewer,
        reason: "00:12 有第二人说话，请更换为单人录音。",
      });
    if (ready || status === "exception") {
      r.events.push(
        { at: at + 60000, kind: "queued", by: reviewer },
        { at: at + 62000, kind: "training", by: system },
      );
      if (status === "exception") {
        r.retries = 1;
        r.events.push(
          { at: at + 65000, kind: "exception", by: system },
          { at: at + 96000, kind: "retry", by: reviewer },
          { at: at + 98000, kind: "training", by: system },
        );
      }
      r.events.push({
        at: at + 120000,
        kind: ready ? "ready" : "exception",
        by: system,
      });
    }
    if (status === "blocked")
      r.events.push({
        at: at + 150000,
        kind: "blocked",
        by: {
          ...reviewer,
          id: "platform-admin",
          name: "陈知远",
          email: "admin@demo.local",
        },
        reason: "声音授权存在争议，请联系平台客服。",
      });
    r.updated = r.events.at(-1)!.at;
    if (ready)
      for (const code of new Set([lang, "en", ...(i === 0 ? ["ja"] : [])]))
        r.previews[code] = synthesized(
          s.voices.languages.find((o) => o.code === code)!,
          at,
        );
    s.voices.requests.push(r);
    if (status === "rejected") continue;
    const kind = "custom_voice_slots",
      before = balance(s, org, kind),
      batchAt = new Date(at - 1000).toISOString();
    s.lots.push({
      org,
      kind,
      left: 0,
      from: "platform",
      until: "",
      at: batchAt,
    });
    const base = {
      from: "platform",
      to: org,
      kind,
      until: "",
      reason: name + " · " + id,
    } as const;
    s.ledger.push(
      {
        ...base,
        id: "grant-" + id,
        at: batchAt,
        actor: "platform-admin",
        action: "grant",
        amount: 1,
        before,
        after: before + 1,
      },
      {
        ...base,
        id: "slot-" + id,
        voiceRequest: id,
        at: new Date(at).toISOString(),
        actor: author.id,
        action: "reserve",
        batchAt,
        amount: -1,
        before: before + 1,
        after: before,
      },
    );
  }
  s.ledger.sort((a, b) => b.at.localeCompare(a.at));
}
