import { operationsAlert } from "./events";
import type {
  AccessData,
  Permission,
} from "../../shared/scenario/admin-access-model";
import { balance } from "../../shared/scenario/entitlements";
import type { Option } from "../voices/types";
import {
  defaultConfig,
  defaultLimits,
  makeClip,
  sku,
  splitJobs,
} from "./rules";
import type { AnchorData, Batch, Clone, PublicAnchor } from "./types";
const option = (
  [code, en, zh, ja]: [string, string, string, string],
  i: number,
): Option => ({
  code,
  name: { en, zh, ja },
  weight: 10 - i,
  enabled: true,
  samples: [],
  script: "",
});
export function anchorSeed(): AnchorData {
  return {
    styles: [
      ["studio", "Studio professional", "专业干练", "プロフェッショナル"],
      ["casual", "At home", "亲和居家", "ナチュラル"],
      ["fashion", "Fashion", "时尚潮流", "ファッション"],
      ["energy", "Energetic", "活力热情", "エネルギッシュ"],
      ["business", "Business", "沉稳商务", "ビジネス"],
    ].map((x, i) => option(x as [string, string, string, string], i)),
    categories: [
      ["beauty", "Beauty", "美妆护肤", "美容"],
      ["apparel", "Fashion", "服饰鞋包", "アパレル"],
      ["home", "Home", "家居日用", "生活用品"],
      ["tech", "Electronics", "3C 数码", "電子機器"],
      ["food", "Food", "食品饮料", "食品"],
      ["family", "Family & pets", "母婴宠物", "ベビー・ペット"],
      ["health", "Wellness", "大健康", "健康"],
    ].map((x, i) => option(x as [string, string, string, string], i)),
    alerts: [],
    public: [],
    clones: [],
    limits: { ...defaultLimits },
    overrides: {},
    favorites: {},
    studios: {},
    publicMaps: {},
    notices: [],
  };
}
export const blankPublic = (): PublicAnchor => ({
  id: "",
  name: { en: "", zh: "", ja: "" },
  description: { en: "", zh: "", ja: "" },
  internalNote: "",
  framingMeta: {
    framingType: "half_body",
    personBbox: { x: 0.22, y: 0.12, w: 0.56, h: 0.86 },
  },
  regions: [],
  styles: [],
  categories: [],
  orientation: "portrait",
  voice: "",
  cover: "",
  preview: "",
  limited: false,
  customers: [],
  groups: [],
  weight: 0,
  multi: false,
  method: "video",
  ready: "pending",
  publish: "unpublished",
  ever: false,
  jobs: [],
  fault: "normal",
  updated: 0,
  clips: [],
  common: "",
  config: defaultConfig(),
  live: 0,
  planned: 0,
});
export const blankClone = (
  org: string,
  name: string,
  id: string,
  at: number,
): Clone => ({
  id,
  org,
  name,
  note: "",
  pinned: false,
  disabled: false,
  blocked: false,
  blockReason: "",
  paid: false,
  batches: [],
  config: defaultConfig(),
  common: "",
  clips: [],
  live: 0,
  planned: 0,
  updated: at,
});
export function populate(s: AccessData, at: number) {
  const org = s.customers.find((c) => c.id === "C-001");
  if (!org) return;
  const markets = [["ID", "SG"], ["SG", "MY"], ["TH", "VN"], ["JP"], ["SG"]];
  s.anchors.public = ["Ayu", "Mira", "Niran", "Hana", "Lea"].map((name, i) => {
    const a = blankPublic(),
      num = String(i + 1).padStart(3, "0");
    a.id = "PA-202612-" + num;
    a.name = { en: name, zh: name, ja: name };
    a.description = { en: "", zh: "", ja: "" };
    a.internalNote = [
      "印尼/新加坡美妆主力女主播，绿幕抠像干净，支持换背景",
      "多片段综合带货主播，含开场、展示、迎宾、促单 4 个场景",
      "3C 数码实景男主播，面向泰国与越南直播间，仅美妆大客组可见",
      "横屏多片段日系时尚主播，用于桌面端宽屏直播测试",
      "待排查训练失败样例（用于演示子批次异常重试）",
    ][i]!;
    a.framingMeta = {
      framingType: i === 2 ? "full_body" : i === 3 ? "closeup" : "half_body",
      personBbox:
        i === 2
          ? { x: 0.25, y: 0.08, w: 0.5, h: 0.9 }
          : i === 3
            ? { x: 0.18, y: 0.15, w: 0.64, h: 0.82 }
            : { x: 0.22, y: 0.12, w: 0.56, h: 0.86 },
    };
    a.config.gender = i === 2 ? "male" : "female";
    a.config.mode = i === 2 ? "scene" : "green";
    a.regions = markets[i]!;
    a.categories = [i === 2 ? "tech" : "beauty"];
    a.styles = [i === 2 ? "business" : i === 3 ? "fashion" : "studio"];
    a.multi = i === 1 || i === 3;
    a.clips = Array.from({ length: i === 1 ? 4 : i === 3 ? 2 : 1 }, (_, j) => ({
      ...makeClip(
        ["Studio", "Showcase", "Welcome", "Offer"][j]! + ".mp4",
        j ? 35 : 185,
        a.id + "-" + j,
      ),
      note: ["默认通用主讲", "手持近景展示", "进房迎宾互动", "限时促单引导"][j]!,
      width: i === 3 ? 1920 : 1080,
      height: i === 3 ? 1080 : 1920,
      model: a.id + "-FF" + j,
      status: i === 4 ? ("failed" as const) : ("ready" as const),
    }));
    a.common = a.config.main = a.clips[0]!.id;
    a.config.faceFeatureId = i === 4 ? "" : "FF-" + a.id;
    a.voice = s.voices.public[i === 3 ? 11 : i === 2 ? 1 : 0]?.id ?? "";
    a.cover = "host.jpg";
    const cover = ["ayu", "", "niran", "jade", "rin"][i];
    if (cover) {
      a.cover = cover + ".jpg";
      a.poster = "/jsai-demo/design/anchors/" + a.cover;
    }
    a.preview = "preview.mp4";
    a.limited = i === 2;
    a.groups = i === 2 ? ["beauty"] : [];
    a.ready = i === 4 ? "failed" : "ready";
    a.method = "video";
    a.ever = i < 3;
    a.publish = a.ever ? "published" : "unpublished";
    a.weight = 100 - i;
    a.updated = at - i * 1000;
    a.orientation = i === 3 ? "landscape" : "portrait";
    a.live = i === 0 ? 1 : 0;
    a.planned = i === 0 ? 1 : 0;
    return a;
  });
  for (let i = 1; i <= 5; i++) {
    const id = "CA-00" + i,
      a = blankClone(
        i === 2 && s.customers.some((c) => c.id === "C-003") ? "C-003" : org.id,
        [
          "Lumière · Maya",
          "Kai Studio",
          "Lumière · Jade",
          "Lumière · Rin",
          "Lumière · Liv",
        ][i - 1]!,
        id,
        at - i * 60000,
      );
    a.clips = Array.from({ length: i === 2 ? 55 : i === 4 ? 3 : 4 }, (_, j) =>
      makeClip(
        (j === 0
          ? "studio-main"
          : i === 1 && org.products[j - 1]
            ? sku(org.products[j - 1]!)
            : "clip-" + j) + ".mp4",
        j === 0 ? 185 : j === 3 ? 120 : 35,
        id + "-C" + j,
      ),
    );
    a.config.main = a.clips[0]!.id;
    a.config.gender = i === 2 ? "male" : "female";
    const cover = ["", "niran", "jade", "rin", "ayu"][i - 1];
    if (cover) a.poster = "/jsai-demo/design/anchors/" + cover + ".jpg";
    a.config.language = s.voices.languages.find((l) => l.enabled)?.code ?? "en";
    const trained = i === 1 || i === 5;
    a.paid = trained;
    a.blocked = i === 5;
    a.live = i === 1 ? 1 : 0;
    if (a.live) a.liveClips = [a.clips[1]!.id];
    a.planned = trained ? 1 : 0;
    if (trained || i === 2) a.config.faceFeatureId = "FF-" + a.id;
    if (trained) a.common = a.config.main;
    for (const [j, c] of a.clips.entries()) {
      c.review =
        i === 3 ? "pending" : i === 4 && j === 2 ? "rejected" : "approved";
      c.reason = c.review === "rejected" ? "Motion blur" : "";
      c.status = trained ? "ready" : i === 2 ? "training" : "draft";
      if (trained) c.model = "FF-" + c.id;
      if (i === 1 && j > 0 && org.products[j - 1])
        c.products = [sku(org.products[j - 1]!)];
    }
    const b: Batch = {
      id: "AB-00" + i,
      initial: true,
      clips: a.clips.map((c) => c.id),
      author: {
        id: "seed-producer",
        email: "producer@demo.local",
        name: "Mika",
        org: a.org,
      },
      at: a.updated,
      updated: a.updated,
      consentAt: a.updated,
      config: structuredClone(a.config),
      slot: trained ? "settled" : i === 4 ? "returned" : "held",
      jobs: [],
      fault: "normal",
      status: trained
        ? "succeeded"
        : i === 2
          ? "needs_ops_attention"
          : i === 4
            ? "rejected"
            : "pending_review",
      reason: "",
    };
    if (i === 2) {
      b.jobs = splitJobs(b.clips, a.config.main, at);
      b.jobs.forEach((j, k) => {
        j.id = b.id + "-" + k;
        j.status = k ? "failed" : "succeeded";
        if (k) j.error = "ST_TIMEOUT";
      });
    }
    if (trained || i === 4) b.snapshot = structuredClone(a.clips);
    a.batches = [b];
    if (i === 2 || i === 3) operationsAlert(s, a, b, b.status, b.at);
    s.anchors.clones.push(a);
    if (i === 4) continue;
    // Historical grants + reservations net to zero, including during migration.
    const before = balance(s, a.org, "cloned_anchor_slots"),
      row = {
        actor: "system",
        at: new Date(b.at).toISOString(),
        from: "platform",
        to: a.org,
        kind: "cloned_anchor_slots" as const,
        until: "",
        reason: a.id,
        anchorBatch: b.id,
      };
    s.ledger.push(
      {
        ...row,
        id: b.id + "-grant",
        action: "grant",
        amount: 1,
        before,
        after: before + 1,
      },
      {
        ...row,
        id: b.id + "-hold",
        action: "reserve",
        amount: -1,
        before: before + 1,
        after: before,
      },
    );
  }
}
export function migrateAnchors(s: AccessData, at: number) {
  if (s.anchors) {
    // Older demos used "returned" for both a refund and an already expired lot.
    const expired = new Set(
      s.ledger
        .filter((r) => r.anchorBatch && r.action === "expire")
        .map((r) => r.anchorBatch),
    );
    for (const a of s.anchors.clones)
      for (const b of a.batches)
        if (b.slot === "returned" && expired.has(b.id)) b.slot = "expired";
    for (const n of s.anchors.notices)
      if (n.refunded && expired.has(n.batch)) {
        n.refunded = false;
        n.expired = true;
      }
    for (const host of s.anchors.public)
      if (!host.due)
        for (const c of host.clips)
          if (c.status === "training") {
            c.status = "failed";
            c.reason = "ST_TIMEOUT";
          }
    return;
  }
  s.anchors = anchorSeed();
  populate(s, at);
  for (const r of [...s.agencies, ...s.roles]) {
    const agency = !("org" in r) || r.org !== "platform";
    if (agency)
      r.permissions = r.permissions.filter(
        (k) => k !== "anchors.manage" && k !== "anchors.review",
      );
    const add: Permission[] = agency
      ? !("org" in r) || ["agencyManager", "agencyStaff"].includes(r.id)
        ? ["anchors.view"]
        : []
      : r.id === "operator"
        ? ["anchors.view", "anchors.review"]
        : r.id === "admin"
          ? ["anchors.view", "anchors.review", "anchors.manage"]
          : [];
    r.permissions = [...new Set([...r.permissions, ...add])];
  }
}
