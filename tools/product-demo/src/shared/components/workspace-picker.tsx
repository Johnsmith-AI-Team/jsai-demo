"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { Button } from "@ai-live/ui";
import {
  Building2,
  RefreshCw,
  Search,
  Check,
  CircleAlert,
  FileText,
  LoaderCircle,
  X,
} from "lucide-react";
import { useFrame } from "./frame-context";
import { DesignLayer } from "./design-layer";
import { findWorkspaces, workspacePageSize } from "../data/workspace-directory";
import { ContentSkeleton } from "./loading-feedback";

type Stage = "list" | "loading" | "listError" | "draft" | "switching" | "error";
export function WorkspacePicker({
  close,
  failed,
}: {
  close: () => void;
  failed: boolean;
}) {
  const f = useFrame(),
    t = useTranslations("design"),
    locale = useLocale(),
    router = useRouter(),
    params = useSearchParams();
  const spaces = f.workspaces;
  const [query, setQuery] = useState(""),
    [limit, setLimit] = useState(workspacePageSize);
  const [paging, setPaging] = useState(false),
    [pageError, setPageError] = useState(false);
  const pageTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    pageFault = useRef(false);
  const list = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null);
  const matches = findWorkspaces(spaces, query),
    shown = matches.slice(0, limit);
  const [stage, setStage] = useState<Stage>(
    failed ? "error" : f.caseId === "list-fail" ? "listError" : "list",
  );
  const [target, setTarget] = useState(
    spaces.find((s) => s.name !== f.space)?.name ?? f.space,
  );
  const failedOnce = useRef(failed),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actions = useRef<HTMLDivElement>(null),
    status = useRef<HTMLHeadingElement>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (pageTimer.current) clearTimeout(pageTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (stage === "switching") status.current?.focus({ preventScroll: true });
    if (stage === "error" || stage === "draft" || stage === "listError")
      actions.current
        ?.querySelector<HTMLElement>(
          stage === "draft" ? "button" : "button:last-child",
        )
        ?.focus({ preventScroll: true });
  }, [stage]);
  function switchTo(s: string) {
    if (
      timer.current ||
      !spaces.some((x) => (x.source ? x.source + ":" + x.handle : x.name) === s)
    )
      return;
    stopPage();
    if (s === f.selection) {
      close();
      return;
    }
    setTarget(s);
    if (f.caseId === "workspace-draft" && stage === "list") {
      setStage("draft");
      return;
    }
    setStage("switching");
    timer.current = setTimeout(() => {
      timer.current = null;
      if (f.caseId === "switch-fail" && !failedOnce.current) {
        failedOnce.current = true;
        setStage("error");
        return;
      }
      f.setSpace(s);
      if (!f.managed && (f.caseId === "forbidden" || f.view !== "overview"))
        router.push(
          `/${locale}/web/${params.has("presentation") ? "?presentation=1" : ""}`,
        );
      close();
    }, 380);
  }
  function stopPage() {
    if (pageTimer.current) clearTimeout(pageTimer.current);
    pageTimer.current = null;
    setPaging(false);
    setPageError(false);
  }
  function firstPage() {
    stopPage();
    setLimit(workspacePageSize);
    list.current?.scrollTo(0, 0);
  }
  function more() {
    if (stage !== "list" || pageTimer.current || shown.length >= matches.length)
      return;
    setPaging(true);
    setPageError(false);
    pageTimer.current = setTimeout(() => {
      pageTimer.current = null;
      setPaging(false);
      if (f.caseId === "page-fail" && !pageFault.current) {
        pageFault.current = true;
        setPageError(true);
      } else setLimit((n) => n + workspacePageSize);
    }, 240);
  }
  function reload() {
    if (timer.current) return;
    firstPage();
    setStage("loading");
    timer.current = setTimeout(() => {
      timer.current = null;
      setStage("list");
    }, 440);
  }
  if (stage === "list" || stage === "loading")
    return (
      <DesignLayer
        name="swap"
        title={t("swap")}
        icon={<Building2 size={18} aria-hidden="true" />}
        close={close}
      >
        <div className="space-tools">
          <label className="space-search">
            <Search size={16} aria-hidden="true" />
            <input
              data-initial-focus
              ref={field}
              type="search"
              value={query}
              aria-label={t("spaceSearch")}
              placeholder={t("spaceSearch")}
              onChange={(e) => {
                firstPage();
                setQuery(e.target.value);
              }}
            />
          </label>
          <button
            className="space-refresh"
            aria-label={t("spaceRefresh")}
            title={t("spaceRefresh")}
            aria-disabled={stage === "loading"}
            onClick={reload}
          >
            <RefreshCw
              size={16}
              aria-hidden="true"
              className={stage === "loading" ? "spin" : undefined}
            />
          </button>
        </div>
        <div
          className="space-options scroll-area"
          ref={list}
          aria-busy={stage === "loading" || paging}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (
              !pageError &&
              el.scrollHeight - el.scrollTop - el.clientHeight < 32
            )
              more();
          }}
        >
          {stage === "loading" ? (
            <ContentSkeleton layout="directory" />
          ) : !matches.length ? (
            <div className="space-empty">
              <Search size={24} aria-hidden="true" />
              <b>{t(query ? "spaceNoMatches" : "noSpace")}</b>
              {query && (
                <button
                  onClick={() => {
                    firstPage();
                    setQuery("");
                    field.current?.focus();
                  }}
                >
                  {t("clearSearch")}
                </button>
              )}
            </div>
          ) : (
            <>
              {shown.map(
                ({ name: s, handle, owner, source, group, tags }, index) => {
                  const key = source ? source + ":" + handle : s;
                  return (
                    <Fragment key={key}>
                      {group && shown[index - 1]?.group !== group && (
                        <h3 className="mc-space-group">{group}</h3>
                      )}
                      <button
                        className="space-option"
                        aria-pressed={key === f.selection}
                        onClick={() => switchTo(key)}
                      >
                        <span className="space-monogram" aria-hidden="true">
                          {s.slice(0, 1)}
                        </span>
                        <span>
                          <strong>{s}</strong>
                          <small>
                            {source
                              ? handle
                              : handle.includes("@")
                                ? handle
                                : `@${handle}`}
                            {!source || source === "member"
                              ? " · " + t(owner ? "spaceOwner" : "spaceMember")
                              : tags
                                ? " · " + tags
                                : ""}
                          </small>
                        </span>
                        {key === f.selection && (
                          <span className="space-current">
                            <Check size={13} aria-hidden="true" />
                            {t("current")}
                          </span>
                        )}
                      </button>
                    </Fragment>
                  );
                },
              )}
              {shown.length < matches.length && (
                <button
                  className="space-more"
                  aria-disabled={paging}
                  onClick={more}
                >
                  {t(
                    pageError
                      ? "spaceRetryPage"
                      : paging
                        ? "spaceReading"
                        : "spaceMore",
                  )}
                </button>
              )}
            </>
          )}
        </div>
        <footer className="space-summary" role="status">
          {stage === "loading"
            ? t("spaceReading")
            : t("spaceCount", { shown: shown.length, total: matches.length })}
        </footer>
      </DesignLayer>
    );
  const busy = stage === "switching";
  const key = busy
    ? "spaceSwitching"
    : stage === "error"
      ? "spaceSwitchError"
      : stage === "draft"
        ? "spaceLeaveDraft"
        : "listFail";
  const note = busy
    ? "spaceChecking"
    : stage === "error"
      ? "spaceStayed"
      : stage === "draft"
        ? "spaceLostEdits"
        : "spaceListError";
  return (
    <DesignLayer
      name="swapFeedback"
      variant="switch-status"
      title={t(key)}
      customHeading
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="switch-message">
        <span className="layer-symbol" aria-hidden="true">
          {busy ? (
            <LoaderCircle size={20} className="spin" />
          ) : stage === "draft" ? (
            <FileText size={20} />
          ) : (
            <CircleAlert size={20} />
          )}
        </span>
        {!busy && (
          <button
            className="switch-x"
            onClick={close}
            aria-label={t("close")}
            title={t("close")}
          >
            <X size={16} />
          </button>
        )}
        <h2 ref={status} tabIndex={-1}>
          {t(key)}
        </h2>
        <p role="status">
          {t(note, {
            target:
              spaces.find((x) => x.source + ":" + x.handle === target)?.name ??
              target,
            current: f.space,
          })}
        </p>
      </div>
      <div className="switch-actions" ref={actions}>
        {busy ? (
          <small>{t("pleaseWait")}</small>
        ) : (
          <>
            <Button variant="outline" onClick={close}>
              {t(
                stage === "error"
                  ? "stayHere"
                  : stage === "draft"
                    ? "keep"
                    : "close",
              )}
            </Button>
            <Button
              onClick={() =>
                stage === "listError" ? reload() : switchTo(target)
              }
            >
              {t(
                stage === "error"
                  ? "switchAgain"
                  : stage === "draft"
                    ? "discardAndSwitch"
                    : "reloadContent",
              )}
            </Button>
          </>
        )}
      </div>
    </DesignLayer>
  );
}
