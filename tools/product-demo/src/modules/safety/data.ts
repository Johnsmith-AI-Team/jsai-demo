export const categories = [
  "advertising",
  "medical",
  "offsite",
  "culture",
  "politics",
  "abuse",
  "brand",
  "other",
] as const;
export type Category = (typeof categories)[number];
export type Mode = "whole_word" | "contains" | "regex" | "exact";
export type Scope = "room" | "organization" | "global";
export type Duration = "session" | "1h" | "24h" | "7d" | "permanent";
type RuleBase = {
  id: string;
  text: string;
  platforms: string[];
  language: string;
  note: string;
  enabled: boolean;
  deleted: boolean;
  updated: number;
  by: string;
};
export type Word = RuleBase & {
  kind: "word";
  mode: Exclude<Mode, "exact">;
  countries: string[];
  category: Category | "";
  replacement: string;
};
export type Comment = RuleBase & {
  kind: "comment";
  mode: Exclude<Mode, "whole_word">;
  name: string;
  priority: number;
  hits: { at: number; count: number }[];
  auto: boolean;
  scope: Exclude<Scope, "global">;
  duration: Exclude<Duration, "permanent">;
};
export type Rule = Word | Comment;
export type OrgWord = {
  id: string;
  org: string;
  kind: "allowed" | "banned";
  text: string;
  detail: string;
};
export type Ban = {
  id: string;
  revision?: number;
  viewer: string;
  platform: string;
  nickname: string;
  scope: Scope;
  org: string;
  room: string;
  duration: Duration;
  at: number;
  expires: number | null;
  by: string;
  reason: string;
  evidence: string;
  ruleId: string;
  release?: { at: number; by: string; reason: string };
};
export type Room = { id: string; org: string; ended: boolean };
export type SafetyData = {
  words: Word[];
  comments: Comment[];
  orgWords: OrgWord[];
  bans: Ban[];
  rooms: Room[];
};
export function newWord(category: Word["category"] = "other"): Word {
  return {
    kind: "word",
    id: "",
    text: "",
    platforms: [],
    countries: [],
    language: "",
    mode: "whole_word",
    category,
    replacement: "",
    note: "",
    enabled: true,
    deleted: false,
    updated: 0,
    by: "",
  };
}
export function newComment(): Comment {
  return {
    kind: "comment",
    id: "",
    text: "",
    platforms: [],
    language: "",
    mode: "contains",
    name: "",
    priority: 100,
    hits: [],
    auto: false,
    scope: "organization",
    duration: "24h",
    note: "",
    enabled: true,
    deleted: false,
    updated: 0,
    by: "",
  };
}
export function seedSafety(now: number): SafetyData {
  const words: Word[] = [],
    comments: Comment[] = [],
    bans: Ban[] = [];
  function word(
    text: string,
    replacement: string,
    category: Category,
    props: Partial<Word> = {},
  ) {
    words.push({
      ...newWord(),
      id: "W-" + (words.length + 1),
      text,
      replacement,
      category,
      updated: now,
      by: "platform-reviewer",
      ...props,
    });
  }
  word("100%", "up to", "advertising");
  word("best ever", "one of our favorites", "advertising");
  word("ass", "", "abuse");
  word("WhatsApp", "in-app chat", "offsite");
  word("WhatsApp", "Shopee Chat", "offsite", { platforms: ["Shopee"] });
  word("WhatsApp", "Chat di TikTok", "offsite", {
    platforms: ["TikTok"],
    countries: ["ID"],
    language: "id",
  });
  word("guaranteed cure", "", "medical", {
    platforms: ["TikTok"],
    countries: ["US", "SG"],
    language: "en",
  });
  word("dijamin sembuh", "", "medical", { countries: ["ID"], language: "id" });
  word("trị dứt điểm", "", "medical", { countries: ["VN"], language: "vi" });
  word("รักษาหายขาด", "", "medical", {
    countries: ["TH"],
    language: "th",
    mode: "contains",
  });
  word("根治", "", "medical", { mode: "contains" });
  word("第一", "", "advertising", { mode: "contains" });
  word("加.{0,4}(微|v|vx)", "", "offsite", { mode: "regex" });
  word(String.raw`100\s*%\s*(effective|cure)`, "", "medical", {
    mode: "regex",
  });
  word("lowest price", "", "advertising", { enabled: false });
  function comment(name: string, text: string, props: Partial<Comment> = {}) {
    comments.push({
      ...newComment(),
      id: "F-" + (comments.length + 1),
      name,
      text,
      updated: now,
      by: "platform-reviewer",
      ...props,
    });
  }
  comment("WhatsApp", "whatsapp", { hits: [{ at: now, count: 142 }] });
  comment("Contact · LINE / WeChat", "加.{0,4}(微|v|vx|line)", {
    mode: "regex",
    auto: true,
    priority: 200,
    hits: [{ at: now, count: 38 }],
  });
  comment("Scam", "scam", {
    mode: "exact",
    platforms: ["Shopee"],
    language: "en",
    priority: 120,
  });
  comment("Refund", "refund", { priority: 150 });
  comment("Fake refund", "fake refund", {
    auto: true,
    scope: "room",
    duration: "session",
    priority: 150,
  });
  comment("Hubungi saya", "hubungi saya", { language: "id" });
  comment("LINE", "line", { enabled: false, language: "th" });
  const rooms = ["C-001", "C-005", "C-011"].flatMap((org) =>
    [false, true].map((ended, i) => ({
      id: "LIVE-" + org.replace("-", "") + "-0" + (i + 1),
      org,
      ended,
    })),
  );
  const day = 86400000;
  function ban(viewer: string, org: string, props: Partial<Ban>) {
    bans.push({
      id: "B-" + (bans.length + 1),
      viewer,
      nickname: "",
      platform: viewer.startsWith("SP") ? "Shopee" : "TikTok",
      scope: "organization",
      org,
      room: "",
      duration: "24h",
      at: now,
      expires: now + day,
      by: "platform-admin",
      reason: "Spam",
      evidence: "",
      ruleId: "",
      ...props,
    });
  }
  ban("TT-88392014", "", {
    scope: "global",
    nickname: "promo_bot_99",
    by: "platform-admin",
    duration: "permanent",
    expires: null,
  });
  ban("SP-772019", "C-001", {
    ruleId: "F-2",
    nickname: "deal_hunter",
    by: "system",
    evidence: "加Ｖ信",
    reason: "Contact · LINE / WeChat",
  });
  ban("SP-772019", "C-001", {
    at: now - 4 * day,
    expires: now - 3 * day,
    nickname: "deal_hunter",
  });
  ban("SP-772019", "C-011", {
    at: now - 8 * day,
    expires: now - 7 * day,
    release: {
      at: now - 8 * day + 3600000,
      by: "platform-operator-b",
      reason: "Verified buyer",
    },
  });
  ban("TT-551023", "C-001", {
    scope: "room",
    room: rooms[0]!.id,
    duration: "session",
    expires: null,
  });
  ban("SP-330911", "C-009", { duration: "permanent", expires: null });
  ban("TT-990412", "C-011", { duration: "7d", expires: now + 7 * day });
  const orgWords: OrgWord[] = [];
  function vocab(
    org: string,
    kind: OrgWord["kind"],
    text: string,
    detail = "",
  ) {
    orgWords.push({
      id: "O-" + (orgWords.length + 1),
      org,
      kind,
      text,
      detail,
    });
  }
  vocab("C-001", "banned", "CompetitorX", "our featured line");
  vocab("C-001", "banned", "去年的双十一", "本季活动");
  vocab("C-001", "banned", "old promotion", "current offer");
  vocab("C-001", "allowed", "第一代", "产品型号备案");
  vocab("C-001", "allowed", "best ever", "演示白名单豁免");
  vocab("C-001", "allowed", "Vitamin C");
  vocab("C-002", "banned", "expired coupon", "seasonal offer");
  vocab("C-002", "allowed", "第一道");
  return { words, comments, bans, rooms, orgWords };
}
