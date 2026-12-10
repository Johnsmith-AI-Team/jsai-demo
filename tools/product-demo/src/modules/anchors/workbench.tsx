"use client";
import { Film, CircleAlert } from "lucide-react";
import { useState } from "react";
import { useAccess } from "../../shared/scenario/admin-access-store";
import { DataTable, Dialog, SearchField } from "../admin/management-ui";
import { Checks, Filter, options, Panel } from "../admin/controls";
import { useVoiceRoute, useAuthor, timecode } from "../voices/common";
import type { Workspace } from "../voices/types";
import {
  Action,
  Confirm,
  Field,
  State,
  Thumbnail,
  useText,
  useWrite,
} from "./common";
import { Player, Upload } from "./media-ui";
import { Wizard } from "./wizard";
import {
  active,
  available,
  customerStatus,
  effective,
  gb,
  locked,
  sku,
  skuMatches,
} from "./rules";
import { userScope } from "./access";
import {
  customerAction,
  uploadLease,
  type CustomerCommand,
} from "./customer-model";
import type { Clip, Clone } from "./types";
export function Workbench({ w, a }: { w: Workspace; a: Clone }) {
  const s = useAccess(),
    u = userScope(s, w)!,
    t = useText(),
    write = useWrite(),
    { update } = useVoiceRoute(),
    author = useAuthor();
  const [search, find] = useState(""),
    [filter, state] = useState(""),
    [linked, setLinked] = useState(""),
    [modal, show] = useState(""),
    [focus, setFocus] = useState(""),
    [withdrawBatch, setWithdrawBatch] = useState(""),
    [ids, select] = useState<string[]>([]),
    [removeIds, setRemoveIds] = useState<string[]>([]),
    [links, setLinks] = useState<string[]>([]),
    [clipName, setClipName] = useState(""),
    [productSearch, searchProducts] = useState("");
  const b = a.batches[0],
    busy = a.batches.some(active),
    manage = u.manage && !a.blocked,
    limits = effective(s.anchors, w.org),
    c = a.clips.find((x) => x.id === focus),
    products = u.customer.products;
  const run = (cmd: CustomerCommand) =>
    write((d) => customerAction(d, w, a.id, cmd));
  function open(mode: string, clip?: Clip) {
    if (mode === "remove") setRemoveIds(clip ? [clip.id] : visibleIds);
    show(mode);
    setFocus(clip?.id ?? "");
    searchProducts("");
    if (clip) {
      setLinks(clip.products);
      setClipName(clip.name);
    }
  }
  const clipState = (c: Clip) =>
    c.status !== "draft"
      ? c.status
      : c.review !== "pending"
        ? c.review
        : b?.status === "pending_review" && b.clips.includes(c.id)
          ? "pending_review"
          : "draft";
  const rows = a.clips.filter(
    (c) =>
      (c.name + " " + c.file).toLowerCase().includes(search.toLowerCase()) &&
      (!filter || filter === clipState(c)) &&
      (!linked || (linked === "bound") === !!c.products.length),
  );
  const protectedClip = (clip: Clip) =>
    (locked(a) && clip.id === a.config.main) ||
    clip.id === a.common ||
    !!(a.live && a.liveClips?.includes(clip.id));
  const visibleIds = rows
    .filter((c) => ids.includes(c.id) && !protectedClip(c))
    .map((c) => c.id);
  const pendingRejections =
    b?.status === "rejected"
      ? a.clips.filter((c) => b.clips.includes(c.id) && c.review === "rejected")
          .length
      : 0;
  const counts = b?.snapshot ?? a.clips;
  const canSubmit =
    !busy &&
    !a.disabled &&
    !pendingRejections &&
    a.clips.some((c) => !available(c) && c.review !== "rejected");
  return (
    <div className="an-web an-stack">
      <div className="an-heading">
        <Action label="back" onClick={() => update({ anchor: null })} />
        <div>
          <small>{a.id}</small>
          <h1>{a.name}</h1>
        </div>
        <State value={customerStatus(a)} />
        {busy && a.paid && <State value="expand" />}
      </div>
      {b && (
        <small>
          {b.id} · {author(b.author, false, a.org)} ·{" "}
          {t(b.status === "needs_ops_attention" ? "training" : b.status)}{" "}
          {b.reason}
        </small>
      )}
      {a.blocked && (
        <p className="an-alert">
          {t("blocked")} · {a.blockReason}
        </p>
      )}
      <div className="an-meters">
        {[
          { label: "uploaded", used: a.clips.length, max: limits.upload },
          {
            label: "trained",
            used: a.clips.filter(available).length,
            max: limits.train,
          },
          { label: "storage", used: gb(a.clips), max: limits.totalGB },
        ].map(({ label, used, max }) => (
          <div key={label} className="an-meter" data-full={used >= max}>
            <small>{t(label)}</small>
            <strong>
              {label === "storage" ? used.toFixed(2) : used} / {max}
              {label === "storage" ? " GB" : ""}
            </strong>
            <span className="an-track" aria-hidden="true">
              <span
                className="an-track-fill"
                style={{ width: Math.min(100, (used / max) * 100) + "%" }}
              />
            </span>
          </div>
        ))}
        <div>
          <small>{t("common")}</small>
          <strong>
            {a.clips.find((c) => c.id === a.common)?.name ??
              t("missingFallback")}
          </strong>
        </div>
      </div>
      {b?.status === "rejected" && (
        <div className="an-alert an-rejection" role="status">
          <CircleAlert size={19} aria-hidden="true" />
          <span>
            {t(pendingRejections ? "rejection" : "rejectionsResolved", {
              n: counts.filter((c) => c.review === "rejected").length,
              m: counts.filter((c) => c.review === "approved").length,
            })}
          </span>
          {pendingRejections > 0 && (
            <Action
              label="rejectedOnly"
              onClick={() => {
                find("");
                setLinked("");
                state("rejected");
              }}
            />
          )}
        </div>
      )}
      {manage && (
        <div className="an-row">
          <Action
            label="uploadFiles"
            primary={!canSubmit && !busy}
            disabled={busy}
            onClick={() => open("upload")}
          />
          <Action
            label={b?.status === "rejected" ? "resubmit" : "wizard"}
            primary={canSubmit}
            title={pendingRejections ? "fixClips" : undefined}
            disabled={!canSubmit}
            onClick={() => show("wizard")}
          />
          {b?.status === "pending_review" && (
            <Action
              label="withdraw"
              onClick={() => {
                setWithdrawBatch(b.id);
                show("withdraw");
              }}
            />
          )}
        </div>
      )}
      {!a.clips.length ? (
        <div className="an-empty an-empty-state">
          <Film size={30} aria-hidden="true" />
          <strong>{t(manage ? "firstUpload" : "clips")}</strong>
          <p>
            {t(manage ? "firstUploadHint" : "noResults", {
              n: limits.mainSeconds,
            })}
          </p>
        </div>
      ) : (
        <Panel title={t("clips")}>
          <div className="an-filters">
            <SearchField label={t("search")} value={search} onChange={find} />
            <Filter label={t("state")} value={filter} set={state}>
              {options(
                [
                  "draft",
                  "approved",
                  "rejected",
                  "pending_review",
                  "training",
                  "ready",
                  "failed",
                ],
                t,
              )}
            </Filter>
            <Filter label={t("bind")} value={linked} set={setLinked}>
              {options(["bound", "unbound"], t)}
            </Filter>
            {(filter || linked || search) && (
              <Action
                label="clearFilters"
                onClick={() => {
                  state("");
                  setLinked("");
                  find("");
                }}
              />
            )}
            {manage && (
              <>
                <Action label="matchSku" onClick={() => show("sku")} />
                <Action
                  label="remove"
                  disabled={busy || !visibleIds.length}
                  onClick={() => open("remove")}
                />
              </>
            )}
          </div>
          <DataTable
            label={t("clips")}
            cols={[
              "selectAll",
              "clipName",
              "state",
              "bind",
              "asr",
              "action",
            ].map((k) => t(k))}
            rows={rows.map((clip) => ({
              id: clip.id,
              cells: [
                <input
                  key="sel"
                  type="checkbox"
                  aria-label={clip.file}
                  checked={ids.includes(clip.id)}
                  disabled={!manage || busy || protectedClip(clip)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...ids, clip.id]
                        : ids.filter((k) => k !== clip.id),
                    )
                  }
                />,
                <div className="an-row" key="n">
                  <Thumbnail
                    poster={a.poster}
                    name={clip.name}
                    id={clip.id}
                    open={() => open("preview", clip)}
                  />
                  <div>
                    {clip.name}
                    <small>
                      {timecode(clip.seconds)} ·{" "}
                      {(clip.bytes / 1024 ** 2).toFixed(1)} MB ·{" "}
                      {clip.id === a.config.main ? t("main") : ""}{" "}
                      {clip.id === a.common ? t("common") : ""}
                    </small>
                  </div>
                </div>,
                <div key="s">
                  <State value={clipState(clip)} />
                  {clip.reason && (
                    <small className="mc-danger">{clip.reason}</small>
                  )}
                </div>,
                <div key="p">
                  {clip.products.join(", ") || "—"}
                  {manage && (
                    <Action label="bind" onClick={() => open("bind", clip)} />
                  )}
                </div>,
                <div key="asr">
                  {t(clip.asr)}{" "}
                  {clip.asr === "error" && manage && (
                    <Action
                      label="retryAsr"
                      onClick={() => run({ op: "retryAsr", clip: clip.id })}
                    />
                  )}
                  {clip.asr === "done" && (
                    <Action
                      label="copyText"
                      onClick={() => open("text", clip)}
                    />
                  )}
                </div>,
                manage && (
                  <div key="ops" className="an-row">
                    <Action
                      label="renameClip"
                      disabled={busy}
                      onClick={() => open("renameClip", clip)}
                    />
                    {available(clip) ? (
                      <Action
                        label="setCommon"
                        disabled={clip.id === a.common}
                        onClick={() => run({ op: "common", clip: clip.id })}
                      />
                    ) : (
                      <Action
                        label="replace"
                        disabled={
                          busy || (locked(a) && clip.id === a.config.main)
                        }
                        onClick={() => open("upload", clip)}
                      />
                    )}
                    <Action
                      label="remove"
                      disabled={
                        busy ||
                        !!(a.live && a.liveClips?.includes(clip.id)) ||
                        (locked(a) && clip.id === a.config.main)
                      }
                      title={
                        locked(a) && clip.id === a.config.main
                          ? "lockedMain"
                          : undefined
                      }
                      onClick={() => open("remove", clip)}
                    />
                  </div>
                ),
              ],
            }))}
          />
        </Panel>
      )}
      {manage && !busy && modal === "wizard" && (
        <Wizard w={w} a={a} close={() => show("")} />
      )}
      {manage && !busy && modal === "upload" && (
        <Dialog
          wide
          title={t(focus ? "replace" : "uploadFiles")}
          close={() => show("")}
        >
          <Upload
            products={products.map(sku)}
            single={!!focus}
            claim={(token, n) =>
              write((d) => uploadLease(d, w, a.id, token, n), "")
            }
            release={(token) =>
              write((d) => uploadLease(d, w, a.id, token, 0), "")
            }
            add={async (clips, lease) => {
              if (
                await run({
                  op: "upload",
                  clips,
                  lease,
                  replace: focus || undefined,
                })
              )
                show("");
            }}
          />
        </Dialog>
      )}
      {modal === "preview" && c && (
        <Player
          clip={c}
          poster={a.poster}
          close={() => show("")}
          background={a.config.mode === "scene" ? "fixed" : "transparent"}
        />
      )}
      {modal === "text" && c && (
        <Dialog title={t("asr")} close={() => show("")}>
          <p>{c.transcript}</p>
          <Action
            label="copyText"
            onClick={() => navigator.clipboard.writeText(c.transcript ?? "")}
          />
        </Dialog>
      )}
      {manage && modal === "renameClip" && c && (
        <Dialog
          title={t("renameClip")}
          close={() => show("")}
          save={async () => {
            if (await run({ op: "renameClip", clip: c.id, name: clipName }))
              show("");
          }}
        >
          <Field label="clipName">
            <input
              value={clipName}
              maxLength={60}
              required
              onChange={(e) => setClipName(e.target.value)}
            />
          </Field>
        </Dialog>
      )}
      {manage && modal === "bind" && c && (
        <Dialog
          title={t("bind")}
          close={() => show("")}
          save={async () => {
            if (await run({ op: "bind", clip: c.id, products: links }))
              show("");
          }}
        >
          <SearchField
            label={t("search")}
            value={productSearch}
            onChange={searchProducts}
          />
          <Checks
            ids={links}
            change={setLinks}
            items={products
              .filter((p) =>
                (p.name + sku(p))
                  .toLowerCase()
                  .includes(productSearch.toLowerCase()),
              )
              .map((p) => ({
                id: sku(p),
                name: p.name + " · " + sku(p),
              }))}
          />
        </Dialog>
      )}
      {manage && modal === "sku" && (
        <Confirm
          label="matchSku"
          close={() => show("")}
          run={() => run({ op: "matchSku" })}
        >
          {a.clips.map((x) => (
            <p key={x.id}>
              {x.file} →{" "}
              {products
                .filter((p) => skuMatches(x.file, sku(p)))
                .map((p) => p.name)
                .join(", ") || "—"}
            </p>
          ))}
        </Confirm>
      )}
      {manage && (modal === "remove" || modal === "withdraw") && (
        <Confirm
          label={modal}
          close={() => show("")}
          run={async () => {
            const ok = await run(
              modal === "withdraw"
                ? { op: "withdraw", batch: withdrawBatch }
                : { op: "remove", ids: removeIds },
            );
            if (ok) select([]);
            return ok;
          }}
        >
          {modal === "remove"
            ? t("selectedCount", { n: removeIds.length })
            : withdrawBatch}
          {modal === "remove" && (
            <p>
              {t("impact", {
                live: 0,
                total:
                  a.planned +
                  Object.values(s.anchors.studios).filter(
                    (room) =>
                      room.anchor === a.id &&
                      Object.values(room.map).some((k) =>
                        removeIds.includes(k),
                      ),
                  ).length,
              })}
            </p>
          )}
        </Confirm>
      )}
    </div>
  );
}
