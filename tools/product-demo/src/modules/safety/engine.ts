import { RE2JS } from "re2js";
import type { Mode, SafetyData, Word } from "./data";

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const latinStart = /^[\p{Script=Latin}0-9]/u;
const latinEnd = /[\p{Script=Latin}0-9]\p{M}*$/u;
const wordChar = /[\p{L}\p{N}\p{M}]/u;
const zeroWidth = /[\u200B-\u200D\uFEFF\u00AD]/gu;
const foldWidth = (text: string) =>
  text
    .replace(zeroWidth, "")
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, " ")
    .normalize("NFC");
const foldCase = (text: string) =>
  text.replace(/\p{Script=Latin}/gu, (c) => c.toLowerCase());
export type Span = { start: number; end: number };
export type Context = {
  platform: string;
  country: string;
  language: string;
  org: string;
};

// Track UTF-16 offsets (the units used by String.slice) through composition,
// width folding, expanding case mappings and collapsed runs of whitespace.
function project(raw: string, regex: boolean, comment: boolean) {
  let text = "",
    inSpace = false;
  const starts: number[] = [],
    ends: number[] = [];
  for (const { segment, index } of graphemes.segment(raw)) {
    let part = foldWidth(segment);
    if (!part) continue;
    const space = !regex && (comment ? /^\s+$/u : /^[^\S\r\n]+$/u).test(part);
    if (space && inSpace) {
      ends[ends.length - 1] = index + segment.length;
      continue;
    }
    inSpace = space;
    if (!regex) part = space ? " " : foldCase(part);
    text += part;
    for (let n = 0; n < part.length; n++) {
      starts.push(index);
      ends.push(index + segment.length);
    }
  }
  return { text, starts, ends };
}
export const normalize = (text: string) =>
  foldCase(foldWidth(text))
    .replace(/[^\S\r\n]+/gu, " ")
    .trim();
// Inspect only operators. Quoted literals, escaped characters and character
// classes can contain parentheses and quantifiers as ordinary text.
function riskyOperators(pattern: string) {
  const groups = [false];
  let inClass = false;
  let quoted = false;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (quoted) {
      if (pattern.startsWith("\\E", i)) {
        quoted = false;
        i++;
      }
    } else if (c === "\\") {
      const escaped = pattern[++i] ?? "";
      if (
        !inClass &&
        (/^[1-9]$/.test(escaped) || (escaped === "k" && pattern[i + 1] === "<"))
      )
        return true;
      if (!inClass && escaped === "Q") quoted = true;
    } else if (inClass) {
      if (c === "]") inClass = false;
    } else if (c === "[") inClass = true;
    else if (c === "(") groups.push(false);
    else if (c === ")" && groups.length > 1) {
      if (groups.pop()) {
        if (/^(?:[+*]|\{\d)/u.test(pattern.slice(i + 1))) return true;
        groups[groups.length - 1] = true;
      }
    } else if (
      c === "+" ||
      c === "*" ||
      (c === "{" && /\d/.test(pattern[i + 1] ?? ""))
    ) {
      groups[groups.length - 1] = true;
    }
  }
  return false;
}
function compilePattern(pattern: string) {
  if ([...pattern].length > 200) return "lengthRegex";
  if (riskyOperators(pattern)) return "unsafeRegex";
  try {
    const compiled = RE2JS.compile(pattern, RE2JS.CASE_INSENSITIVE);
    // Boundaries can match zero characters only next to a word or newline.
    for (const sample of ["", " a!\na "]) {
      const matches = compiled.matcher(sample);
      while (matches.find())
        if (matches.start() === matches.end()) return "emptyRegex";
    }
    return compiled;
  } catch {
    return "invalidRegex";
  }
}
export function regexError(pattern: string) {
  const compiled = compilePattern(pattern);
  return typeof compiled === "string" ? compiled : "";
}
export function termError(input: string) {
  const text = normalize(input);
  return !text ||
    [...input.trim()].length > 100 ||
    !/[\p{L}\p{N}]/u.test(text) ||
    /^[\p{Script=Latin}0-9]\p{M}*$/u.test(text)
    ? "invalidTerm"
    : "";
}
export function matcher(raw: string, comment = false) {
  let simple: ReturnType<typeof project> | undefined;
  let regex: ReturnType<typeof project> | undefined;
  return (term: string, mode: Mode): Span[] => {
    const map =
      mode === "regex"
        ? (regex ??= project(raw, true, comment))
        : (simple ??= project(raw, false, comment));
    const spans: Span[] = [];
    function add(i: number, j: number) {
      if (j > i) spans.push({ start: map.starts[i]!, end: map.ends[j - 1]! });
    }
    if (mode === "regex") {
      const compiled = compilePattern(term);
      if (typeof compiled === "string") return [];
      const m = compiled.matcher(map.text);
      while (m.find()) add(m.start(), m.end());
    } else {
      const needle = comment
          ? normalize(term).replace(/\s+/gu, " ")
          : normalize(term),
        hay = map.text;
      if (!needle || (mode === "exact" && hay.trim() !== needle)) return [];
      let i = hay.indexOf(needle);
      while (i >= 0) {
        const end = i + needle.length;
        const left =
          i > 0 &&
          latinStart.test(needle) &&
          /[\p{L}\p{N}\p{M}]$/u.test(hay.slice(Math.max(0, i - 2), i));
        const right =
          end < hay.length &&
          latinEnd.test(needle) &&
          wordChar.test(String.fromCodePoint(hay.codePointAt(end)!));
        const ok = mode !== "whole_word" || (!left && !right);
        // A case expansion or decomposed accent is still one original letter.
        const cutsLetter =
          (latinStart.test(needle) && map.starts[i] === map.starts[i - 1]) ||
          (latinEnd.test(needle) && map.ends[end - 1] === map.ends[end]);
        if (ok && !cutsLetter) add(i, end);
        i = hay.indexOf(needle, i + 1);
      }
    }
    return spans;
  };
}
export const inDimension = (values: string[], value: string) =>
  !values.length || values.some((v) => v.toLowerCase() === value.toLowerCase());
type Match = Span & {
  id: string;
  term: string;
  mode: Mode;
  source: "platform" | "org_banned";
  category: string;
  replacement: string;
  specificity: number;
  updated: number;
  exempt: boolean;
  note: string;
  scope: string[];
};
export function detect(data: SafetyData, ctx: Context, text: string) {
  const find = matcher(text),
    org = data.orgWords.filter((r) => r.org === ctx.org);
  const allows = org.filter((r) => r.kind === "allowed");
  const allowedKeys = new Set(allows.map((r) => normalize(r.text)));
  const covers = allows.flatMap((r) => find(r.text, "whole_word"));
  const matched_rules: Match[] = [];
  for (const r of data.words) {
    if (
      !r.enabled ||
      r.deleted ||
      !inDimension(r.platforms, ctx.platform) ||
      !inDimension(r.countries, ctx.country) ||
      (r.language && r.language !== ctx.language)
    )
      continue;
    for (const span of find(r.text, r.mode))
      matched_rules.push({
        ...span,
        id: r.id,
        term: r.text,
        mode: r.mode,
        source: "platform",
        category: r.category,
        replacement: r.replacement,
        note: r.note,
        scope: [...r.platforms, ...r.countries, r.language].filter(Boolean),
        specificity: [
          r.platforms.length,
          r.countries.length,
          r.language,
        ].filter(Boolean).length,
        updated: r.updated,
        exempt:
          allowedKeys.has(normalize(text.slice(span.start, span.end))) ||
          covers.some((a) => a.start <= span.start && a.end >= span.end),
      });
  }
  for (const r of org.filter((r) => r.kind === "banned")) {
    for (const span of find(r.text, "whole_word"))
      matched_rules.push({
        ...span,
        id: r.id,
        term: r.text,
        mode: "whole_word",
        source: "org_banned",
        category: "org_banned",
        replacement: r.detail,
        specificity: 4,
        updated: 0,
        exempt: false,
        note: "",
        scope: [ctx.org],
      });
  }
  const groups: { start: number; end: number; rules: Match[] }[] = [];
  for (const hit of matched_rules
    .filter((h) => !h.exempt)
    .sort((a, b) => a.start - b.start || b.end - a.end)) {
    const last = groups.at(-1);
    if (last && last.end > hit.start) {
      last.end = Math.max(last.end, hit.end);
      last.rules.push(hit);
    } else groups.push({ start: hit.start, end: hit.end, rules: [hit] });
  }
  const highlights = groups.map(({ start, end, rules }) => {
    rules.sort(
      (a, b) =>
        b.specificity - a.specificity ||
        Number(!!b.replacement) - Number(!!a.replacement) ||
        b.updated - a.updated ||
        a.id.localeCompare(b.id),
    );
    const main = rules[0]!;
    const suggestion =
      rules.find((r) => r.start === start && r.end === end && r.replacement)
        ?.replacement ?? "";
    return {
      start,
      end,
      matched_text: text.slice(start, end),
      primary_source_type: main.source,
      can_add_whitelist: main.source === "platform",
      suggested_replacement: suggestion,
      partial_replacement: !suggestion && rules.some((r) => !!r.replacement),
      risk_category: main.category,
      has_regex_hit: rules.some((r) => r.mode === "regex"),
      hit_count: rules.length,
    };
  });
  const parts: string[] = [];
  let cursor = 0;
  for (const h of highlights) {
    if (h.has_regex_hit || !h.suggested_replacement) continue;
    parts.push(text.slice(cursor, h.start), h.suggested_replacement);
    cursor = h.end;
  }
  parts.push(text.slice(cursor));
  return {
    status: highlights.length ? "flagged" : "passed",
    highlights,
    matched_rules,
    preview: parts.join(""),
    exemptCount: new Set(
      matched_rules.filter((r) => r.exempt).map((r) => r.start + "-" + r.end),
    ).size,
  };
}
export function replacementConflicts(rule: Word, words: Word[]) {
  if (!rule.replacement) return [];
  const find = matcher(rule.replacement);
  const overlap = (a: string[], b: string[]) =>
    !a.length || !b.length || a.some((v) => inDimension(b, v));
  return words.filter(
    (r) =>
      r.id !== rule.id &&
      !r.deleted &&
      r.enabled &&
      overlap(r.platforms, rule.platforms) &&
      overlap(r.countries, rule.countries) &&
      (!r.language || !rule.language || r.language === rule.language) &&
      find(r.text, r.mode).length,
  );
}
