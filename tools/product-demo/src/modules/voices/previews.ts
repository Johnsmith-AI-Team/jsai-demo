import type { VoiceData, Sound, PublicVoice, Preview, Option } from "./types";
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
// Static review audio is shared. Keep the script with each cached result; baseline speed fields remain optional for P1.5.
export function synthesized(o: Option, at: number): Preview {
  const lang = previewLanguage(o.code);
  return {
    state: "success",
    at,
    failures: 0,
    script: o.script,
    seconds: durations[lang],
    src: "/jsai-demo/design/voices/" + lang + ".mp3",
  };
}
export function resolvePublicPlayback(v: PublicVoice, targetLang: string) {
  if (targetLang && v.previews[targetLang]?.src)
    return { code: targetLang, fallback: false };
  if (v.previews[v.lang]?.src)
    return {
      code: v.lang,
      fallback: !!targetLang && targetLang !== v.lang,
    };
  return { code: targetLang || v.lang, fallback: false };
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
  if (fault || !option.script.trim()) {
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
  } else v.previews[lang] = synthesized(option, at);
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
