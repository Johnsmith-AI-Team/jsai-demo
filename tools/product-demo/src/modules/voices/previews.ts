import type { VoiceData, Sound, Preview, Option } from "./types";
import { previewLanguage } from "./types";
import { durations } from "./waveforms";
export const byChar = (lang: string) => /^(zh|ja|th)(-|$)/.test(lang);
export function quotaKey(org: string, at: number, zone?: string) {
  return org + "/" + dayInZone(at, zone);
}
function dayInZone(at: number, zone?: string) {
  try {
    return new Intl.DateTimeFormat("sv-SE", { timeZone: zone || "UTC" }).format(
      at,
    );
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}
// A replacement is provisional. Keep the last usable recording and its original script together.
function cached(p?: Preview) {
  if (p?.src)
    return { src: p.src, seconds: p.seconds, script: p.script, speed: p.speed };
  return {};
}
export function previewEnabled(data: VoiceData, v: Sound, code: string) {
  return (
    data.languages.some((o) => o.code === code && o.enabled) &&
    (!("languages" in v) ||
      (Array.isArray(v.languages) && v.languages.includes(code))) &&
    (!("status" in v) || v.status === "ready")
  );
}
// Static review audio is shared. Keep the script and the three simulated speed measurements with each cached result.
export function synthesized(o: Option, at: number, id: string): Preview {
  const lang = previewLanguage(o.code);
  const unit = byChar(o.code);
  const base = (unit ? 4 : 2.4) + (id.charCodeAt(id.length - 1) % 7) * 0.1;
  const speeds = o.samples.map((sample, i) => {
    const count = unit
      ? Array.from(sample.replace(/[\p{P}\s]/gu, "")).length
      : sample.trim().split(/\s+/).length;
    const seconds = Math.max(
      0.1,
      Math.round((count / (base + (i - 1) * 0.2)) * 10) / 10,
    );
    return count / seconds;
  });
  const speed = [
    Math.min(...speeds),
    speeds.reduce((a, b) => a + b, 0) / speeds.length,
    Math.max(...speeds),
  ].map((n) => Number(n.toFixed(1)));
  return {
    state: "success",
    at,
    failures: 0,
    speed,
    script: o.script,
    seconds: durations[lang],
    src: "/jsai-demo/design/voices/" + lang + ".mp3",
  };
}
export function startPreview(
  v: Sound,
  lang: string,
  at: number,
  fault = false,
) {
  v.previews[lang] = {
    ...cached(v.previews[lang]),
    state: "generating",
    at,
    failures: 0,
    due: at + 850,
    fault,
  };
}
export function fill(
  v: Sound,
  languages: string[],
  at: number,
  fault?: string,
) {
  for (const lang of languages)
    if (!v.previews[lang]) startPreview(v, lang, at, fault === lang);
}
export function attempt(
  data: VoiceData,
  v: Sound,
  lang: string,
  at: number,
  fault: boolean,
  automatic: boolean,
) {
  const old = v.previews[lang],
    option = data.languages.find((o) => o.code === lang);
  if (!option || old?.state === "stopped") return;
  if (fault || !option.samples.length) {
    const failures = (old?.failures ?? 0) + 1;
    v.previews[lang] = {
      ...cached(old),
      at,
      failures,
      state: failures >= 5 ? "stopped" : "error",
      error: "synthesisError",
      fault,
      due: automatic && failures < 5 ? at + 950 : undefined,
    };
  } else v.previews[lang] = synthesized(option, at, v.id);
}
export function nextDeadline(data: VoiceData) {
  let due = Infinity;
  for (const v of [...data.public, ...data.requests]) {
    if (v.due) due = Math.min(due, v.due);
    for (const [lang, p] of Object.entries(v.previews))
      if (p.due && p.state !== "stopped" && previewEnabled(data, v, lang))
        due = Math.min(due, p.due);
  }
  return due;
}
