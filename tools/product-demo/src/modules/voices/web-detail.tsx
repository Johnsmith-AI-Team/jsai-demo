"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import {
  AudioLines,
  FileAudio,
  Headphones,
  History,
  NotebookText,
  Settings2,
} from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";
import { useScenario } from "../../shared/scenario/scenario-context";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { Dialog } from "../admin/management-ui";
import {
  Back,
  Badge,
  Timeline,
  TrainingSteps,
  useAuthor,
  dateTime,
} from "./common";
import { Source, useDictionary, previewTrack } from "./audio-ui";
import {
  decide,
  generate,
  reservationExpired,
  returned,
  type Action,
} from "./model";
import { quotaKey } from "./previews";
import { workspace } from "./access";
import { editVoices } from "./store";
import { Transport, usePlayback } from "./player";
import { CreateDialog } from "./create-dialog";
import type { Application, Workspace } from "./types";
function CustomerPreview({
  r,
  w,
  zone,
}: {
  r: Application;
  w: Workspace;
  zone: string;
}) {
  const { caseId } = useFrame(),
    t = useTranslations("voice"),
    dict = useDictionary(),
    player = usePlayback();
  const locale = useLocale();
  const preferred = locale === "zh-CN" ? locale : locale.split("-")[0]!;
  const [selected, select] = useState(
      caseId === "voice-limit" &&
        dict.choices("languages").some((o) => o.id === preferred)
        ? preferred
        : r.lang,
    ),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const code = dict.choices("languages").some((x) => x.id === selected)
    ? selected
    : (dict.choices("languages")[0]?.id ?? "");
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const { track, close } = player;
  useEffect(() => {
    if (track && track.code !== code) close();
  }, [track, code, close]);
  const p = r.previews[code],
    used =
      caseId === "voice-limit"
        ? 100
        : (dict.d.daily[quotaKey(w.org, now, zone)] ?? 0);
  async function make() {
    if (busy) return;
    if (caseId === "voice-limit") return fail("limit");
    wait(true);
    fail("");
    await new Promise((resolve) => setTimeout(resolve, 500));
    const result = await editVoices((s) =>
      generate(s, w, r.id, code, Date.now(), caseId === "voice-preview-error"),
    );
    tick(Date.now());
    wait(false);
    fail(result ?? "");
  }
  return (
    <section className="vm-stack vm-detail-card vm-listen-card">
      <div className="vm-between">
        <h2 className="vm-detail-title">
          <Headphones size={18} />
          {t("preview")}
        </h2>
        <DemoSelect
          searchable
          aria-label={t("testLang")}
          value={code}
          disabled={busy}
          onChange={(e) => {
            player.close();
            select(e.target.value);
            fail("");
          }}
        >
          {dict.options("languages")}
        </DemoSelect>
      </div>
      {p?.src ? (
        <>
          <Transport track={previewTrack(r, code, r.name)} player={player} />
          <div className="vm-preview-script">
            <small>{t("script")}</small>
            <p>{p.script}</p>
          </div>
        </>
      ) : (
        <div className="v-state-box" aria-busy={busy || !!p?.due}>
          <p role="status">
            {t(
              !code
                ? "noLanguages"
                : busy || p?.due
                  ? "generating"
                  : p?.error || "notGenerated",
            )}
          </p>
          {p?.state === "stopped" ? (
            <p>{t("contactOps")}</p>
          ) : (
            <button
              className="v-btn"
              disabled={busy || !!p?.due || !code}
              onClick={make}
            >
              {t(busy ? "generating" : p?.error ? "again" : "generate")}
            </button>
          )}
        </div>
      )}
      <small>
        {t("daily", { n: used })} · {zone || "UTC"}
      </small>
      {error && (error !== "limit" || used >= 100) && !p?.src && (
        <p role="alert" className="vm-alert">
          {t(error)}
        </p>
      )}
    </section>
  );
}
export function WebDetail({
  r,
  w,
  open,
  back,
}: {
  r: Application;
  w: Workspace;
  open: (id: string) => void;
  back: () => void;
}) {
  const s = useAccess(),
    { notify } = useScenario(),
    t = useTranslations("voice"),
    locale = useLocale(),
    author = useAuthor(),
    dict = useDictionary(),
    { customer, manage } = workspace(s, w)!;
  const [dialog, set] = useState<Action | "reapply">(),
    [error, fail] = useState("");
  const attempts = s.voices.requests.filter(
      (x) => x.org === w.org && x.voice === r.voice,
    ),
    latest = attempts[0]!.id === r.id;
  const status = r.status,
    refunded = returned(status) || status === "closed",
    settled = ["disabled", "blocked", "ready"].includes(status);
  const hint = {
    pending: "statusHintPending",
    queued: "statusHintTraining",
    training: "statusHintTraining",
    exception: "delayed",
    ready: "statusHintReady",
    failed: "statusHintFailed",
    rejected: "refunded",
    withdrawn: "recordWithdrawn",
    closed: "recordClosed",
    disabled: "disabledHint",
    blocked: "blockedHint",
  }[status];
  const links: (Action | "reapply")[] =
    !manage || !latest
      ? []
      : returned(status)
        ? ["reapply", "closeRecord"]
        : status === "pending"
          ? ["withdraw"]
          : status === "ready"
            ? ["disable"]
            : status === "disabled"
              ? ["resume"]
              : [];
  function actionButton(action: Action | "reapply") {
    return (
      <button
        key={action}
        className={"v-btn" + (action === "reapply" ? " primary" : "")}
        onClick={() => {
          fail("");
          set(action);
        }}
      >
        {["disable", "resume", "closeRecord"].includes(action) && (
          <Settings2 size={14} />
        )}
        {t(action)}
      </button>
    );
  }
  return (
    <section
      className="v-detail v-enter vm-voice-detail"
      data-testid="voice-detail"
    >
      <Back label={t("back")} onClick={back} />
      <header className="v-person">
        <i>
          <AudioLines size={24} />
        </i>
        <div>
          <div className="v-inline">
            <h1>{r.name}</h1>
            <Badge r={r} />
          </div>
          <p>
            {[t(r.gender), dict.lang(r.lang), r.description]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {status === "ready" && links.includes("disable") && (
          <div className="vm-detail-actions">{actionButton("disable")}</div>
        )}
      </header>
      <div className="v-detail-grid">
        <article className="vm-stack">
          {["pending", "queued", "training", "exception"].includes(status) && (
            <TrainingSteps r={r} />
          )}
          {status !== "ready" && (
            <div
              className={
                "v-status-box" + (status === "blocked" ? " vm-alert" : "")
              }
              data-status={status}
              aria-live="polite"
            >
              <b>
                {t(
                  r.expiredReturn && status !== "closed"
                    ? "expiredReturn"
                    : hint,
                )}
              </b>
              {r.events.at(-1)?.reason && <p>{r.events.at(-1)?.reason}</p>}
              {status === "failed" && !r.events.at(-1)?.reason && (
                <p>{t("trainingFatal")}</p>
              )}
              <div className="vm-line">{links.map(actionButton)}</div>
            </div>
          )}
          {status === "ready" && (
            <CustomerPreview r={r} w={w} zone={customer.zone} />
          )}
          <section className="vm-stack vm-detail-card">
            <h2 className="vm-detail-title">
              <FileAudio size={18} />
              {t("sourceAudio")}
            </h2>
            <Source clip={r.clip} />
          </section>
        </article>
        <aside className="vm-stack">
          <section className="vm-stack vm-detail-card">
            <h2 className="vm-detail-title">
              <NotebookText size={17} />
              {t("info")}
            </h2>
            <dl className="v-facts">
              {Object.entries({
                id: r.id,
                by: author(r.author, false, w.org),
                timestamp: dateTime(r.at, locale, customer.zone),
                credit: t(
                  r.expiredReturn
                    ? "expiredReturn"
                    : refunded
                      ? "refunded"
                      : settled
                        ? "settled"
                        : "charged",
                ),
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="vm-stack vm-detail-card">
            <h2 className="vm-detail-title">
              <History size={17} />
              {t("history")}
            </h2>
            {attempts.map((x) => (
              <section className="v-attempt" key={x.id}>
                <button
                  className="mg-link"
                  disabled={r.id === x.id}
                  onClick={() => open(x.id)}
                >
                  {x.name} · {x.id}
                </button>
                <Timeline r={x} zone={customer.zone} />
              </section>
            ))}
          </section>
        </aside>
      </div>
      {dialog === "reapply"
        ? links.includes(dialog) && (
            <CreateDialog
              w={w}
              original={r}
              open={open}
              close={() => set(undefined)}
            />
          )
        : dialog &&
          links.includes(dialog) && (
            <Dialog
              title={t(dialog)}
              submit={t(dialog)}
              close={() => set(undefined)}
              danger={dialog !== "resume"}
              error={error && t(error)}
              save={async () => {
                const e = await editVoices((s) =>
                  decide(s, w, r.id, dialog, "", Date.now()),
                );
                if (e) return fail(e);
                set(undefined);
                notify(t("applied"));
              }}
            >
              {dialog === "disable" && (
                <p>
                  {t("customImpact", {
                    live: r.live ?? 0,
                    planned: r.planned ?? 0,
                  })}
                </p>
              )}
              <p>
                {t(
                  dialog === "withdraw"
                    ? reservationExpired(s, r.id)
                      ? "expiredWarning"
                      : "confirmWithdraw"
                    : dialog === "closeRecord"
                      ? "confirmClose"
                      : dialog === "resume"
                        ? "confirmResume"
                        : "disabledHint",
                )}
              </p>
            </Dialog>
          )}
    </section>
  );
}
