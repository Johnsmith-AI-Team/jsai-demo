"use client";
import { useMemo, useState } from "react";
import { Dialog, DataTable } from "../admin/management-ui";
import { customerChannels } from "../../shared/data/fixtures";
import { categories, newComment, newWord, type Rule } from "./data";
import {
  csv,
  download,
  excelTemplate,
  headers,
  importRows,
  readFile,
  ruleCells,
  type TableKind,
} from "./files";
import { countries, inspectRules, pasteLine, type Row } from "./validation";
import { RuleFields } from "./rule-editor";
import { LinkButton, type SafetyUI } from "./ui";

export function ImportDialog({
  ui,
  kind,
  paste,
  close,
}: {
  ui: SafetyUI;
  kind: TableKind;
  paste: boolean;
  close: () => void;
}) {
  const { t, data } = ui,
    [common, set] = useState<Rule>(
      kind === "words" ? newWord("") : newComment(),
    ),
    [lines, setLines] = useState(""),
    [file, setFile] = useState(""),
    [table, setTable] = useState<string[][]>([]),
    [message, fail] = useState(""),
    [confirm, ask] = useState(false),
    [loading, busy] = useState(false);
  const input = useMemo(() => {
    try {
      let rows: Row<Rule>[] = [];
      if (paste && common.kind === "word")
        rows = lines.split(/\r?\n/).flatMap((line, i) => {
          if (!line.trim()) return [];
          const [text, replacement] = pasteLine(line, common.mode === "regex");
          return [{ line: i + 1, value: { ...common, text, replacement } }];
        });
      else if (table.length) rows = importRows(data, kind, table);
      if (paste && rows.length > 500) return { rows: [], error: "rowLimit" };
      return { rows, error: "" };
    } catch (e) {
      return {
        rows: [],
        error: e instanceof Error ? e.message : "fileInvalid",
      };
    }
  }, [paste, common, lines, data, kind, table]);
  const checked = useMemo(() => inspectRules(data, input.rows), [data, input]),
    issues = checked.filter((x) => x.issue);
  const skipped = issues.filter((x) => x.duplicate).length,
    good = checked.length - issues.length;
  const sample: Rule =
    kind === "words"
      ? {
          ...newWord(),
          text: "exclusive promise",
          category: "advertising",
          replacement: "current offer",
        }
      : {
          ...newComment(),
          name: "Direct contact",
          text: "message me privately",
          priority: 170,
        };
  const seed = data.safety[kind].find((r) => !r.deleted) ?? sample;
  const template = [
    headers(kind),
    ruleCells(sample),
    ruleCells({
      ...sample,
      text: kind === "words" ? "ultimate bargain" : "send your number",
    }),
  ];
  const guide = [
    [t("codes"), t("allHint")],
    ["platforms", customerChannels.join(", ")],
    ["countries", countries.join(", ")],
    ["language", ui.languages.join(", ")],
    ...categories.map((k) => [k, t(k)]),
    [
      "mode",
      (kind === "words"
        ? ["whole_word", "contains", "regex"]
        : ["contains", "exact", "regex"]
      ).join(", "),
    ],
    ["status", "enabled, disabled"],
    ...(kind === "comments"
      ? [
          ["action", "filterOnly, autoBan"],
          ["scope", "room, organization"],
          ["duration", "session, 1h, 24h, 7d"],
        ]
      : []),
  ];
  const reset = () => {
    ask(false);
    fail("");
  };
  return (
    <Dialog
      wide
      title={t(paste ? "paste" : "importFile")}
      close={close}
      error={message || (input.error ? t(input.error) : "")}
      disabled={loading || !good}
      submit={t(confirm ? "confirm" : "importGood")}
      save={async () => {
        const result = await ui.run({
          type: "importRules",
          subject: kind,
          rows: input.rows,
          filename: file,
          paste,
          confirmed: confirm,
        });
        if (result.error) {
          fail(ui.errorText(result));
          ask(result.error === "collision");
        } else close();
      }}
    >
      {paste ? (
        <>
          <RuleFields
            ui={ui}
            r={common}
            set={(v) => {
              set(v);
              reset();
            }}
            batch
          />
          <label>
            {t("lines")}
            <textarea
              rows={5}
              value={lines}
              onChange={(e) => {
                setLines(e.target.value);
                reset();
              }}
            />
          </label>
          <small>
            {t(common.mode === "regex" ? "regexPaste" : "pasteHint")}
          </small>
        </>
      ) : (
        <>
          <small>{t("allHint")}</small>
          <div className="sf-links">
            <LinkButton
              onClick={() =>
                download(
                  kind + "-template.csv",
                  csv([
                    ...template,
                    ...guide.map((row) => ["# " + row[0], row[1]!]),
                  ]),
                )
              }
            >
              {t("template")}
            </LinkButton>
            <LinkButton
              onClick={() =>
                void excelTemplate(kind + "-template.xlsx", template, guide, [
                  t("dataSheet"),
                  t("codes"),
                ]).catch(() => fail(t("fileInvalid")))
              }
            >
              {t("excelTemplate")}
            </LinkButton>
          </div>
          <label>
            {t("file")}
            <input
              type="file"
              accept=".xlsx,.csv"
              disabled={loading}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setTable([]);
                setFile(f.name);
                reset();
                busy(true);
                try {
                  setTable(await readFile(f));
                } catch (err) {
                  const key = err instanceof Error ? err.message : "";
                  fail(
                    t(
                      ["rowLimit", "fileLimit"].includes(key)
                        ? key
                        : "fileInvalid",
                    ),
                  );
                } finally {
                  busy(false);
                }
              }}
            />
          </label>
          <LinkButton
            disabled={loading}
            onClick={() => {
              setFile(kind + "-sample.csv");
              reset();
              setTable([
                headers(kind),
                ruleCells(sample),
                ruleCells(seed),
                ruleCells({ ...sample, text: ".*", mode: "regex" }),
              ]);
            }}
          >
            {t("loadDemo")}
          </LinkButton>
        </>
      )}
      <div role="status">
        <span className={loading ? undefined : "sr-only"}>
          {loading
            ? t("readingFile")
            : t("report", {
                total: checked.length,
                good,
                skip: skipped,
                bad: issues.length - skipped,
              })}
        </span>
        {!loading && (
          <div className="sf-import-report" aria-hidden="true">
            <div data-kind="ready">
              <small>{t("readyRows")}</small>
              <strong>{good}</strong>
            </div>
            <div>
              <small>{t("skippedRows")}</small>
              <strong>{skipped}</strong>
            </div>
            <div data-kind={issues.length > skipped ? "invalid" : undefined}>
              <small>{t("invalidRows")}</small>
              <strong>{issues.length - skipped}</strong>
            </div>
          </div>
        )}
      </div>
      {!!issues.length && (
        <>
          <LinkButton
            onClick={() =>
              download(
                kind + "-issues.csv",
                csv([
                  [t("line"), t("text"), t("issue")],
                  ...issues.map((r) => [
                    String(r.line),
                    r.value.text,
                    t(r.issue),
                  ]),
                ]),
              )
            }
          >
            {t("issues")}
          </LinkButton>
          {issues.length > 100 && (
            <small>{t("firstIssues", { n: 100, total: issues.length })}</small>
          )}
          <DataTable
            label={t("issues")}
            cols={["line", "text", "issue"].map((k) => t(k))}
            rows={issues.slice(0, 100).map((r) => ({
              id: String(r.line),
              cells: [r.line, r.value.text, t(r.issue)],
            }))}
          />
        </>
      )}
    </Dialog>
  );
}
