"use client";
import { DemoSuggestions } from "../../shared/components/demo-select";
import { useRef, useState } from "react";
import { CheckCircle2, CircleAlert } from "lucide-react";
import { Dialog } from "../admin/management-ui";
import { visibleCustomers } from "../../shared/scenario/admin-access-model";
import { visibleSessions, type Payload } from "./actions";
import { sessionSnapshot, layerTitle } from "./library";
import {
  download,
  encodePackage,
  parsePackage,
  samplePackage,
  type Report,
} from "./packages";
import { currentVersion, layers, type Template, type Version } from "./types";
import { gates, gateKeys, structure } from "./validation";
import {
  Field,
  FilePicker,
  Select,
  MaterialView,
  Partners,
  sampleDownload,
  type UI,
} from "./ui";
export function ImportDialog({
  ui,
  close,
  apply,
  replace,
}: {
  ui: UI;
  close: () => void;
  apply: (p: Payload, files: Map<string, Blob>) => Promise<boolean>;
  replace?: boolean;
}) {
  const { t } = ui,
    [report, set] = useState<Report>(),
    [name, fileName] = useState(""),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    seq = useRef(0);
  async function read(blob: Promise<Blob>, name: string) {
    const n = ++seq.current;
    wait(true);
    set(undefined);
    fileName(name);
    fail("");
    try {
      const r = await parsePackage(
        await blob,
        name,
        ui.data.templates.materials,
      );
      if (seq.current === n) set(r);
    } catch {
      if (seq.current === n) fail(t("parseError"));
    } finally {
      if (seq.current === n) wait(false);
    }
  }
  return (
    <Dialog
      title={t(replace ? "replace" : "import")}
      close={close}
      submit={t(replace ? "confirmReplace" : "importDraft")}
      disabled={busy || !report?.payload}
      error={error}
      save={async () => {
        if (!report?.payload) return;
        try {
          if (await apply(report.payload, report.files)) close();
        } catch {
          fail(t("saveFailed"));
        }
      }}
    >
      <div className="tpl-stack">
        {replace && <p className="tpl-warn">{t("replaceNote")}</p>}
        <button
          type="button"
          className="mg-link"
          onClick={() => sampleDownload(ui)}
        >
          {t("sample")}
        </button>
        <FilePicker
          label={t("packageFile")}
          hint={t("packageHint")}
          accept=".json,.zip"
          onFile={(f) => void read(Promise.resolve(f), f.name)}
        />
        <div className="tpl-actions">
          {(["valid", "warning", "invalid"] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() =>
                read(samplePackage(k), k + (k === "invalid" ? ".json" : ".zip"))
              }
            >
              {t(k)}
            </button>
          ))}
        </div>
        {name && <strong>{name}</strong>}
        {busy && <p role="status">{t("reading")}</p>}
        {report && (
          <div aria-live="polite">
            {[
              ...report.errors.map((x) => ({ ...x, tone: "error" })),
              ...report.warnings.map((x) => ({ ...x, tone: "warningLabel" })),
            ].map((x, i) => (
              <p
                className={x.tone === "error" ? "tpl-import-error" : "tpl-warn"}
                key={i}
              >
                <b>{t(x.tone)}</b> · {x.at} {ui.label(x.key)}
              </p>
            ))}
            {report.payload && <p>{t("importReady")}</p>}
          </div>
        )}
      </div>
    </Dialog>
  );
}
export function ExtractDialog({
  ui,
  close,
  open,
}: {
  ui: UI;
  close: () => void;
  open: (id: string) => void;
}) {
  const { t } = ui,
    customers = visibleCustomers(ui.data, ui.id),
    [org, setOrg] = useState(customers[0]?.id ?? ""),
    [id, setId] = useState(""),
    [error, fail] = useState("");
  const list = visibleSessions(ui.data, ui.id, org),
    s = list.find((x) => x.id === id.trim()),
    snap = s && sessionSnapshot(s);
  return (
    <Dialog
      title={t("extract")}
      close={close}
      disabled={!s || s.ratio !== "9:16"}
      submit={t("extractDraft")}
      error={error}
      save={async () => {
        const r = await ui.run({ op: "extract", org, session: id.trim() });
        if (r.error) fail(ui.label(r.error));
        else {
          close();
          open(r.id!);
        }
      }}
    >
      <div className="tpl-stack">
        <Select
          searchable
          label={t("customer")}
          items={customers.map((c) => c.id)}
          value={org}
          display={(k) => customers.find((c) => c.id === k)!.name + " · " + k}
          set={(v) => {
            setOrg(v);
            setId("");
          }}
        />
        <Field label={t("session")}>
          <DemoSuggestions
            label={t("session")}
            value={id}
            change={setId}
            options={list.map((s) => ({
              value: s.id,
              label: s.name + " · " + s.ratio + " · " + s.id,
            }))}
          />
        </Field>
        {id && !s && <p className="tpl-warn">{t("scopeDenied")}</p>}
        {s && snap && (
          <>
            <b>
              {s.name} · {ui.channelName(s.platform)} · {s.ratio}
            </b>
            <p>
              {t("extractCounts", {
                global: snap.document.globalLayers.length,
                product: snap.document.productLayers.length,
                audio: snap.audio,
              })}
            </p>
            <p className="tpl-warn">
              {t(s.ratio === "9:16" ? "reviewNote" : "portraitOnly")}
            </p>
          </>
        )}
      </div>
    </Dialog>
  );
}
export function PublishDialog({
  ui,
  row,
  expected,
  payload,
  close,
  done,
}: {
  ui: UI;
  row: Template;
  expected: number;
  payload?: Payload;
  close: () => void;
  done: () => void;
}) {
  const { t } = ui,
    [consent, agree] = useState(false),
    [original, choose] = useState(false),
    [error, fail] = useState("");
  const v = original ? row.online! : (payload?.version ?? currentVersion(row));
  const state = payload
    ? {
        ...ui.data,
        templates: {
          ...ui.data.templates,
          materials: {
            ...ui.data.templates.materials,
            ...Object.fromEntries(payload.materials.map((m) => [m.id, m])),
          },
        },
      }
    : ui.data;
  const checks = gates(state, row, v, consent),
    title = t(
      row.status === "published"
        ? "publishUpdate"
        : row.status === "offline"
          ? "republish"
          : "publish",
    );
  return (
    <Dialog
      title={title}
      close={close}
      submit={title}
      disabled={checks.includes(false)}
      error={error}
      save={async () => {
        const r = await ui.run({
          op: "publish",
          id: row.id,
          expected,
          consent,
          original,
          payload: original ? undefined : payload,
        });
        if (r.error) fail(ui.label(r.error));
        else {
          done();
          close();
        }
      }}
    >
      <div className="tpl-stack">
        {row.status === "offline" && row.online && (row.draft || payload) && (
          <Select
            label={t("version")}
            items={["draft", "online"]}
            value={original ? "online" : "draft"}
            display={ui.label}
            set={(s) => choose(s === "online")}
          />
        )}
        <ul className="tpl-gates">
          {gateKeys.map((k, i) => (
            <li key={k} className={checks[i] ? "" : "tpl-warn"}>
              {checks[i] ? (
                <CheckCircle2 size={17} />
              ) : (
                <CircleAlert size={17} />
              )}{" "}
              {t(k)}
            </li>
          ))}
        </ul>
        {!checks[1] &&
          structure(v.document).map((issue, i) => (
            <p key={i} className="tpl-warn">
              {issue.at} {ui.label(issue.key)}
            </p>
          ))}
        {row.origin.source_org_id && (
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => agree(e.target.checked)}
            />{" "}
            {t("consent")}
          </label>
        )}
      </div>
    </Dialog>
  );
}
export function ExportDialog({
  ui,
  row,
  expected,
  version,
  localBackup = false,
  sourceRevision,
  close,
}: {
  ui: UI;
  row: Template;
  expected: number;
  version?: Version;
  localBackup?: boolean;
  sourceRevision?: number;
  close: () => void;
}) {
  const [track, choose] = useState(row.draft || version ? "draft" : "online"),
    [format, set] = useState("zip"),
    [error, fail] = useState(""),
    { t } = ui;
  return (
    <Dialog
      title={t(localBackup ? "backupEdits" : "export")}
      close={close}
      error={error}
      submit={t("download")}
      save={async () => {
        try {
          const v = track === "online" ? row.online! : (version ?? row.draft!),
            blob = await encodePackage(
              v,
              row.meta,
              row.origin,
              ui.data.templates.materials,
              format === "zip" ? "zip" : "json",
            );
          const r = await ui.run({
            op: "export",
            id: row.id,
            expected,
            track: localBackup
              ? "local"
              : track === "online"
                ? "online"
                : "draft",
            sourceRevision: sourceRevision ?? v.revision,
          });
          if (r.error) {
            fail(ui.label(r.error));
            return;
          }
          download(
            blob,
            row.code +
              "-" +
              (localBackup ? "local-v" + sourceRevision : track) +
              "." +
              format,
          );
          close();
        } catch {
          fail(t("missingAsset"));
        }
      }}
    >
      <div className="tpl-stack">
        {localBackup ? (
          <p className="tpl-note">{t("backupNote")}</p>
        ) : (
          <Select
            label={t("version")}
            items={[
              ...(row.online ? ["online"] : []),
              ...(row.draft || version ? ["draft"] : []),
            ]}
            value={track}
            set={choose}
            display={ui.label}
          />
        )}
        <Select
          label={t("format")}
          items={["zip", "json"]}
          value={format}
          set={set}
          display={(s) => t(s)}
        />
      </div>
    </Dialog>
  );
}
export function Preview({
  ui,
  row,
  close,
  edit,
}: {
  ui: UI;
  row: Template;
  close: () => void;
  edit: () => void;
}) {
  const [showVideo, toggleVideo] = useState(false);
  const [track, set] = useState(row.draft ? "draft" : "online"),
    v = (track === "online" ? row.online : row.draft) ?? currentVersion(row),
    { t } = ui,
    assets = ui.data.templates.materials;
  return (
    <Dialog
      wide
      title={t("preview")}
      close={close}
      footer={
        <button type="button" className="mg-link" onClick={edit}>
          {t(ui.manage ? "edit" : "readOnly")}
        </button>
      }
    >
      <div className="tpl-preview">
        <div className="tpl-poster">
          <div className="tpl-preview-frame">
            {showVideo && v.preview ? (
              <MaterialView key={v.preview} m={assets[v.preview]} video />
            ) : (
              <MaterialView m={assets[v.cover]} />
            )}
          </div>
          {v.preview && (
            <div
              className="tpl-view-switch"
              role="group"
              aria-label={t("preview")}
            >
              <button
                type="button"
                aria-pressed={!showVideo}
                onClick={() => toggleVideo(false)}
              >
                {t("coverArt")}
              </button>
              <button
                type="button"
                aria-pressed={showVideo}
                onClick={() => toggleVideo(true)}
              >
                {t("video")}
              </button>
            </div>
          )}
        </div>
        <div className="tpl-stack">
          <strong className="tpl-preview-name">
            {row.meta.names.en || row.code}
          </strong>
          {row.meta.names.zh && (
            <span className="tpl-note">{row.meta.names.zh}</span>
          )}
          <small>
            {row.code} · {v.pose && ui.label(v.pose)}
          </small>
          <Select
            label={t("version")}
            items={[
              ...(row.online ? ["online"] : []),
              ...(row.draft ? ["draft"] : []),
            ]}
            value={track}
            set={(v) => {
              set(v);
              toggleVideo(false);
            }}
            display={ui.label}
          />
          {row.meta.internalNote?.trim() && (
            <div className="tpl-internal-note">
              <small>{t("internalNote")}</small>
              <p>{row.meta.internalNote}</p>
            </div>
          )}
          <dl className="mg-facts">
            {Object.entries({
              platforms: ui.formatPlatforms(row.meta.platforms),
              ...Object.fromEntries(
                (["categories", "styles", "regions", "languages"] as const).map(
                  (k) => [
                    k,
                    row.meta[k]
                      .map((val) =>
                        k === "regions"
                          ? ui.countryName(val)
                          : ui.option(ui.dict[k], val),
                      )
                      .join(" · "),
                  ],
                ),
              ),
              interaction: ui.label(row.meta.interaction || "unset"),
              badge: ui.label(row.meta.badge || "unset"),
              weight: row.meta.weight,
            }).map(([k, v]) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{v || "—"}</dd>
              </div>
            ))}
          </dl>
          <Partners ui={ui} meta={row.meta} />
          <p>
            {t("source")} · {t(row.origin.kind)} {row.origin.source_org_id}{" "}
            {row.origin.source_content_id}
          </p>
          <p>
            {t("usage")} · {row.recent} / {row.total}
          </p>
          <details className="tpl-preview-layers">
            <summary>
              {t("layers")} · {layers(v.document).length}
            </summary>
            <ul>
              {layers(v.document).map((l) => (
                <li key={l.id}>
                  {layerTitle(l, ui.label)} · {ui.label(l.scope)} ·{" "}
                  {ui.label(l.type)}{" "}
                  {l.binding && " · " + ui.label(l.binding.kind)}
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </Dialog>
  );
}
