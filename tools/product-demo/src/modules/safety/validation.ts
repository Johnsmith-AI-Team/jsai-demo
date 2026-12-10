import { customerChannels, customerMarkets } from "../../shared/data/fixtures";
import type { AccessData } from "../../shared/scenario/admin-access-model";
import { categories, type OrgWord, type Rule } from "./data";
import { matcher, normalize, regexError, termError } from "./engine";
import { durations } from "./inbound";
export const countries = [...new Set<string>(customerMarkets.map((r) => r[0]))];
export function codes(values: string[]) {
  return [
    ...new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean)),
  ].sort();
}
function canonicalCodes(values: string[], allowed: string[]) {
  return codes(values).map(
    (code) => allowed.find((v) => v.toLowerCase() === code) ?? code,
  );
}
export function canonicalRule(s: AccessData, rule: Rule): Rule {
  const language = rule.language.trim();
  const dims = {
    platforms: canonicalCodes(rule.platforms, customerChannels),
    language:
      s.voices.languages.find(
        (l) => l.code.toLowerCase() === language.toLowerCase(),
      )?.code ?? language,
  };
  return rule.kind === "word"
    ? { ...rule, ...dims, countries: canonicalCodes(rule.countries, countries) }
    : { ...rule, ...dims };
}
export function ruleKey(r: Rule) {
  return JSON.stringify([
    r.mode === "regex" ? r.text : normalize(r.text),
    r.mode,
    codes(r.platforms),
    r.kind === "word" ? codes(r.countries) : [],
    r.language.trim().toLowerCase(),
  ]);
}
export function ruleError(s: AccessData, r: Rule, previous?: Rule) {
  if (!r.text.trim()) return "invalidTerm";
  const issue =
    r.mode === "regex"
      ? regexError(r.text)
      : r.kind === "word"
        ? termError(r.text)
        : [...r.text].length > 200
          ? "lengthRegex"
          : "";
  if (issue) return issue;
  if (r.platforms.some((p) => !customerChannels.includes(p)))
    return "badPlatform";
  if (
    r.language &&
    r.language !== previous?.language &&
    !s.voices.languages.some((l) => l.code === r.language && l.enabled)
  )
    return "badLanguage";
  if (r.note.length > 300) return "longNote";
  if (r.kind === "word") {
    if (
      !["regex", "contains", "whole_word"].includes(r.mode) ||
      !categories.some((c) => c === r.category)
    )
      return "badCategory";
    if (r.countries.some((c) => !countries.includes(c))) return "badCountry";
    if (
      r.replacement.length > 100 ||
      (r.replacement && matcher(r.replacement)(r.text, r.mode).length)
    )
      return "badReplacement";
  } else {
    if (
      !["regex", "contains", "exact"].includes(r.mode) ||
      !r.name.trim() ||
      r.name.length > 60
    )
      return "badName";
    if (!Number.isInteger(r.priority) || r.priority < 1 || r.priority > 999)
      return "badPriority";
    if (
      r.auto &&
      (!["organization", "room"].includes(r.scope) ||
        !durations(r.scope, true).includes(r.duration))
    )
      return "badDuration";
  }
  return "";
}
export type Row<T> = { line: number; value: T; error?: string };
export type Checked<T> = Row<T> & { issue: string; duplicate: boolean };
export function inspectRules(
  s: AccessData,
  rows: Row<Rule>[],
): Checked<Rule>[] {
  const existing = new Map(
    [...s.safety.words, ...s.safety.comments]
      .filter((r) => !r.deleted)
      .map((r) => [r.kind + ruleKey(r), r.id]),
  );
  return rows.map((row) => {
    const r = canonicalRule(s, row.value),
      key = r.kind + ruleKey(r);
    const issue = row.error || ruleError(s, r);
    const duplicate = !issue && existing.has(key);
    if (!issue && !duplicate) existing.set(key, r.id);
    return {
      ...row,
      value: r,
      issue: issue || (duplicate ? "duplicate" : ""),
      duplicate,
    };
  });
}
export function orgError(rows: OrgWord[], r: OrgWord) {
  const issue = termError(r.text);
  if (issue) return issue;
  const pool = rows.filter((o) => o.org === r.org && o.id !== r.id);
  const other = pool.find((o) => normalize(o.text) === normalize(r.text));
  if (other)
    return other.kind === r.kind
      ? "duplicate"
      : other.kind === "allowed"
        ? "inAllowed"
        : "inBanned";
  if (pool.filter((o) => o.kind === r.kind).length >= 500) return "quota";
  if (r.kind === "allowed") return r.detail.length > 120 ? "longNote" : "";
  return r.detail.length > 100 ||
    (r.detail && matcher(r.detail)(r.text, "whole_word").length)
    ? "badReplacement"
    : "";
}
export function pasteLine(line: string, regex = false) {
  if (regex) return [line, ""] as const;
  const split = line.indexOf("|");
  return split < 0
    ? ([line.trim(), ""] as const)
    : ([line.slice(0, split).trim(), line.slice(split + 1).trim()] as const);
}
