"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@ai-live/ui";
import {
  Plus,
  FileDown,
  FolderInput,
  ScanLine,
  SlidersHorizontal,
  Clapperboard,
  LayoutGrid,
  List,
  Eye,
  ArrowUpRight,
  SearchX,
  Film,
  Image as Picture,
} from "lucide-react";
import {
  DataTable,
  Dialog,
  ManagementPage,
  SearchField,
  useManagement,
} from "../admin/management-ui";
import { ManagementGate } from "../admin/management-gate";
import { useVoiceRoute } from "../voices/common";
import { permitted } from "./actions";
import { materialState, partners } from "./validation";
import { currentVersion, layers, motion, type Template } from "./types";
import { Editor } from "./editor";
import { MetadataDrawer } from "./metadata";
import {
  ExportDialog,
  ExtractDialog,
  ImportDialog,
  Preview,
  PublishDialog,
} from "./dialogs";
import {
  Field,
  MaterialView,
  Partners,
  sampleDownload,
  Select,
  useTemplates,
} from "./ui";
import "./templates.css";
import "./gallery.css";
import "./editor-panels.css";
type Selection = { kind: string; id?: string; expected?: number };
export function TemplatesPage() {
  const { time, name: personName } = useManagement();
  const ui = useTemplates(),
    { t, data, manage } = ui,
    { q, update } = useVoiceRoute(),
    db = data.templates;
  const [dialog, set] = useState<Selection>(),
    [name, input] = useState(""),
    [chinese, setChinese] = useState(""),
    [platformMode, setPlatformMode] = useState<"all" | "specified">("all"),
    [platforms, setPlatforms] = useState<string[]>([]),
    [err, fail] = useState(""),
    [term, search] = useState(""),
    [more, expand] = useState(false);
  const layout = q.get("layout") === "table" ? "table" : "gallery";
  function setLayout(next: "gallery" | "table") {
    const url = new URL(window.location.href);
    if (next === "table") url.searchParams.set("layout", next);
    else url.searchParams.delete("layout");
    window.history.replaceState(null, "", url);
  }
  const [filters, filter] = useState<Record<string, string>>({}),
    [issue, setIssue] = useState(""),
    [, tick] = useState(0);
  useEffect(() => {
    const due = Object.values(db.materials).flatMap((m) =>
      m.state === "processing" && m.due && m.due > Date.now() ? [m.due] : [],
    );
    if (!due.length) return;
    const timers = due.map((n) =>
      setTimeout(() => tick((i) => i + 1), Math.max(1, n - Date.now() + 20)),
    );
    return () => timers.forEach(clearTimeout);
  }, [db.materials]);
  function openEditor(id: string) {
    update({ editor: id });
  }
  function ask(kind: string, row?: Template) {
    fail("");
    input("");
    setChinese("");
    setPlatformMode("all");
    setPlatforms([]);
    set({ kind, id: row?.id, expected: row?.revision });
  }
  function close() {
    set(undefined);
  }
  // Some routers process history traversal before window popstate listeners.
  // Keep a dirty editor mounted until its user accepts or cancels navigation.
  const [guardedEditor, guardEditor] = useState<string | null>(null);
  const lastEditor = useRef("");
  const editorId = guardedEditor ?? q.get("editor"),
    editor = db.items.find((r) => r.id === editorId),
    row = db.items.find((r) => r.id === dialog?.id);
  useLayoutEffect(() => {
    if (editorId) {
      lastEditor.current = editorId;
    } else if (lastEditor.current) {
      const trigger = document.querySelector<HTMLElement>(
        '[data-template-id="' + CSS.escape(lastEditor.current) + '"]',
      );
      (
        trigger ?? document.querySelector<HTMLElement>(".tpl-filters input")
      )?.focus({
        preventScroll: true,
      });
      trigger
        ?.closest("article, tr")
        ?.scrollIntoView({ block: "nearest", inline: "nearest" });
      lastEditor.current = "";
    }
  }, [editorId]);
  if (!permitted(data, ui.id)) return <ManagementGate />;
  if (editorId)
    return editor ? (
      <Editor
        key={editor.id + "-" + ui.id}
        ui={ui}
        row={editor}
        guardEditor={guardEditor}
        close={() => {
          guardEditor(null);
          update({ editor: null });
        }}
      />
    ) : (
      <ManagementPage page="templates">
        <p>{t("missing")}</p>
        <button onClick={() => update({ editor: null })}>{t("back")}</button>
      </ManagementPage>
    );
  function anomalies(row: Template) {
    const v = currentVersion(row);
    const ls = layers(v.document);
    return [
      row.online && row.draft ? "unpublished" : "",
      partners(data, row.meta).invalid ? "invalidPartner" : "",
      ls.some((l) => l.needsCustomerAssetReview) ? "pendingReview" : "",
      (v.preview &&
        db.materials[v.preview] &&
        materialState(db.materials[v.preview]!) !== "ready") ||
      ls.some((l) => {
        const m = l.materialRef && db.materials[l.materialRef.materialId];
        return m?.kind === "video" && materialState(m) !== "ready";
      })
        ? "transcoding"
        : "",
    ].filter(Boolean);
  }
  const issues = [
    "unpublished",
    "invalidPartner",
    "pendingReview",
    "transcoding",
  ];
  const matches = db.items
    .filter(
      (r) =>
        [r.code, ...Object.values(r.meta.names)]
          .join(" ")
          .toLowerCase()
          .includes(term.toLowerCase().trim()) &&
        (!issue || anomalies(r).includes(issue)) &&
        Object.entries(filters).every(
          ([k, v]) =>
            !v ||
            (k === "regions"
              ? !ui.countries.includes(v) || r.meta.regions.includes(v)
              : (Object.hasOwn(ui.dict, k) &&
                  !ui.dict[k as keyof typeof ui.dict].some(
                    (o) => o.enabled && o.code === v,
                  )) ||
                (k === "status"
                  ? r.status === v
                  : k === "motion"
                    ? motion(currentVersion(r)) === v
                    : k === "platforms"
                      ? r.meta.platforms.length === 0 ||
                        r.meta.platforms.includes(v)
                      : r.meta[k as "categories"].includes(v))),
        ),
    )
    .sort(
      (a, b) =>
        b.meta.weight - a.meta.weight ||
        (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") ||
        b.code.localeCompare(a.code),
    );
  const setFilter = (k: string, v: string) => filter({ ...filters, [k]: v }),
    choose = (k: string, items: string[], display = ui.label) => (
      <Select
        key={k}
        label={t(k)}
        empty={t("all")}
        value={filters[k] ?? ""}
        items={items}
        set={(v) => setFilter(k, v)}
        display={display}
      />
    );
  function resetFilters() {
    search("");
    filter({});
    setIssue("");
  }
  function actionMenu(r: Template) {
    const actions = [
      "preview",
      ...(manage
        ? [
            "metadata",
            ...(r.status !== "published" || r.draft ? ["publish"] : []),
            ...(r.status === "published" ? ["offlineAction"] : []),
            "copy",
            "export",
            ...(!r.ever_published ? ["delete"] : []),
          ]
        : []),
      "audit",
    ];
    return (
      <DemoSelect
        aria-label={t("actions") + " " + r.code}
        value=""
        onChange={(e) => ask(e.target.value, r)}
      >
        <option value="">{t("more")}</option>
        {actions.map((k) => (
          <option value={k} key={k}>
            {t(
              k === "publish" && r.status === "published" ? "publishUpdate" : k,
            )}
          </option>
        ))}
      </DemoSelect>
    );
  }
  return (
    <ManagementPage
      page="templates"
      action={
        <>
          {manage && (
            <div className="mg-actions tpl-create-actions">
              <Button
                className="tpl-full-source"
                variant="outline"
                onClick={() => ask("extract")}
              >
                <ScanLine size={15} />
                {t("extract")}
              </Button>
              <Button
                className="tpl-full-source"
                variant="outline"
                onClick={() => ask("import")}
              >
                <FolderInput size={15} />
                {t("import")}
              </Button>
              <Button onClick={() => ask("create")}>
                <Plus size={15} />
                {t("create")}
              </Button>
              <DemoSelect
                className="tpl-mobile-sources"
                value=""
                aria-label={t("moreSources")}
                onChange={(e) => ask(e.target.value)}
              >
                <option value="">{t("moreSources")}</option>
                <option value="import">{t("import")}</option>
                <option value="extract">{t("extract")}</option>
              </DemoSelect>
            </div>
          )}
        </>
      }
    >
      <section className="mg-panel tpl-library" data-filters-open={more}>
        <div className="tpl-library-head">
          <div>
            <Clapperboard size={20} />
            <h2>{t("library")}</h2>
            <small aria-live="polite">
              {matches.length === db.items.length
                ? db.items.length
                : matches.length + " / " + db.items.length}
            </small>
          </div>
          <div className="tpl-library-controls">
            <div
              className="tpl-view-switch"
              role="group"
              aria-label={t("layoutView")}
            >
              {(
                [
                  ["gallery", LayoutGrid],
                  ["table", List],
                ] as const
              ).map(([key, Icon]) => (
                <button
                  key={key}
                  aria-pressed={layout === key}
                  onClick={() => setLayout(key)}
                >
                  <Icon size={15} />
                  {t(key === "table" ? "tableView" : "galleryView")}
                </button>
              ))}
            </div>
            <button
              className="mg-link tpl-sample-download"
              aria-label={t("sample")}
              title={t("sample")}
              onClick={() => sampleDownload(ui)}
            >
              <FileDown size={15} />
              <span>{t("sample")}</span>
            </button>
          </div>
        </div>
        <div className="tpl-filters">
          <SearchField value={term} onChange={search} label={t("search")} />
          {choose("status", ["draft", "published", "offline"])}
          {choose("platforms", ui.channels, ui.channelName)}
          <button
            className="tpl-filter-toggle"
            onClick={() => expand(!more)}
            aria-expanded={more}
          >
            <SlidersHorizontal size={15} />
            {t("filters")}
            {(issue || Object.values(filters).some(Boolean)) && (
              <small>
                {Object.values(filters).filter(Boolean).length +
                  Number(!!issue)}
              </small>
            )}
          </button>
          {(term || issue || Object.values(filters).some(Boolean)) && (
            <button onClick={resetFilters}>{t("resetFilters")}</button>
          )}
          {more && (
            <>
              {(["categories", "styles", "languages"] as const).map((k) =>
                choose(
                  k,
                  ui.dict[k].filter((o) => o.enabled).map((o) => o.code),
                  (v) => ui.option(ui.dict[k], v),
                ),
              )}
              {choose(
                "regions",
                ui.countries,
                (code) => ui.countryName(code) + " (" + code + ")",
              )}
              {choose("motion", ["static", "dynamic"])}
            </>
          )}
        </div>
        <div className="tpl-chips">
          {["", ...issues].map((k) => (
            <button
              key={k}
              aria-pressed={issue === k}
              onClick={() => setIssue(k)}
            >
              {t(k || "allTemplates")}{" "}
              <small>
                {k
                  ? db.items.filter((r) => anomalies(r).includes(k)).length
                  : db.items.length}
              </small>
            </button>
          ))}
        </div>
        {!matches.length ? (
          <div className="tpl-empty-results" role="status">
            <SearchX size={26} />
            <strong>{t("noMatches")}</strong>
            <button className="mg-link" onClick={resetFilters}>
              {t("resetFilters")}
            </button>
          </div>
        ) : layout === "gallery" ? (
          <div className="tpl-gallery">
            {matches.map((r) => {
              const v = currentVersion(r),
                alerts = anomalies(r).filter((k) => k !== "invalidPartner");
              const MotionIcon = motion(v) === "dynamic" ? Film : Picture;
              return (
                <article
                  className="tpl-template-card"
                  key={r.id}
                  aria-label={r.code}
                >
                  <button
                    className="tpl-gallery-cover"
                    onClick={() => ask("preview", r)}
                    aria-label={t("preview") + " " + r.code}
                  >
                    <MaterialView m={db.materials[v.cover]} matte />
                    <span className={"tpl-status " + r.status}>
                      {t(r.status)}
                    </span>
                    <span className="tpl-cover-preview" aria-hidden="true">
                      <Eye size={14} />
                      {t("preview")}
                    </span>
                  </button>
                  <div className="tpl-card-content">
                    <div className="tpl-card-class">
                      {r.meta.platforms.length ? (
                        <span>{ui.formatPlatforms(r.meta.platforms)}</span>
                      ) : (
                        <span className="tpl-universal-pill">
                          {t("allPlatforms")}
                        </span>
                      )}
                      <span>
                        <MotionIcon size={13} />
                        {t(motion(v))}
                      </span>
                    </div>
                    <button
                      className="tpl-title-link"
                      data-template-id={r.id}
                      onClick={() => openEditor(r.id)}
                    >
                      {r.meta.names.en || r.code}
                    </button>
                    {r.meta.names.zh && <p>{r.meta.names.zh}</p>}
                    <Partners ui={ui} meta={r.meta} compact />
                    {alerts.map((k) => (
                      <small key={k} className="tpl-card-notice">
                        {t(k)}
                      </small>
                    ))}
                  </div>
                  <div className="tpl-card-footer">
                    <button
                      className="mg-link"
                      onClick={() => openEditor(r.id)}
                    >
                      {t(manage ? "edit" : "readOnly")}
                      <ArrowUpRight size={14} />
                    </button>
                    {actionMenu(r)}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <DataTable
            label={t("library")}
            cols={[
              "template",
              "distribution",
              "partners",
              "status",
              "usage",
              "actions",
            ].map((k) => t(k))}
            rows={matches.map((r) => {
              const v = currentVersion(r),
                alerts = anomalies(r);
              return {
                id: r.id,
                cells: [
                  <div className="tpl-row-info" key="info">
                    <button
                      className="tpl-thumbnail"
                      aria-label={t("preview") + " " + r.code}
                      onClick={() => ask("preview", r)}
                    >
                      <MaterialView m={db.materials[v.cover]} />
                    </button>
                    <div>
                      <small>{r.code}</small>
                      <button
                        className="tpl-title-link"
                        data-template-id={r.id}
                        onClick={() => openEditor(r.id)}
                      >
                        {r.meta.names.en || r.code}
                      </button>
                      <span>{r.meta.names.zh}</span>
                      <small>
                        9:16 · {t(motion(v))} · {ui.label(v.pose)}
                      </small>
                    </div>
                  </div>,
                  <div key="tags" className="tpl-cell">
                    {r.meta.platforms.length ? (
                      <b>{ui.formatPlatforms(r.meta.platforms)}</b>
                    ) : (
                      <span className="tpl-universal-pill">
                        {t("allPlatforms")}
                      </span>
                    )}
                    <span>
                      {(
                        [
                          "categories",
                          "styles",
                          "regions",
                          "languages",
                        ] as const
                      )
                        .flatMap((k) =>
                          r.meta[k].map((val) =>
                            k === "regions"
                              ? ui.countryName(val)
                              : ui.option(ui.dict[k], val),
                          ),
                        )
                        .join(" · ")}
                    </span>
                  </div>,
                  <Partners key="partners" ui={ui} meta={r.meta} />,
                  <div key="status" className="tpl-cell">
                    <b className={"tpl-status " + r.status}>{t(r.status)}</b>
                    {alerts
                      .filter((k) => k !== "invalidPartner")
                      .map((k) => (
                        <small className="tpl-warn" key={k}>
                          {t(k)}
                        </small>
                      ))}
                    <small>
                      {r.meta.badge ? t(r.meta.badge) + " · " : ""}
                      {t("weight")} {r.meta.weight}
                    </small>
                    {r.updatedAt && (
                      <small title={t("updated")}>
                        {time(r.updatedAt)} ·{" "}
                        {personName(r.updatedBy ?? "system")}
                      </small>
                    )}
                  </div>,
                  <span key="usage" className="tpl-count">
                    {r.recent.toLocaleString(ui.locale)} /{" "}
                    {r.total.toLocaleString(ui.locale)}
                  </span>,
                  <div className="tpl-row-actions" key="actions">
                    <button
                      className="mg-link"
                      onClick={() => openEditor(r.id)}
                    >
                      {t(manage ? "edit" : "readOnly")}
                    </button>
                    {actionMenu(r)}
                  </div>,
                ],
              };
            })}
          />
        )}
      </section>
      {dialog?.kind === "create" && manage && (
        <Dialog
          title={t("create")}
          close={close}
          submit={t("create")}
          disabled={
            !name.trim() ||
            (platformMode === "specified" && !platforms.length)
          }
          error={err}
          save={async () => {
            const r = await ui.run({
              op: "create",
              name,
              chinese,
              platforms: platformMode === "all" ? [] : platforms,
            });
            if (r.error) fail(ui.label(r.error));
            else {
              close();
              openEditor(r.id!);
            }
          }}
        >
          <Field label={t("englishName")}>
            <input
              autoFocus
              value={name}
              maxLength={80}
              onChange={(e) => input(e.target.value)}
            />
          </Field>
          <Field label={t("chineseName")}>
            <input
              value={chinese}
              maxLength={80}
              onChange={(e) => setChinese(e.target.value)}
            />
          </Field>
          <fieldset className="tpl-platform-fieldset">
            <legend>{t("platformMode")}</legend>
            <div
              className="tpl-platform-mode"
              role="group"
              aria-label={t("platformMode")}
            >
              <button
                type="button"
                aria-pressed={platformMode === "all"}
                onClick={() => {
                  setPlatformMode("all");
                  setPlatforms([]);
                }}
              >
                {t("allPlatforms")}
              </button>
              <button
                type="button"
                aria-pressed={platformMode === "specified"}
                onClick={() => {
                  setPlatformMode("specified");
                  if (!platforms.length) setPlatforms([...ui.channels]);
                }}
              >
                {t("specifiedPlatforms")}
              </button>
            </div>
            {platformMode === "all" ? (
              <p className="tpl-info-tip">{t("allPlatformsHint")}</p>
            ) : (
              <div className="tpl-checks">
                {ui.channels.map((p) => (
                  <label key={p}>
                    <input
                      type="checkbox"
                      checked={platforms.includes(p)}
                      onChange={() =>
                        setPlatforms((old) =>
                          old.includes(p)
                            ? old.filter((x) => x !== p)
                            : [...old, p],
                        )
                      }
                    />
                    {ui.channelName(p)}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        </Dialog>
      )}
      {dialog?.kind === "import" && manage && (
        <ImportDialog
          ui={ui}
          close={close}
          apply={async (p, files) => {
            const r = await ui.run({ op: "import", payload: p }, files);
            if (r.id) openEditor(r.id);
            return !r.error;
          }}
        />
      )}
      {dialog?.kind === "extract" && manage && (
        <ExtractDialog ui={ui} close={close} open={openEditor} />
      )}
      {row && dialog && (
        <>
          {dialog.kind === "preview" && (
            <Preview
              ui={ui}
              row={row}
              close={close}
              edit={() => {
                close();
                openEditor(row.id);
              }}
            />
          )}
          {dialog.kind === "audit" && (
            <Dialog title={t("audit") + " · " + row.code} close={close}>
              <div className="tpl-stack">
                {data.log
                  .filter((e) => e.target === row.code)
                  .map((e) => (
                    <article key={e.id}>
                      <strong>
                        {t("tpl_" + e.action.replace(/^tpl_/, ""))}
                      </strong>
                      <p>
                        {e.actorName} ·{" "}
                        {new Date(e.at).toLocaleString(ui.locale)}
                      </p>
                      <small>
                        {e.failureCode
                          ? ui.label(e.failureCode.replace(/^tpl_error_/, ""))
                          : e.after.join(" · ")}
                      </small>
                    </article>
                  ))}
                {!data.log.some((e) => e.target === row.code) && (
                  <p>{t("noRecords")}</p>
                )}
              </div>
            </Dialog>
          )}
          {manage && (
            <>
              {dialog.kind === "metadata" && (
                <MetadataDrawer
                  ui={ui}
                  row={row}
                  expected={dialog.expected!}
                  close={close}
                  saved={() => {}}
                />
              )}
              {dialog.kind === "export" && (
                <ExportDialog
                  ui={ui}
                  row={row}
                  expected={dialog.expected!}
                  close={close}
                />
              )}
              {dialog.kind === "publish" && (
                <PublishDialog
                  ui={ui}
                  row={row}
                  expected={dialog.expected!}
                  close={close}
                  done={() => {}}
                />
              )}
              {["offlineAction", "delete", "copy"].includes(dialog.kind) && (
                <Dialog
                  title={t(dialog.kind)}
                  submit={t("confirm")}
                  close={close}
                  error={err}
                  save={async () => {
                    const op =
                      dialog.kind === "offlineAction"
                        ? "offline"
                        : dialog.kind === "delete"
                          ? "delete"
                          : "copy";
                    const r = await ui.run({
                      op,
                      id: row.id,
                      expected: dialog.expected!,
                    });
                    if (r.error) fail(ui.label(r.error));
                    else {
                      close();
                      if (op === "copy") openEditor(r.id!);
                    }
                  }}
                >
                  <p>
                    {row.meta.names.en} · {row.code}
                  </p>
                  <p>{t(dialog.kind + "Note")}</p>
                </Dialog>
              )}
            </>
          )}
        </>
      )}
    </ManagementPage>
  );
}
