"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ShieldAlert, ShieldBan, ShieldCheck } from "lucide-react";
import { Dialog } from "../admin/management-ui";
import { customerChannels } from "../../shared/data/fixtures";
import type { CustomerAccount } from "../../shared/scenario/admin-access-model";
import { defaultLanguage } from "../voices/types";
import { detect, matcher, type Span } from "./engine";
import { LivePreview } from "./live-preview";
import { permitted, visibleBans } from "./actions";
import { decide } from "./inbound";
import { countries } from "./validation";
import { Listing, Select, LinkButton, type SafetyUI } from "./ui";
import type { Ban, Comment } from "./data";
function Verdict({
  tone,
  children,
}: {
  tone: "clear" | "warn" | "block";
  children: ReactNode;
}) {
  const Icon = { clear: ShieldCheck, warn: ShieldAlert, block: ShieldBan }[
    tone
  ];
  return (
    <div role="status" aria-live="polite">
      <h3 key={tone} className="sf-verdict" data-tone={tone}>
        <Icon size={18} aria-hidden="true" />
        {children}
      </h3>
    </div>
  );
}
// Re-evaluate an open simulation at the next expiry, including after a tab sleeps.
function useBanClock(bans: Ban[]) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const next = bans.reduce(
      (at, b) =>
        b.expires !== null && !b.release && b.expires > now
          ? Math.min(at, b.expires)
          : at,
      Infinity,
    );
    const timer = Number.isFinite(next)
      ? window.setTimeout(
          refresh,
          Math.max(0, Math.min(2147483647, next - Date.now())),
        )
      : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [bans, now]);
  return now;
}
export function MarkedText({
  text,
  spans,
}: {
  text: string;
  spans: (Span & { muted?: boolean; title?: string })[];
}) {
  const cuts = [
    ...new Set([0, text.length, ...spans.flatMap((s) => [s.start, s.end])]),
  ].sort((a, b) => a - b);
  const byStart = (a: Span, b: Span) => a.start - b.start;
  const active = spans.filter((s) => !s.muted).sort(byStart);
  const muted = spans.filter((s) => s.muted).sort(byStart);
  let a = 0,
    m = 0;
  const parts: ReactNode[] = [];
  for (let i = 1; i < cuts.length; i++) {
    const start = cuts[i - 1]!,
      end = cuts[i]!,
      part = text.slice(start, end);
    while (a < active.length && active[a]!.end <= start) a++;
    while (m < muted.length && muted[m]!.end <= start) m++;
    const effective = active[a],
      exempt = muted[m];
    const hit =
      effective && effective.start <= start
        ? effective
        : exempt && exempt.start <= start
          ? exempt
          : undefined;
    parts.push(
      hit ? (
        <mark
          key={start}
          title={hit.title}
          data-exempt={hit.muted || undefined}
        >
          {part}
        </mark>
      ) : (
        part
      ),
    );
  }
  return <p className="sf-script">{parts}</p>;
}
const scripts = [
  "Our Ｂｅｓｔ   Ever glass bottle is １００％ natural. Ask CompetitorX on WhatsApp.",
  "这是第一代升级款。第一名可享去年的双十一优惠，加Ｖ信了解详情。",
  "Dijamin sembuh. WhatsApp kami!",
  "Sản phẩm trị dứt điểm.",
];
export function ScriptTest({
  ui,
  customer,
  close,
}: {
  ui: SafetyUI;
  customer?: CustomerAccount;
  close: () => void;
}) {
  const { t, data, languages } = ui,
    [platform, setPlatform] = useState(
      customer?.settings.channels[0] ?? customerChannels[0]!,
    ),
    [country, setCountry] = useState(customer?.country ?? countries[0]!),
    [language, setLanguage] = useState(
      defaultLanguage(data.voices, customer?.lang ?? "en"),
    ),
    [org, setOrg] = useState(customer?.id ?? ""),
    [text, setText] = useState(""),
    [ran, run] = useState(false);
  const activeLanguage = languages.includes(language)
    ? language
    : (languages[0] ?? "");
  const scopedOrg =
    customer?.id ?? (ui.customers.some((c) => c.id === org) ? org : "");
  const result = useMemo(() => {
    if (!ran || !text.trim() || !activeLanguage) return;
    try {
      return detect(
        data.safety,
        { platform, country, language: activeLanguage, org: scopedOrg },
        text,
      );
    } catch {
      return null;
    }
  }, [ran, text, platform, country, activeLanguage, scopedOrg, data.safety]);
  const spans =
    result?.highlights.map((h) => ({
      ...h,
      title: [
        t(h.primary_source_type === "platform" ? "platformWord" : "org_banned"),
        t(h.risk_category),
        h.suggested_replacement,
      ]
        .filter(Boolean)
        .join(" · "),
    })) ?? [];
  return (
    <Dialog wide title={t(customer ? "selfTest" : "simulate")} close={close}>
      <div className="sf-grid">
        <Select
          label={t("platform")}
          items={customerChannels}
          value={platform}
          set={setPlatform}
        />
        <Select
          searchable label={t("country")}
          items={countries}
          name={ui.countryName}
          value={country}
          set={setCountry}
        />
        <Select
          searchable label={t("language")}
          items={languages}
          name={ui.langName}
          value={activeLanguage}
          empty={languages.length ? undefined : t("noEnabledLanguage")}
          disabled={!languages.length}
          set={setLanguage}
        />
        {!customer && (
          <Select
            searchable label={t("organization")}
            items={ui.customers.map((c) => c.id)}
            name={(id) =>
              ui.customers.find((c) => c.id === id)!.name + " · " + id
            }
            disabled={!ui.customers.length}
            value={scopedOrg}
            empty={t("platformOnly")}
            set={setOrg}
          />
        )}
      </div>
      {!customer && !ui.customers.length && <small>{t("noScope")}</small>}
      <label>
        {t("script")}
        <textarea
          rows={4}
          maxLength={5000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="sf-links">
        {scripts.map((sample, i) => (
          <LinkButton
            key={i}
            onClick={() => {
              setText(sample);
              if (!customer) {
                const locale = ["en", "zh-CN", "id", "vi"][i]!;
                if (languages.includes(locale)) setLanguage(locale);
                setCountry(["SG", "SG", "ID", "VN"][i]!);
                setPlatform(i === 2 ? "TikTok" : "Shopee");
              }
            }}
          >
            {t("example", { n: i + 1 })}
          </LinkButton>
        ))}
        <button
          className="sf-primary"
          type="button"
          disabled={!activeLanguage || !text.trim()}
          onClick={() => run(true)}
        >
          {t("run")}
        </button>
      </div>
      {result === null && <p role="alert">{t("unavailable")}</p>}
      {result && (
        <section className="sf-results">
          <Verdict tone={result.highlights.length ? "warn" : "clear"}>
            {result.highlights.length
              ? t("flagged", { n: result.highlights.length })
              : t("passed")}
          </Verdict>
          <small>
            {t("platformHits", {
              n: result.highlights.filter(
                (h) => h.primary_source_type === "platform",
              ).length,
            })}{" "}
            ·{" "}
            {t("orgHits", {
              n: result.highlights.filter(
                (h) => h.primary_source_type === "org_banned",
              ).length,
            })}{" "}
            · {t("exemptCount", { n: result.exemptCount })}
          </small>
          <MarkedText
            text={text}
            spans={[
              ...spans,
              ...result.matched_rules
                .filter((r) => r.exempt)
                .map((r) => ({ ...r, muted: true, title: t("exempt") })),
            ]}
          />
          {customer ? (
            result.highlights.map((h) => (
              <p key={h.start}>
                <b>{h.matched_text}</b> ·{" "}
                {t(
                  h.primary_source_type === "platform"
                    ? "platformWord"
                    : "org_banned",
                )}{" "}
                · {t(h.risk_category)} · {h.suggested_replacement || "—"}
              </p>
            ))
          ) : (
            <>
              <Listing
                label={t("matches")}
                selected={[]}
                criteria={JSON.stringify([
                  text,
                  platform,
                  country,
                  activeLanguage,
                  scopedOrg,
                ])}
                columns={[
                  "text",
                  "source",
                  "mode",
                  "scope",
                  "category",
                  "state",
                  "replacement",
                  "note",
                ].map((k) => t(k))}
                rows={result.matched_rules.map((r, i) => ({
                  id: r.id + "-" + i,
                  cells: () => [
                    r.term + " · " + r.id,
                    t(r.source === "platform" ? "platformWord" : "org_banned"),
                    t(r.mode),
                    r.scope.join(" · ") || t("all"),
                    t(r.category),
                    t(r.exempt ? "exempt" : "effective"),
                    r.replacement || "—",
                    r.note || "—",
                  ],
                }))}
              />
              <LivePreview
                data={data.safety}
                ctx={{
                  platform,
                  country,
                  language: activeLanguage,
                  org: scopedOrg,
                }}
                text={text}
              />
              <h3>{t("preview")}</h3>
              <p className="sf-script">{result.preview}</p>
              {result.highlights.some((h) => h.partial_replacement) && (
                <small>{t("mixedOverlap")}</small>
              )}
              {result.highlights.some((h) => h.has_regex_hit) && (
                <small>{t("rewrite")}</small>
              )}
            </>
          )}
        </section>
      )}
    </Dialog>
  );
}
export function CommentTest({
  ui,
  rule: initialRule,
  close,
}: {
  ui: SafetyUI;
  rule?: Comment;
  close: () => void;
}) {
  const { t, data } = ui;
  const rule =
    initialRule && data.safety.comments.find((r) => r.id === initialRule.id);
  const [text, set] = useState(initialRule?.text ?? ""),
    [platform, setPlatform] = useState(customerChannels[0]!),
    [language, setLang] = useState(ui.languages[0] ?? ""),
    [ran, run] = useState(false),
    [org, setOrg] = useState(""),
    [viewer, setViewer] = useState(""),
    [room, setRoom] = useState("");
  const validCustomers = ui.customers.filter((c) => !c.disabled && !c.voided);
  const activeLanguage = ui.languages.includes(language)
    ? language
    : (ui.languages[0] ?? "");
  const scopedOrg = validCustomers.some((c) => c.id === org) ? org : "";
  const rooms = data.safety.rooms.filter(
    (r) => r.org === scopedOrg && !r.ended,
  );
  const scopedRoom = rooms.some((r) => r.id === room) ? room : "";
  const input = {
    text,
    platform,
    language: activeLanguage,
    viewer: viewer.trim(),
    org: scopedOrg,
    room: scopedRoom,
  };
  const now = useBanClock(data.safety.bans);
  const lines = text.split(/\r?\n/).filter((v) => v.trim());
  const result =
    ran &&
    text.trim() &&
    activeLanguage &&
    !initialRule &&
    decide({ ...data.safety, bans: visibleBans(data, ui.id) }, input, now);
  return (
    <Dialog wide title={t(rule ? "singleTest" : "testComments")} close={close}>
      {rule ? (
        <>
          <strong>
            {rule.name} ·{" "}
            {t(
              rule.deleted ? "deleted" : rule.enabled ? "enabled" : "disabled",
            )}
          </strong>
          <code>{rule.text}</code>
          <small>
            {t(rule.mode)} · {rule.platforms.join(" · ") || t("allPlatforms")} ·{" "}
            {rule.language ? ui.langName(rule.language) : t("allLanguages")} ·{" "}
            {t("priority")} {rule.priority}
          </small>
          <small>
            {t(rule.auto ? "autoBan" : "filterOnly")}
            {rule.auto && " · " + t(rule.scope) + " · " + t(rule.duration)}
          </small>
          <small>{t("singleHint")}</small>
        </>
      ) : (
        <div className="sf-grid">
          <Select
            label={t("platform")}
            value={platform}
            set={setPlatform}
            items={customerChannels}
          />
          <Select
            searchable label={t("language")}
            value={activeLanguage}
            empty={ui.languages.length ? undefined : t("noEnabledLanguage")}
            disabled={!ui.languages.length}
            set={setLang}
            items={ui.languages}
            name={ui.langName}
          />
        </div>
      )}
      {!rule && (
        <details>
          <summary>{t("viewerContext")}</summary>
          <div className="sf-grid">
            <Select
              searchable label={t("organization")}
              items={validCustomers.map((c) => c.id)}
              name={(id) => validCustomers.find((c) => c.id === id)!.name}
              empty={t("choose")}
              value={scopedOrg}
              set={(id) => {
                setOrg(id);
                setRoom("");
              }}
            />
            <Select
              searchable label={t("roomId")}
              items={rooms.map((r) => r.id)}
              value={scopedRoom}
              set={setRoom}
              empty={t("choose")}
            />
            <label>
              {t("viewer")}
              <input
                value={viewer}
                maxLength={100}
                onChange={(e) => setViewer(e.target.value)}
              />
            </label>
          </div>
        </details>
      )}
      <label>
        {t("commentText")}
        <textarea
          rows={4}
          maxLength={5000}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="sf-links">
        {["ＷｈａｔｓＡｐｐ", "加Ｖ信", "fake refund"].map((v, i) => (
          <LinkButton key={v} onClick={() => set(v)}>
            {t("example", { n: i + 1 })}
          </LinkButton>
        ))}
        <button
          className="sf-primary"
          type="button"
          disabled={
            !text.trim() ||
            (initialRule ? !rule || lines.length > 5 : !activeLanguage)
          }
          onClick={() => run(true)}
        >
          {t("run")}
        </button>
      </div>
      {ran &&
        rule &&
        lines.length <= 5 &&
        lines.map((line, i) => {
          const spans = matcher(line, true)(rule.text, rule.mode);
          return (
            <div className="sf-results" key={i}>
              <b>{t(spans.length ? "hit" : "miss")}</b>
              <MarkedText text={line} spans={spans} />
            </div>
          );
        })}
      {result && (
        <section className="sf-results">
          <Verdict
            tone={
              result.action === "pass"
                ? "clear"
                : result.action === "filterOnly"
                  ? "warn"
                  : "block"
            }
          >
            {t(result.action)}
          </Verdict>
          {result.winner && permitted(data, ui.id, "safety.ban_manage") && (
            <button
              type="button"
              className="mg-link"
              disabled={
                !viewer.trim() ||
                !scopedOrg ||
                (result.winner?.auto &&
                  result.winner.scope === "room" &&
                  !scopedRoom)
              }
              onClick={async () => {
                const outcome = await ui.run({ type: "receive", input });
                if (outcome.error) ui.notify(ui.errorText(outcome));
              }}
            >
              {t(result.winner.auto ? "simulateArrival" : "simulateFilter")}
            </button>
          )}
          {result.winner?.auto && (
            <p>
              {t(result.winner.scope)} · {t(result.winner.duration)}
            </p>
          )}
          {result.matches.map(({ rule: r, spans }, i) => (
            <div key={r.id}>
              <strong>{r.name}</strong> · {r.priority} ·{" "}
              {t(r.auto ? "autoBan" : "filterOnly")}{" "}
              {i === 0 && <b>{t("winner")}</b>}
              <MarkedText text={text} spans={spans} />
            </div>
          ))}
        </section>
      )}
    </Dialog>
  );
}
