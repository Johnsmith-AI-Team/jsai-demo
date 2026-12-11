"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  FlaskConical,
  Settings2,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Wand2,
} from "lucide-react";
import { Dialog } from "../admin/management-ui";
import type { CustomerAccount } from "../../shared/scenario/admin-access-model";
import { defaultLanguage } from "../voices/types";
import { detect, matcher, type Span } from "./engine";
import { LivePreview } from "./live-preview";
import { permitted, visibleBans } from "./actions";
import { commentSpecificity, decide } from "./inbound";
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
function useTestRun() {
  const [ran, setRan] = useState(false);
  const output = useRef<HTMLDivElement>(null);
  function run() {
    setRan(true);
    requestAnimationFrame(() => {
      if (!output.current) return;
      output.current.focus({ preventScroll: true });
      output.current.scrollIntoView({ block: "nearest" });
    });
  }
  return { ran, run, output };
}

function RunButton({
  ui,
  disabled,
  onClick,
}: {
  ui: SafetyUI;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="sf-primary sf-run"
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      <FlaskConical size={16} />
      {ui.t("run")}
    </button>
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
  "Our W\u200Bh\u200Ba\u200Bt\u200Bs\u200BA\u200Bp\u200Bp offer is 100% safe, 加\u200BＶ\uFEFF信咨询.",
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
      customer?.settings?.channels?.[0] || ui.channels[0] || "Shopee",
    ),
    [country, setCountry] = useState(
      customer?.countries?.[0] ||
        customer?.country ||
        ui.countries[0] ||
        "SG",
    ),
    [language, setLanguage] = useState(
      defaultLanguage(
        data.voices,
        customer?.langs?.[0] || customer?.lang || "en",
      ),
    ),
    [org, setOrg] = useState(customer?.id ?? ""),
    [text, setText] = useState(""),
    { ran, run, output } = useTestRun();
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
  const replaceableCount = result
    ? result.highlights.filter(
        (h) => !h.has_regex_hit && !!h.suggested_replacement,
      ).length
    : 0;
  function applyAllReplacements() {
    if (!result || !replaceableCount) return;
    setText(result.preview);
    ui.notify(t("appliedBatchReplace", { n: replaceableCount }));
  }
  return (
    <Dialog
      drawer
      title={t(customer ? "selfTest" : "simulate")}
      close={close}
      footer={
        <RunButton
          ui={ui}
          disabled={!activeLanguage || !text.trim()}
          onClick={run}
        />
      }
    >
      <section className="sf-form-section">
        <header>
          <h3>
            <Settings2 size={16} />
            {t("context")}
          </h3>
          {customer && <small>{customer.name}</small>}
        </header>
        <div className="sf-grid">
          <Select
            label={t("platform")}
            items={ui.channels}
            name={ui.channelName}
            value={platform}
            set={setPlatform}
          />
          <Select
            searchable
            label={t("country")}
            items={ui.countries}
            name={ui.countryName}
            value={country}
            set={setCountry}
          />
          <Select
            searchable
            label={t("language")}
            items={languages}
            name={ui.langName}
            value={activeLanguage}
            empty={languages.length ? undefined : t("noEnabledLanguage")}
            disabled={!languages.length}
            set={setLanguage}
          />
          {!customer && (
            <Select
              searchable
              label={t("organization")}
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
      </section>
      <label className="sf-test-input">
        <span>
          {t("script")}
          <small aria-hidden="true">{text.length} / 5000</small>
        </span>
        <textarea
          aria-label={t("script")}
          placeholder={t("testPlaceholder")}
          rows={4}
          maxLength={5000}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="sf-samples">
        <span>{t("examplesLabel")}</span>
        {scripts.map((sample, i) => (
          <LinkButton
            key={i}
            onClick={() => {
              setText(sample);
              if (!customer) {
                const locale = ["en", "zh", "id", "vi", "en"][i]!;
                const enabled = languages.find(
                  (v) => v.split("-")[0] === locale,
                );
                if (enabled) setLanguage(enabled);
                setCountry(["SG", "SG", "ID", "VN", "SG"][i]!);
                setPlatform(i === 2 ? "TikTok" : "Shopee");
              }
            }}
          >
            {t(
              [
                "sampleEn",
                "sampleZh",
                "sampleId",
                "sampleVi",
                "sampleZeroWidth",
              ][i]!,
            )}
          </LinkButton>
        ))}
      </div>
      {result === null && <p role="alert">{t("unavailable")}</p>}
      {result && (
        <section className="sf-results">
          <div className="sf-test-outcome" tabIndex={-1} ref={output}>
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
          </div>
          <h3>{t("originalScript")}</h3>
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
            <>
              {result.highlights.map((h) => (
                <p key={h.start}>
                  <b>{h.matched_text}</b> ·{" "}
                  {t(
                    h.primary_source_type === "platform"
                      ? "platformWord"
                      : "org_banned",
                  )}{" "}
                  · {t(h.risk_category)} · {h.suggested_replacement || "—"}
                </p>
              ))}
              {replaceableCount > 0 && (
                <div className="sf-batch-replace-bar">
                  <button
                    type="button"
                    className="sf-batch-replace-btn"
                    onClick={applyAllReplacements}
                  >
                    <Wand2 size={14} aria-hidden="true" />
                    {t("applyAllReplace", { n: replaceableCount })}
                  </button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="sf-preview-head">
                <h3>{t("preview")}</h3>
                {replaceableCount > 0 && (
                  <button
                    type="button"
                    className="sf-batch-replace-btn"
                    onClick={applyAllReplacements}
                  >
                    <Wand2 size={14} aria-hidden="true" />
                    {t("applyAllReplace", { n: replaceableCount })}
                  </button>
                )}
              </div>
              <p className="sf-script">{result.preview}</p>
              {result.highlights.some((h) => h.partial_replacement) && (
                <small>{t("mixedOverlap")}</small>
              )}
              {result.highlights.some((h) => h.has_regex_hit) && (
                <small>{t("rewrite")}</small>
              )}

              {result.matched_rules.length > 0 && (
                <details className="sf-disclosure">
                  <summary>
                    {t("detailsCount", { n: result.matched_rules.length })}
                  </summary>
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
                        t(
                          r.source === "platform"
                            ? "platformWord"
                            : "org_banned",
                        ),
                        t(r.mode),
                        r.scope.join(" · ") || t("all"),
                        t(r.category),
                        t(r.exempt ? "exempt" : "effective"),
                        r.replacement || "—",
                        r.note || "—",
                      ],
                    }))}
                  />
                </details>
              )}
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
    [platform, setPlatform] = useState(ui.channels[0] ?? "Shopee"),
    [language, setLang] = useState(ui.languages[0] ?? ""),
    { ran, run, output } = useTestRun(),
    [org, setOrg] = useState(""),
    [viewer, setViewer] = useState(""),
    [room, setRoom] = useState("");
  const viewerSettings = useRef<HTMLDetailsElement>(null);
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
  const needsContext =
    !viewer.trim() ||
    !scopedOrg ||
    (!!result &&
      result.winner?.auto &&
      result.winner.scope === "room" &&
      !scopedRoom);
  const nextRule = result && result.matches[1]?.rule;
  const winner = result && result.winner;
  const reason =
    winner && nextRule
      ? winner.auto !== nextRule.auto
        ? "winnerTie"
        : winner.auto &&
            (winner.scope !== nextRule.scope ||
              winner.duration !== nextRule.duration)
          ? "winnerSeverity"
          : commentSpecificity(winner) !== commentSpecificity(nextRule)
            ? "winnerSpecific"
            : winner.updated !== nextRule.updated
              ? "winnerRecent"
              : undefined
      : undefined;
  return (
    <Dialog
      drawer
      title={t(rule ? "singleTest" : "testComments")}
      close={close}
      footer={
        <RunButton
          ui={ui}
          disabled={
            !text.trim() ||
            (initialRule ? !rule || lines.length > 5 : !activeLanguage)
          }
          onClick={run}
        />
      }
    >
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
            {rule.language ? ui.langName(rule.language) : t("allLanguages")}
          </small>
          <small>
            {t(rule.auto ? "autoBan" : "filterOnly")}
            {rule.auto && " · " + t(rule.scope) + " · " + t(rule.duration)}
          </small>
          <small>{t("singleHint")}</small>
        </>
      ) : (
        <section className="sf-form-section">
          <header>
            <h3>
              <Settings2 size={16} />
              {t("context")}
            </h3>
          </header>
          <div className="sf-grid">
            <Select
              label={t("platform")}
              value={platform}
              set={setPlatform}
              items={ui.channels}
              name={ui.channelName}
            />
            <Select
              searchable
              label={t("language")}
              value={activeLanguage}
              empty={ui.languages.length ? undefined : t("noEnabledLanguage")}
              disabled={!ui.languages.length}
              set={setLang}
              items={ui.languages}
              name={ui.langName}
            />
          </div>
        </section>
      )}
      {!rule && (
        <details ref={viewerSettings} className="sf-disclosure">
          <summary>{t("viewerContext")}</summary>
          <div className="sf-grid">
            <Select
              searchable
              label={t("organization")}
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
              searchable
              label={t("roomId")}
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
      <label className="sf-test-input">
        <span>
          {t("commentText")}
          <small aria-hidden="true">{text.length} / 5000</small>
        </span>
        <textarea
          rows={4}
          maxLength={5000}
          aria-label={t("commentText")}
          placeholder={t("commentPlaceholder")}
          value={text}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <div className="sf-samples">
        <span>{t("examplesLabel")}</span>
        {[
          { label: "ＷｈａｔｓＡｐｐ", value: "ＷｈａｔｓＡｐｐ" },
          { label: "加Ｖ信", value: "加Ｖ信" },
          { label: "fake refund", value: "fake refund" },
          {
            label: t("sampleZeroWidth"),
            value: "W\u200Bh\u200Ba\u200Bt\u200Bs\u200BA\u200Bp\u200Bp",
          },
        ].map((item) => (
          <LinkButton key={item.label} onClick={() => set(item.value)}>
            {item.label}
          </LinkButton>
        ))}
      </div>
      {rule && lines.length > 5 && (
        <p className="mg-error" role="alert">
          {t("lineLimitHint")}
        </p>
      )}
      {ran &&
        rule &&
        lines.length <= 5 &&
        lines.map((line, i) => {
          const spans = matcher(line, true)(rule.text, rule.mode);
          return (
            <div
              className="sf-results"
              ref={i === 0 ? output : undefined}
              tabIndex={-1}
              key={i}
            >
              <b>{t(spans.length ? "hit" : "miss")}</b>
              <MarkedText text={line} spans={spans} />
            </div>
          );
        })}
      {result && (
        <section className="sf-results">
          <div className="sf-test-outcome" tabIndex={-1} ref={output}>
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
            {result.ban && (
              <p>
                {t("banPrecedence")} · {t(result.ban.scope)}
              </p>
            )}
            {reason && winner && <p>{t(reason)}</p>}
          </div>
          {result.winner && permitted(data, ui.id, "safety.ban_manage") && (
            <button
              type="button"
              className="mg-link"
              disabled={!!needsContext}
              onClick={async () => {
                const outcome = await ui.run({ type: "receive", input });
                if (outcome.error) ui.notify(ui.errorText(outcome));
              }}
            >
              {t(result.winner.auto ? "simulateArrival" : "simulateFilter")}
            </button>
          )}
          {result.winner &&
            permitted(data, ui.id, "safety.ban_manage") &&
            needsContext && (
              <div className="sf-context-help">
                <small>{t("deliveryNeeds")}</small>{" "}
                <LinkButton
                  onClick={() => {
                    const section = viewerSettings.current;
                    if (!section) return;
                    section.open = true;
                    section.querySelector("summary")?.focus();
                  }}
                >
                  {t("setViewer")}
                </LinkButton>
              </div>
            )}
          {result.winner?.auto && (
            <p>
              {t(result.winner.scope)} · {t(result.winner.duration)}
            </p>
          )}
          {result.matches.map(({ rule: r, spans }, i) => (
            <div key={r.id}>
              <strong>{r.name}</strong> ·{" "}
              {t(r.auto ? "autoBan" : "filterOnly")}
              {r.auto && ` (${t(r.scope)} · ${t(r.duration)})`}{" "}
              {i === 0 && <b>{t("winner")}</b>}
              <MarkedText text={text} spans={spans} />
            </div>
          ))}
        </section>
      )}
    </Dialog>
  );
}
