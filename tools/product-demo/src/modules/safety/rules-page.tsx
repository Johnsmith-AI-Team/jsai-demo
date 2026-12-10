"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@ai-live/ui";
import {
  BookOpenCheck,
  CheckCircle2,
  CirclePause,
  Globe2,
  MessageSquareText,
  Replace,
  Tags,
  Download,
  FileInput,
  FlaskConical,
  ListPlus,
  Plus,
} from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { customerChannels } from "../../shared/data/fixtures";
import { ManagementPage, Dialog, SearchField } from "../admin/management-ui";
import {
  categories,
  newComment,
  newWord,
  type Category,
  type Rule,
} from "./data";
import { csv, download, headers, ruleCells, type TableKind } from "./files";
import { recentHits } from "./inbound";
import { useSafetyClock } from "./ui";
import { countries } from "./validation";
import { normalize } from "./engine";
import {
  SecondaryActions,
  FilterBar,
  Listing,
  LinkButton,
  Select,
  useSafety,
} from "./ui";
import { ImportDialog } from "./import-dialog";
import { RuleEditor } from "./rule-editor";
import { CommentTest, ScriptTest } from "./simulators";
type Batch = "enable" | "disable" | "delete" | "classify";
type Modal =
  | { type: "editor"; r: Rule }
  | { type: "test"; r?: Rule }
  | { type: "paste" | "import" }
  | {
      type: "batch";
      op: Batch;
      ids: string[];
      versions: Record<string, number>;
    };
export const WordsPage = () => <RuleRoute kind="words" />;
export const CommentsPage = () => <RuleRoute kind="comments" />;
function RuleRoute({ kind }: { kind: TableKind }) {
  const ruleId = useSearchParams().get("ruleId") ?? "";
  return <RuleList kind={kind} key={ruleId} direct={ruleId} />;
}
function RuleList({ kind, direct }: { kind: TableKind; direct?: string }) {
  const ui = useSafety(),
    { t, data, manage, exportable } = ui,
    { go } = useFrame();
  const [f, setFilters] = useState<Record<string, string>>({}),
    [q, search] = useState(""),
    [selection, select] = useState<string[]>([]),
    [modal, open] = useState<Modal | null>(null),
    [reason, setReason] = useState(""),
    [category, setCategory] = useState<Category>("other"),
    [error, fail] = useState("");
  const now = useSafetyClock(60000);
  const word = kind === "words",
    all: Rule[] = data.safety[kind].filter((r) => !r.deleted);
  const [ignoreDirect, dismissDirect] = useState(false);
  const detail =
    direct && !ignoreDirect
      ? data.safety[kind].find((r) => r.id === direct)
      : undefined;
  const shown = modal ?? (detail ? { type: "test" as const, r: detail } : null);
  const close = () => {
    open(null);
    dismissDirect(true);
    fail("");
  };
  const filter = (k: string, v: string) => {
    setFilters({ ...f, [k]: v });
    select([]);
  };
  const needle = normalize(q);
  const rows = all.filter((r) => {
    if (
      needle &&
      !normalize(
        [r.text, r.note, r.kind === "word" ? r.replacement : r.name].join(" "),
      ).includes(needle)
    )
      return false;
    return (
      (!f.platform || r.platforms.includes(f.platform)) &&
      (!f.language || r.language === f.language) &&
      (!f.mode || r.mode === f.mode) &&
      (!f.state || (f.state === "enabled") === r.enabled) &&
      (r.kind === "word"
        ? (!f.country || r.countries.includes(f.country)) &&
          (!f.category || r.category === f.category) &&
          (!f.replacement || !!r.replacement)
        : !f.action || (f.action === "autoBan") === r.auto)
    );
  });
  const rowIds = new Set(rows.map((r) => r.id));
  const selected = selection.filter((id) => rowIds.has(id));
  const facet = (
    key: string,
    items: readonly string[],
    name: (k: string) => string = t,
  ) => (
    <Select
      searchable={["country", "language"].includes(key) || undefined}
      label={t(key)}
      empty={t("all")}
      items={items}
      name={name}
      value={f[key] ?? ""}
      set={(v) => filter(key, v)}
    />
  );
  const batch = (op: Batch, ids: string[]) => {
    setReason("");
    fail("");
    open({
      type: "batch",
      op,
      ids,
      versions: Object.fromEntries(
        all.filter((r) => ids.includes(r.id)).map((r) => [r.id, r.updated]),
      ),
    });
  };
  const actions = (
    <div className="sf-toolbar">
      {manage && (
        <Button
          type="button"
          onClick={() =>
            open({ type: "editor", r: word ? newWord("") : newComment() })
          }
        >
          <Plus size={16} />
          {t(word ? "addWord" : "addComment")}
        </Button>
      )}
      <Button variant="outline" onClick={() => open({ type: "test" })}>
        <FlaskConical size={15} />
        {t(word ? "simulate" : "testComments")}
      </Button>
    </div>
  );
  const tools = (manage || exportable) && (
    <SecondaryActions>
      {manage && (
        <>
          {word && (
            <Button variant="outline" onClick={() => open({ type: "paste" })}>
              <ListPlus size={15} />
              {t("paste")}
            </Button>
          )}
          <Button variant="outline" onClick={() => open({ type: "import" })}>
            <FileInput size={15} />
            {t("importFile")}
          </Button>
        </>
      )}
      {exportable && (
        <Button
          variant="outline"
          onClick={async () => {
            const res = await ui.run({
              type: "export",
              subject: kind,
              ids: rows.map((r) => r.id),
            });
            if (res.error) ui.notify(ui.errorText(res));
            else
              download(
                kind + ".csv",
                csv([headers(kind), ...rows.map(ruleCells)]),
              );
          }}
        >
          <Download size={15} />
          {t("export")}
        </Button>
      )}
    </SecondaryActions>
  );
  return (
    <ManagementPage
      page={kind}
      title={t(kind)}
      description={t(word ? "wordsIntro" : "commentsIntro")}
      icon={word ? <BookOpenCheck /> : <MessageSquareText />}
      action={actions}
    >
      {word && (
        <div className="sf-stats">
          {(["total", "enabled", "disabled", "withReplacement"] as const).map(
            (k) => {
              const count = all.filter(
                (r) =>
                  k === "total" ||
                  (k === "withReplacement"
                    ? r.kind === "word" && r.replacement
                    : k === "enabled"
                      ? r.enabled
                      : !r.enabled),
              ).length;
              const Icon = {
                total: Tags,
                enabled: CheckCircle2,
                disabled: CirclePause,
                withReplacement: Replace,
              }[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setFilters(
                      k === "total"
                        ? {}
                        : k === "withReplacement"
                          ? { replacement: "1" }
                          : { state: k },
                    );
                    search("");
                    select([]);
                  }}
                  aria-pressed={
                    k === "withReplacement"
                      ? !!f.replacement
                      : k === "total"
                        ? !Object.values(f).some(Boolean)
                        : f.state === k
                  }
                >
                  <Icon size={17} aria-hidden="true" />
                  <span>{t(k)}</span>
                  <strong>{count}</strong>
                </button>
              );
            },
          )}
        </div>
      )}
      <section className="mg-panel sf-panel">
        <FilterBar
          tools={tools}
          remove={(key) => filter(key, "")}
          search={
            <SearchField
              value={q}
              label={t("search")}
              onChange={(v) => {
                search(v);
                select([]);
              }}
            />
          }
          hasQuery={!!q}
          active={Object.entries(f)
            .filter(([, v]) => v)
            .map(([k, v]) => ({
              key: k,
              label:
                k === "country"
                  ? ui.countryName(v)
                  : k === "platform"
                    ? v
                    : k === "language"
                      ? ui.langName(v)
                      : k === "replacement"
                        ? t("withReplacement")
                        : t(v),
            }))}
          reset={() => {
            setFilters({});
            search("");
            select([]);
          }}
        >
          {facet("platform", customerChannels, (v) => v)}
          {word && facet("country", countries, ui.countryName)}
          {facet(
            "language",
            data.voices.languages.map((l) => l.code),
            ui.langName,
          )}
          {word
            ? facet("category", categories)
            : facet("action", ["filterOnly", "autoBan"])}
          {facet(
            "mode",
            word
              ? ["whole_word", "contains", "regex"]
              : ["contains", "exact", "regex"],
          )}
          {facet("state", ["enabled", "disabled"])}
        </FilterBar>
        <Listing
          criteria={JSON.stringify([q, f])}
          label={t(kind)}
          selected={selected}
          select={manage ? select : undefined}
          batch={(word
            ? (["enable", "disable", "classify", "delete"] as const)
            : (["enable", "disable", "delete"] as const)
          ).map((op) => (
            <LinkButton key={op} onClick={() => batch(op, selected)}>
              {t(op)}
            </LinkButton>
          ))}
          columns={(word
            ? [
                "text",
                "scope",
                "category",
                "replacement",
                "note",
                "state",
                "updated",
                "actions",
              ]
            : [
                "name",
                "scope",
                "action",
                "priority",
                "hits7d",
                "state",
                "updated",
                "actions",
              ]
          ).map((k) => t(k))}
          rows={rows.map((r) => ({
            id: r.id,
            cells: () => [
              <div key="name" className="sf-cell sf-term">
                <strong>{r.kind === "word" ? r.text : r.name}</strong>
                {r.kind === "comment" && <code>{r.text}</code>}
                <small data-regex={r.mode === "regex"}>{t(r.mode)}</small>
              </div>,
              <div key="scope" className="sf-cell sf-scope">
                {!r.platforms.length &&
                !r.language &&
                (r.kind === "comment" || !r.countries.length) ? (
                  <span className="sf-universal">
                    <Globe2 size={14} />
                    {t(r.kind === "word" ? "anyScope" : "allCommentScope")}
                  </span>
                ) : (
                  <>
                    <span>{r.platforms.join(" · ") || t("allPlatforms")}</span>
                    <small>
                      {[
                        r.kind === "word" &&
                          (r.countries.join(" / ") || t("allCountries")),
                        r.language
                          ? ui.langName(r.language)
                          : t("allLanguages"),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </>
                )}
              </div>,
              ...(r.kind === "word"
                ? [
                    <span className="sf-category" key="category">
                      {t(r.category)}
                    </span>,
                    r.replacement || "—",
                    <span key="note" className="sf-truncate" title={r.note}>
                      {r.note || "—"}
                    </span>,
                  ]
                : [
                    <div key="action" className="sf-cell">
                      <b>{t(r.auto ? "autoBan" : "filterOnly")}</b>
                      {r.auto && (
                        <small>
                          {t(r.scope)} · {t(r.duration)}
                        </small>
                      )}
                    </div>,
                    r.priority,
                    recentHits(r, now),
                  ]),
              <button
                key="state"
                type="button"
                className="sf-status"
                aria-pressed={r.enabled}
                disabled={!manage}
                onClick={() => batch(r.enabled ? "disable" : "enable", [r.id])}
              >
                <i aria-hidden="true" />
                {t(r.enabled ? "enabled" : "disabled")}
              </button>,
              <div key="updated" className="sf-cell">
                <span>{ui.actorName(r.by)}</span>
                <small>
                  {new Date(r.updated).toLocaleString(ui.locale, {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </small>
              </div>,
              <div key="actions" className="sf-links">
                {r.kind === "comment" && (
                  <>
                    <LinkButton onClick={() => open({ type: "test", r })}>
                      {t("singleTest")}
                    </LinkButton>
                    {r.auto && (
                      <LinkButton onClick={() => go("bans", { ruleId: r.id })}>
                        {t("triggerBans")}
                      </LinkButton>
                    )}
                  </>
                )}
                {manage && (
                  <>
                    <LinkButton onClick={() => open({ type: "editor", r })}>
                      {t("edit")}
                    </LinkButton>
                    <LinkButton onClick={() => batch("delete", [r.id])}>
                      {t("delete")}
                    </LinkButton>
                  </>
                )}
              </div>,
            ],
          }))}
        />
      </section>
      {shown?.type === "editor" && manage && (
        <RuleEditor ui={ui} initial={shown.r} close={close} />
      )}
      {(shown?.type === "paste" || shown?.type === "import") && manage && (
        <ImportDialog
          ui={ui}
          kind={kind}
          paste={shown.type === "paste"}
          close={close}
        />
      )}
      {shown?.type === "test" &&
        (word ? (
          <ScriptTest ui={ui} close={close} />
        ) : (
          <CommentTest
            ui={ui}
            rule={shown.r?.kind === "comment" ? shown.r : undefined}
            close={close}
          />
        ))}
      {shown?.type === "batch" && manage && (
        <Dialog
          title={t(shown.op)}
          close={close}
          error={error}
          danger={shown.op === "delete"}
          submit={t("confirm")}
          save={async () => {
            const res = await ui.run({
              type: "batchRules",
              subject: kind,
              operation: shown.op,
              ids: shown.ids,
              versions: shown.versions,
              reason,
              category,
            });
            if (res.error) fail(ui.errorText(res));
            else {
              select([]);
              close();
            }
          }}
        >
          <p>{t("confirmBatch", { n: shown.ids.length })}</p>
          {shown.op === "classify" && (
            <Select
              label={t("category")}
              items={categories}
              value={category}
              name={t}
              set={(v) => setCategory(v as Category)}
            />
          )}
          <label>
            {t("reason")}
            <textarea
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </Dialog>
      )}
    </ManagementPage>
  );
}
