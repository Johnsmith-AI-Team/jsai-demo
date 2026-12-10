export type Lang = "zh" | "en" | "ja";
export type Localized = { en: string; zh: string; ja: string };
export type Dictionary = "languages" | "styles" | "accents" | "regions";
export type Option = {
  code: string;
  name: Localized;
  enabled: boolean;
  weight: number;
  script: string;
  samples: string[];
};
export type Clip = {
  name: string;
  seconds: number;
  bytes: number;
  key?: string;
  sample?: Lang;
  wave?: number[];
};
export type Gender = "female" | "male";
export type Preview = {
  state: "generating" | "success" | "error" | "stopped";
  failures: number;
  at: number;
  due?: number;
  fault?: boolean;
  error?: string;
  script?: string;
  speed?: number[];
  seconds?: number;
  src?: string;
};
export type Sound = {
  id: string;
  lang: string;
  gender: Gender;
  previews: Record<string, Preview>;
  updated: number;
  due?: number;
  provider: string;
  providerId: string;
};
export type PublicTrainFields = {
  name: string;
  gender: Gender;
  lang: string;
  clip?: Clip;
};
export type PublicFields = {
  name: string;
  note: string;
  accent: string;
  styles: string[];
  languages: string[];
  customers: string[];
  groups: string[];
  limited: boolean;
  weight: number;
  clip?: Clip;
  lang: string;
  gender: Gender;
  providerId: string;
};
export type PublicVoice = Sound &
  PublicFields & {
    status: "queued" | "training" | "ready" | "failed";
    publish: "published" | "unpublished" | "offline";
    reason?: string;
    error?: string;
    hosts: number;
    live: number;
    planned: number;
    fault?: boolean;
    failLang?: string;
  };
export const statuses = [
  "pending",
  "queued",
  "training",
  "exception",
  "ready",
  "rejected",
  "failed",
  "withdrawn",
  "disabled",
  "blocked",
  "closed",
] as const;
export type Status = (typeof statuses)[number];
export type Operator = {
  id: string;
  name: string;
  org: string;
  agency?: string;
  email: string;
};
export type Step = {
  kind: Status | "retry" | "resume" | "unblock";
  at: number;
  by: Operator;
  reason?: string;
  internal?: string;
};
export type Application = Sound & {
  voice: string;
  org: string;
  name: string;
  description: string;
  author: Operator;
  at: number;
  status: Status;
  clip: Clip;
  events: Step[];
  fault?: "timeout" | "fatal";
  retries: number;
  expiredReturn?: boolean;
  live?: number;
  planned?: number;
};
export type Notice = {
  id: string;
  request: string;
  org: string;
  name: string;
  at: number;
  message: string;
  recipients: string[];
};
export type VoiceData = Record<Dictionary, Option[]> & {
  requests: Application[];
  public: PublicVoice[];
  favorites: Record<string, string[]>;
  daily: Record<string, number>;
  read: Record<string, string[]>;
  notices: Notice[];
  serial: number;
};
export type Workspace = { org: string; source: string; email: string };
export const provider = "softsugar_minimax";
export const system: Operator = {
  id: "system",
  org: "platform",
  name: "system",
  email: "",
};
export const previewLanguage = (s?: string): Lang =>
  s?.startsWith("zh") ? "zh" : s?.startsWith("ja") ? "ja" : "en";
export const localized = (x: Localized | string, locale: string) =>
  typeof x === "string" ? x : x[previewLanguage(locale)] || x.en;
export const sampleClip = (lang: string, name = "studio-sample.wav"): Clip => ({
  name,
  sample: previewLanguage(lang),
  seconds: 36,
  bytes: 1152078,
});
export const sampleUrl = (lang: Lang) =>
  "/jsai-demo/design/voices/source-" + lang + ".wav";
export function checkClip(c: Clip | null | undefined) {
  if (!c) return "missingFile";
  if (!/\.(mp3|aac|wav|mp4)$/i.test(c.name)) return "fileType";
  if (
    !Number.isFinite(c.bytes) ||
    c.bytes <= 0 ||
    c.bytes > (/\.mp4$/i.test(c.name) ? 100 : 20) * 1024 ** 2
  )
    return "fileSize";
  if (!Number.isFinite(c.seconds) || c.seconds < 29.5 || c.seconds > 240.5)
    return "fileLength";
  if (c.wave && !c.wave.some((x) => x > 8)) return "silent";
  return null;
}
export const enabled = (items: Option[]) =>
  items.filter((o) => o.enabled).sort((a, b) => b.weight - a.weight);
export const defaultLanguage = (data: VoiceData, lang: string) =>
  enabled(data.languages).find(
    (x) => x.code === (lang === "zh" ? "zh-CN" : lang),
  )?.code ??
  enabled(data.languages)[0]?.code ??
  "";
