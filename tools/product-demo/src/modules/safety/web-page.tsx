"use client";
import { useRef, useState } from "react";
import { Button } from "@ai-live/ui";
import { BookOpenCheck, FlaskConical, Plus } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { useScenario } from "../../shared/scenario/scenario-context";
import { PageState } from "../../shared/components/ui";
import { workspace } from "../voices/access";
import type { Workspace } from "../voices/types";
import { MotionRail } from "../admin/controls";
import { Dialog, SearchField } from "../admin/management-ui";
import type { OrgWord } from "./data";
import { normalize } from "./engine";
import { orgError, pasteLine } from "./validation";
import { LinkButton, useSafety } from "./ui";
import { ScriptTest } from "./simulators";

export function WordRulesPage() {
  const f = useFrame(),
    [source, org] = f.selection?.split(":") ?? [];
  const w = { source: source ?? "", org: org ?? "", email: f.profileEmail };
  return <WorkspaceWords key={JSON.stringify(w)} w={w} />;
}
function WorkspaceWords({ w }: { w: Workspace }) {
  const ui = useSafety(),
    { t, data } = ui,
    { viewState } = useScenario(),
    user = workspace(data, w);
  const [kind, tab] = useState<OrgWord["kind"]>("banned"),
    [term, setTerm] = useState(""),
    [detail, setDetail] = useState(""),
    [q, search] = useState(""),
    [modal, open] = useState<"edit" | "paste" | "test" | null>(null),
    [original, setOriginal] = useState<OrgWord>(),
    [editing, edit] = useState<OrgWord>(),
    [lines, paste] = useState(""),
    [error, fail] = useState("");
  const composing = useRef(false),
    busy = useRef(false);
  if (!user) return <PageState state="forbidden" layout="table" />;
  if (viewState !== "normal")
    return <PageState state={viewState} layout="table" />;
  const actor = user.actor.id,
    pool = data.safety.orgWords.filter(
      (r) => r.org === w.org && r.kind === kind,
    );
  const entry = (text: string, detail: string): OrgWord => ({
    id: "",
    kind,
    org: w.org,
    text,
    detail,
  });
  const close = () => {
    open(null);
    fail("");
  };
  const submit = async (
    operation: "add" | "edit" | "delete" | "paste",
    rows: OrgWord[],
  ) => {
    if (busy.current) return;
    busy.current = true;
    try {
      const result = await ui.run(
        {
          type: "orgWords",
          w,
          operation,
          rows,
          original: operation === "delete" ? rows[0] : original,
        },
        actor,
      );
      if (result.error) {
        fail(ui.errorText(result));
        return;
      }
      if (operation === "add") {
        setTerm("");
        setDetail("");
      }
      close();
    } finally {
      busy.current = false;
    }
  };
  const extraLabel = t(kind === "banned" ? "replacement" : "detail");
  const batch = (modal === "paste" ? lines : "")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => entry(...pasteLine(l)));
  const seen = [...data.safety.orgWords];
  const checks = (batch.length <= 500 ? batch : []).map((r) => {
    const issue = orgError(seen, { ...r, id: "preview-" + seen.length });
    if (!issue) seen.push(r);
    return issue;
  });
  const skipped = checks.filter((k) => k === "duplicate").length,
    good = checks.filter((k) => !k).length;
  const current = original && pool.find((r) => r.id === original.id);
  const stale =
    !!original &&
    (!current ||
      current.detail !== original.detail ||
      current.text !== original.text);
  const needle = normalize(q);
  const filtered = pool.filter((r) =>
    normalize(r.text + " " + r.detail).includes(needle),
  );
  return (
    <div className="sf-web">
      <header>
        <div>
          <small>{user.customer.name}</small>
          <h1>{t("word-rules")}</h1>
        </div>
        <Button variant="outline" onClick={() => open("test")}>
          <FlaskConical size={16} />
          {t("selfTest")}
        </Button>
      </header>
      <p className="sf-notice">
        <BookOpenCheck size={18} />
        {t("workspaceHint")}
      </p>
      <section className="mg-panel sf-panel">
        <MotionRail className="mc-tabs" value={kind} label={t("word-rules")}>
          {(["banned", "allowed"] as const).map((k) => (
            <button
              key={k}
              aria-pressed={k === kind}
              onClick={() => {
                tab(k);
                setTerm("");
                setDetail("");
                search("");
                fail("");
              }}
            >
              {t(k)}
            </button>
          ))}
        </MotionRail>
        <div className="sf-compose">
          <div className="sf-heading">
            <p>{t(kind === "banned" ? "bannedHint" : "allowedHint")}</p>
            <span className="sf-quota" data-full={pool.length >= 500}>
              {t("quotaUsed", { n: pool.length })}
            </span>
          </div>
          <form
            className="sf-inline"
            onSubmit={(e) => {
              e.preventDefault();
              if (!composing.current) void submit("add", [entry(term, detail)]);
            }}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={() => {
              composing.current = false;
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                (composing.current ||
                  e.nativeEvent.isComposing ||
                  e.nativeEvent.keyCode === 229)
              )
                e.preventDefault();
            }}
          >
            <label className="sf-field">
              {t("text")}
              <input
                required
                maxLength={100}
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  fail("");
                }}
              />
            </label>
            <label className="sf-field">
              {extraLabel}
              <input
                maxLength={kind === "banned" ? 100 : 120}
                value={detail}
                onChange={(e) => setDetail(e.target.value)}
              />
            </label>
            <Button type="submit" disabled={!term.trim() || pool.length >= 500}>
              <Plus size={15} />
              {t("add")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                paste("");
                fail("");
                open("paste");
              }}
            >
              {t("paste")}
            </Button>
          </form>
          {error && !modal && (
            <p className="mg-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="sf-filters">
          <SearchField label={t("search")} value={q} onChange={search} />
        </div>
        <div className="sf-vocab">
          {filtered.map((r) => (
            <div key={r.id}>
              <div className="sf-cell">
                <b>{r.text}</b>
                <small>{r.detail || "—"}</small>
              </div>
              <div className="sf-links">
                <LinkButton
                  onClick={() => {
                    setOriginal(r);
                    edit({ ...r });
                    fail("");
                    open("edit");
                  }}
                >
                  {t("edit")}
                </LinkButton>
                <LinkButton onClick={() => void submit("delete", [r])}>
                  {t("delete")}
                </LinkButton>
              </div>
            </div>
          ))}
          {!filtered.length && (
            <div className="sf-empty">
              <p>{t("empty")}</p>
              {q && (
                <LinkButton onClick={() => search("")}>{t("reset")}</LinkButton>
              )}
            </div>
          )}
        </div>
      </section>
      {modal === "test" && (
        <ScriptTest ui={ui} customer={user.customer} close={close} />
      )}
      {modal === "edit" && editing && (
        <Dialog
          title={t("edit")}
          close={close}
          error={stale ? t(current ? "changedDraft" : "stale") : error}
          disabled={stale}
          submit={t("save")}
          save={() => submit("edit", [editing])}
        >
          <strong>{editing.text}</strong>
          {stale && current && (
            <LinkButton
              onClick={() => {
                setOriginal(current);
                edit({ ...current });
                fail("");
              }}
            >
              {t("loadLatest")}
            </LinkButton>
          )}
          <label>
            {extraLabel}
            <input
              maxLength={kind === "banned" ? 100 : 120}
              value={editing.detail}
              onChange={(e) => edit({ ...editing, detail: e.target.value })}
            />
          </label>
        </Dialog>
      )}
      {modal === "paste" && (
        <Dialog
          title={t("paste")}
          close={close}
          error={batch.length > 500 ? t("rowLimit") : error}
          disabled={!good || batch.length > 500}
          submit={t("importGood")}
          save={() => submit("paste", batch)}
        >
          <small>{t("pasteHint")}</small>
          <label>
            {t("lines")}
            <textarea
              rows={7}
              value={lines}
              onChange={(e) => paste(e.target.value)}
            />
          </label>
          {batch.length <= 500 && (
            <b role="status">
              {t("report", {
                total: batch.length,
                good,
                skip: skipped,
                bad: batch.length - good - skipped,
              })}
            </b>
          )}
          {checks.map(
            (issue, i) =>
              issue && (
                <small key={i}>
                  {batch[i]?.text} · {t(issue)}
                </small>
              ),
          )}
        </Dialog>
      )}
    </div>
  );
}
