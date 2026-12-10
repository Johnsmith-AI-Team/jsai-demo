import { customerChannels } from "../../shared/data/fixtures";
import type { AccessData } from "../../shared/scenario/admin-access-model";
import { newComment, newWord, type Rule } from "./data";
import { countries, type Row } from "./validation";
export type TableKind = "words" | "comments";
const common = ["platforms", "language", "note", "status"];
export const headers = (kind: TableKind) =>
  kind === "words"
    ? ["text", "mode", "countries", "category", "replacement", ...common]
    : [
        "name",
        "text",
        "mode",
        "action",
        "scope",
        "duration",
        "priority",
        ...common,
      ];
export function ruleCells(r: Rule) {
  const common = [
    r.platforms.join(","),
    r.language,
    r.note,
    r.enabled ? "enabled" : "disabled",
  ];
  return r.kind === "word"
    ? [
        r.text,
        r.mode,
        r.countries.join(","),
        r.category,
        r.replacement,
        ...common,
      ]
    : [
        r.name,
        r.text,
        r.mode,
        r.auto ? "autoBan" : "filterOnly",
        r.auto ? r.scope : "",
        r.auto ? r.duration : "",
        String(r.priority),
        ...common,
      ];
}
export function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            // Quoted spreadsheet cells can still be interpreted as formulas.
            const value = /^[\s]*[=+@\-\t\r]/u.test(cell) ? "'" + cell : cell;
            return '"' + value.replace(/"/g, '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
export function download(
  name: string,
  data: BlobPart,
  type = "text/csv;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function readCsv(source: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  const text = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (c === ",") {
      row.push(cell);
      cell = "";
      closed = false;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, cell]);
      row = [];
      cell = "";
      closed = false;
    } else if (c === '"' && !cell && !closed) quoted = true;
    else if (closed || c === '"') throw Error("fileInvalid");
    else cell += c;
  }
  if (quoted) throw Error("fileInvalid");
  if (row.length || cell || closed) rows.push([...row, cell]);
  return rows;
}
function resolveCodes(text: string, allowed: string[]) {
  if (!text.trim() || text.trim().toUpperCase() === "ALL") return [];
  return [
    ...new Set(
      text
        .split(",")
        .map(
          (s) =>
            allowed.find((v) => v.toLowerCase() === s.trim().toLowerCase()) ??
            s.trim(),
        ),
    ),
  ].sort();
}
export function importRows(
  s: AccessData,
  kind: TableKind,
  table: string[][],
): Row<Rule>[] {
  const fields = headers(kind),
    header = table[0]?.map((c) => c.trim());
  if (
    !header ||
    header.length !== fields.length ||
    !fields.every((k) => header.includes(k))
  )
    throw Error("fileInvalid");
  const rows: Row<Rule>[] = [];
  table.slice(1).forEach((cells, i) => {
    if (
      (cells.length === 2 && cells[0]?.startsWith("# ")) ||
      cells.every((c) => !c.trim())
    )
      return;
    const get = (k: string) => cells[header.indexOf(k)]?.trim() ?? "";
    const base = {
      text:
        get("mode") === "regex"
          ? (cells[header.indexOf("text")] ?? "")
          : get("text"),
      platforms: resolveCodes(get("platforms"), customerChannels),
      language: resolveCodes(
        get("language"),
        s.voices.languages.map((l) => l.code),
      ).join(","),
      enabled: get("status") !== "disabled",
      note: get("note"),
    };
    let error =
      cells.length !== fields.length
        ? "fileInvalid"
        : !["", "enabled", "disabled"].includes(get("status"))
          ? "badStatus"
          : "";
    let value: Rule;
    if (kind === "words")
      value = {
        ...newWord(),
        ...base,
        mode: get("mode") as ReturnType<typeof newWord>["mode"],
        countries: resolveCodes(get("countries"), countries),
        category: get("category") as ReturnType<typeof newWord>["category"],
        replacement: get("replacement"),
      };
    else {
      const auto = get("action") === "autoBan";
      if (!["autoBan", "filterOnly"].includes(get("action")))
        error = "badStatus";
      value = {
        ...newComment(),
        ...base,
        mode: get("mode") as ReturnType<typeof newComment>["mode"],
        name: get("name"),
        auto,
        priority: Number(get("priority") || 100),
        scope: (get("scope") || "organization") as ReturnType<
          typeof newComment
        >["scope"],
        duration: (get("duration") ||
          (get("scope") === "room" ? "session" : "24h")) as ReturnType<
          typeof newComment
        >["duration"],
      };
    }
    rows.push({ line: i + 2, value, error });
  });
  if (rows.length > (kind === "words" ? 5000 : 1000)) throw Error("rowLimit");
  return rows;
}
export async function readFile(file: File) {
  if (file.size > 10 * 1024 * 1024) throw Error("fileLimit");
  if (file.name.toLowerCase().endsWith(".csv"))
    return readCsv(await file.text());
  if (!file.name.toLowerCase().endsWith(".xlsx")) throw Error("fileInvalid");
  const { Workbook } = await import("exceljs"),
    book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (!sheet || sheet.rowCount > 5100 || sheet.columnCount > 30)
    throw Error("rowLimit");
  return Array.from({ length: sheet.rowCount }, (_, i) =>
    Array.from(
      { length: sheet.columnCount },
      (_, j) => sheet.getCell(i + 1, j + 1).text,
    ),
  );
}
export async function excelTemplate(
  name: string,
  table: string[][],
  guide: string[][],
  sheetNames: string[],
) {
  const { Workbook } = await import("exceljs"),
    book = new Workbook();
  for (const [i, rows] of [table, guide].entries()) {
    const sheet = book.addWorksheet(sheetNames[i]!);
    sheet.addRows(rows);
    sheet.getRow(1).font = { bold: true };
    sheet.columns.forEach((col) => {
      col.width = 23;
    });
  }
  download(
    name,
    new Uint8Array(await book.xlsx.writeBuffer()).buffer,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
}
