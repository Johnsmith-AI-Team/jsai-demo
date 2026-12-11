"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useCallback,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  MonitorPlay,
  Pencil,
  Plus,
  ShoppingBag,
  Camera,
  Settings2,
  ImagePlus,
  ChevronUp,
  ChevronDown,
  PanelLeft,
  PanelRight,
  Scan,
  Play,
  Pause,
  Check,
  Circle,
  LoaderCircle,
  X,
  Copy,
  Eye,
  EyeOff,
  LockKeyhole,
  UnlockKeyhole,
  Trash2,
  Undo2,
  Redo2,
  GripVertical,
  Image as ImageIcon,
  Type,
  Video,
  UserRound,
  Layers3,
  SlidersHorizontal,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
} from "lucide-react";
import { Dialog } from "../admin/management-ui";
import { Field, FilePicker, Select, MaterialView, type UI } from "./ui";
import { Stage } from "./stage";
import { LayerInspector } from "./inspector";
import { MetadataDrawer } from "./metadata";
import { ExportDialog, ImportDialog, PublishDialog } from "./dialogs";
import {
  capture,
  defaultSimulation,
  simulatedProduct,
  type Simulation,
} from "./render";
import { align, moveLayers, visibleMove, keepOnStage } from "./geometry";
import {
  card,
  component,
  layerTitle,
  resolved,
  sampleProducts,
} from "./library";
import { ingest, materialBlob } from "./media";
import { materialState, partners } from "./validation";
import { localized } from "../voices/types";
import {
  bindings,
  currentVersion,
  fontId,
  fonts,
  framings,
  layer,
  layers,
  motion,
  normalizeFraming,
  ref,
  scopeKey,
  safeZones,
  type Material,
  type SafeZone,
  type Version,
  type VisualLayer,
  type VisualTemplateDocument,
} from "./types";
import type { Payload } from "./actions";
import type { Template } from "./types";
const alignTools = [
  ["left", AlignStartVertical],
  ["centerX", AlignCenterVertical],
  ["right", AlignEndVertical],
  ["top", AlignStartHorizontal],
  ["centerY", AlignCenterHorizontal],
  ["bottom", AlignEndHorizontal],
] as const;
function Tool({
  label,
  children,
  onClick,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="tpl-tool"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (notify: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
function watchVisibility(notify: () => void) {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
}
export function Editor({
  ui,
  row,
  guardEditor,
  close,
}: {
  ui: UI;
  row: Template;
  guardEditor: (id: string | null) => void;
  close: () => void;
}) {
  const { t, manage } = ui,
    assets = ui.data.templates.materials;
  const [version, setVersion] = useState<Version>(() =>
      structuredClone(currentVersion(row)),
    ),
    [base, setBase] = useState(version),
    [rev, revision] = useState(row.revision);
  const [past, undoStack] = useState<Version[]>([]),
    [future, redoStack] = useState<Version[]>([]),
    [ids, select] = useState<string[]>([]),
    [tab, setTab] = useState("layers");
  const [sim, simulate] = useState<Simulation>(() => {
      const framing = normalizeFraming(version.pose);
      return {
        ...defaultSimulation,
        lang:
          row.meta.languages.find((k) => Object.hasOwn(sampleProducts, k)) ??
          defaultSimulation.lang,
        host: framing === "universal" ? "half_body" : framing,
      };
    }),
    [showBbox, setShowBbox] = useState(true),
    [viewZone, viewSafe] = useState<SafeZone>(),
    [modal, show] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [rename, setRename] = useState(""),
    [group, setGroup] = useState("background"),
    [assetTerm, setAssetTerm] = useState(""),
    [placement, setPlacement] = useState("asBackdrop"),
    [insert, setInsert] = useState<(typeof bindings)[number]>("product_title");
  const narrow = useMediaQuery("(max-width: 800px)"),
    reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const foreground = useSyncExternalStore(
    watchVisibility,
    () => !document.hidden,
    () => false,
  );
  const [audience, setAudience] = useState(false);
  const [pane, setPane] = useState("canvas"),
    [simOpen, setSimOpen] = useState(false),
    [motionChoice, setMotionChoice] = useState<boolean>();
  const [dragOver, setDragOver] = useState("");
  const playing = motionChoice ?? !reduced;
  const resumeNavigation = useRef<(() => void) | null>(null),
    cancelNavigation = useRef<(() => void) | null>(null),
    allowPop = useRef(false),
    root = useRef<HTMLElement>(null);
  const dragged = useRef(""),
    fileInput = useRef<HTMLInputElement>(null),
    lock = useRef(false);
  const doc = version.document,
    active = layers(doc).filter((l) => ids.includes(l.id)),
    selected = active.length === 1 ? active[0] : undefined;
  const movable = active.filter((l) => !l.locked && !l.isBackground),
    dirty = version !== base,
    stale = row.revision !== rev;
  const recAnchor = partners(ui.data, row.meta).anchor;
  const anchorBbox = recAnchor?.framingMeta?.personBbox;
  const recAnchorName = recAnchor ? localized(recAnchor.name, ui.locale) : "";
  const bboxOverlay =
    showBbox && anchorBbox
      ? {
          ...anchorBbox,
          label:
            recAnchorName +
            (recAnchor?.framingMeta?.framingType
              ? " · " + ui.label(recAnchor.framingMeta.framingType).split("（")[0]
              : ""),
        }
      : null;
  function edit(next: Version) {
    if (!manage) return;
    undoStack((p) => [...p.slice(-59), version]);
    redoStack([]);
    setVersion(next);
  }
  function change(d: VisualTemplateDocument) {
    edit({ ...version, document: d });
  }
  function patch(l: VisualLayer) {
    change(moveLayers(doc, [l.id], () => l));
  }
  function undo() {
    if (!manage || !past.length) return;
    redoStack([version, ...future]);
    setVersion(past.at(-1)!);
    undoStack(past.slice(0, -1));
  }
  function redo() {
    if (!manage || !future.length) return;
    undoStack([...past, version]);
    setVersion(future[0]!);
    redoStack(future.slice(1));
  }
  function append(ls: VisualLayer[]) {
    const key = scopeKey(ls[0]!.scope);
    if (doc[key].length + ls.length > (key === "globalLayers" ? 30 : 15)) {
      fail(t("layerLimit"));
      return;
    }
    change({ ...doc, [key]: [...doc[key], ...ls] });
    if (ls.length > 1) setTab("layers");
    if (narrow) setPane("canvas");
    select(ls.map((l) => l.id));
    if (key === "productLayers") simulate({ ...sim, product: true });
  }
  function addText() {
    append([
      component(
        "text",
        crypto.randomUUID(),
        sim.product ? "product" : "global",
      ),
    ]);
  }
  function inspectSelection() {
    setPane("properties");
    requestAnimationFrame(() => {
      const field =
        root.current?.querySelector<HTMLElement>("[data-content-edit]") ??
        root.current?.querySelector<HTMLElement>(
          ".tpl-inspector input:not(:disabled)",
        );
      field?.focus({ preventScroll: true });
    });
  }
  function copyLayer() {
    if (!selected || selected.isAnchorSlot || selected.isBackground) return;
    append([
      {
        ...keepOnStage({
          ...structuredClone(selected),
          left: selected.left + 16,
          top: selected.top + 16,
        }),
        id: crypto.randomUUID(),
      },
    ]);
  }
  function remove() {
    const allowed = movable.filter((l) => !l.isAnchorSlot).map((l) => l.id);
    if (!allowed.length) return;
    change({
      ...doc,
      globalLayers: doc.globalLayers.filter((l) => !allowed.includes(l.id)),
      productLayers: doc.productLayers.filter((l) => !allowed.includes(l.id)),
    });
    select([]);
  }
  function fresh() {
    const v = structuredClone(currentVersion(row));
    setVersion(v);
    setBase(v);
    revision(row.revision);
    undoStack([]);
    redoStack([]);
    select([]);
    fail("");
  }
  useEffect(() => {
    root.current
      ?.querySelector<HTMLElement>(".tpl-stage")
      ?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => () => guardEditor(null), [guardEditor]);
  useLayoutEffect(() => {
    guardEditor(dirty || busy ? row.id : null);
    if (!dirty && !busy) return;
    const editorUrl = window.location.href;
    function leave(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    // Intercept before the URL changes where the Navigation API is available.
    const navigation = (
      window as Window & {
        navigation?: EventTarget & { traverseTo(key: string): unknown };
      }
    ).navigation;
    function traverse(e: Event) {
      const nav = e as Event & {
        navigationType: string;
        destination: { sameDocument: boolean; url: string; key: string };
      };
      if (
        !nav.cancelable ||
        allowPop.current ||
        nav.navigationType !== "traverse" ||
        !nav.destination.sameDocument ||
        nav.destination.url === editorUrl
      )
        return;
      e.preventDefault();
      if (!lock.current) {
        resumeNavigation.current = () =>
          navigation?.traverseTo(nav.destination.key);
        cancelNavigation.current = null;
        show("leave");
      }
    }
    function pop() {
      if (allowPop.current || window.location.href === editorUrl) return;
      const restore = () => window.history.pushState(null, "", editorUrl);
      if (lock.current) {
        restore();
        return;
      }
      // The route has already changed. The parent retains the editor until the
      // confirmation closes; restoring only on cancel preserves the destination.
      resumeNavigation.current = () => guardEditor(null);
      cancelNavigation.current = restore;
      show("leave");
    }
    navigation?.addEventListener("navigate", traverse);
    window.addEventListener("beforeunload", leave);
    window.addEventListener("popstate", pop, true);
    return () => {
      navigation?.removeEventListener("navigate", traverse);
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("popstate", pop, true);
    };
  }, [dirty, busy, row.id, guardEditor]);
  async function persist(
    payload: Payload = { version, materials: [] },
    op: "save" | "replace" = "save",
    files?: Map<string, Blob>,
  ) {
    const r = await ui.run({ op, id: row.id, expected: rev, payload }, files);
    if (r.error) {
      fail(ui.label(r.error) + (r.detail ? " · " + r.detail : ""));
      return false;
    }
    const next = { ...payload.version, revision: r.revision! };
    if (payload.version !== version) edit(next);
    setVersion(next);
    setBase(next);
    revision(r.revision!);
    fail("");
    return true;
  }
  async function task(fn: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      await fn();
    } catch (e) {
      fail(
        ui.label(
          e instanceof Error && t.has(e.message) ? e.message : "mediaError",
        ),
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal || document.querySelector("dialog[open]") || e.isComposing)
        return;
      if (e.key === "Tab" && root.current) {
        const focusable = Array.from(
          root.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"],summary',
          ),
        ).filter(
          (el) =>
            el.getClientRects().length &&
            !el.matches(":disabled") &&
            !el.closest("[inert]"),
        );
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        }
        if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
        return;
      }
      if (audience) {
        if (e.key === "Escape" && !e.defaultPrevented) {
          e.preventDefault();
          setAudience(false);
          root.current
            ?.querySelector<HTMLElement>(".tpl-audience-toggle")
            ?.focus();
        }
        return;
      }
      if (!manage || busy) return;
      const command = e.metaKey || e.ctrlKey,
        k = e.key.toLowerCase();
      if (command && k === "s") {
        e.preventDefault();
        if (dirty && !stale) void task(() => persist());
        return;
      }
      if (
        e.target instanceof HTMLElement &&
        (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
          e.target.isContentEditable)
      )
        return;
      if (command) {
        if (k === "d") {
          e.preventDefault();
          copyLayer();
        }
        if (k === "z" || k === "y") {
          e.preventDefault();
          if (k === "y" || e.shiftKey) redo();
          else undo();
        }
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        remove();
        return;
      }
      if (!e.key.startsWith("Arrow") || !movable.length) return;
      e.preventDefault();
      const n = e.shiftKey ? 10 : 1;
      const delta = visibleMove(
        movable,
        e.key === "ArrowLeft" ? -n : e.key === "ArrowRight" ? n : 0,
        e.key === "ArrowUp" ? -n : e.key === "ArrowDown" ? n : 0,
      );
      if (delta.dx || delta.dy)
        change(
          moveLayers(
            doc,
            movable.map((l) => l.id),
            (l) => ({ ...l, left: l.left + delta.dx, top: l.top + delta.dy }),
          ),
        );
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function withAsset(m: Material, replace?: VisualLayer): Version {
    const scope = sim.product ? "product" : "global";
    const update: Partial<VisualLayer> = {
      type: m.kind,
      materialRef: ref(m.id, m.kind),
      binding: null,
      objectFit: "cover",
      isLoop: m.kind === "video",
      needsCustomerAssetReview: false,
    };
    if (replace)
      return {
        ...version,
        document: moveLayers(doc, [replace.id], (l) => ({ ...l, ...update })),
      };
    const l = layer(
      crypto.randomUUID(),
      m.name.slice(0, 40),
      m.kind,
      scope,
      {
        left: 65,
        top: 520,
        width: 480,
        height: Math.round((480 * m.height) / m.width),
      },
      update,
    );
    const key = scopeKey(scope);
    if (doc[key].length >= (scope === "global" ? 30 : 15))
      throw Error("layerLimit");
    select([l.id]);
    return { ...version, document: { ...doc, [key]: [...doc[key], l] } };
  }
  function placeAsset(m: Material, target?: VisualLayer) {
    try {
      edit(withAsset(m, target));
      if (narrow) setPane("canvas");
    } catch {
      fail(t("layerLimit"));
    }
  }
  async function upload(
    file: Blob,
    name: string,
    where: "layer" | "cover" | "preview",
    replace?: VisualLayer,
    fault = false,
  ) {
    const group =
      where === "cover"
        ? "cover"
        : name.endsWith(".mp4")
          ? "video"
          : replace?.isBackground
            ? "background"
            : "sticker";
    const { material, file: blob } = await ingest(
      file,
      name,
      group,
      assets,
      where === "preview",
    );
    const next =
      where === "layer"
        ? withAsset(material, replace)
        : { ...version, [where]: material.id };
    await persist(
      {
        version: next,
        materials: [fault ? { ...material, fail: true } : material],
      },
      "save",
      blob ? new Map([[material.sha256, blob]]) : undefined,
    );
  }
  async function sampleVideo(fault: boolean) {
    const m = assets[fault ? "glow" : "motion"]!,
      src = await materialBlob(m);
    // A new sample upload has its own MP4 free box and follows the normal ingest/transcode path.
    const tag = new TextEncoder().encode(crypto.randomUUID()),
      header = new DataView(new ArrayBuffer(8));
    header.setUint32(0, tag.length + 8);
    header.setUint32(4, 0x66726565);
    await upload(
      new Blob([src, header.buffer, tag], { type: "video/mp4" }),
      fault ? "Glow test.mp4" : "Sale loop.mp4",
      "layer",
      selected?.isBackground ? selected : undefined,
      fault,
    );
  }
  const protectedLayer = selected?.isBackground || selected?.isAnchorSlot;
  function reorder(target: VisualLayer, sourceId: string) {
    const key = scopeKey(target.scope),
      list = [...doc[key]],
      i = list.findIndex((l) => l.id === sourceId),
      j = list.findIndex((l) => l.id === target.id);
    if (
      !manage ||
      i < 0 ||
      j < 0 ||
      i === j ||
      list[i]!.locked ||
      list[i]!.isBackground ||
      target.isBackground
    )
      return;
    list.splice(j, 0, list.splice(i, 1)[0]!);
    change({ ...doc, [key]: list });
  }
  const siblings = selected ? doc[scopeKey(selected.scope)] : [];
  const position = siblings.findIndex((l) => l.id === selected?.id);
  const icon = (
    label: string,
    child: ReactNode,
    fn: () => void,
    disabled = false,
  ) => (
    <Tool label={t(label)} onClick={fn} disabled={disabled}>
      {child}
    </Tool>
  );
  return (
    <section
      ref={root}
      className="tpl-editor"
      data-pane={audience ? "canvas" : pane}
      data-audience={audience}
      aria-label={t("editor")}
      aria-busy={busy}
    >
      <header className="tpl-editor-head">
        {icon(
          "back",
          <ArrowLeft />,
          () => (dirty ? show("leave") : close()),
          busy,
        )}
        <div className="tpl-editor-title">
          <small>
            {row.code} · v{rev}
          </small>
          <h1>{row.meta.names.en || row.code}</h1>
        </div>
        <span className="tpl-status">
          {t(
            !manage
              ? "readOnly"
              : row.online && (row.draft || dirty)
                ? "unpublished"
                : row.status,
          )}
        </span>
        <button
          type="button"
          className="tpl-audience-toggle"
          aria-pressed={audience}
          disabled={busy}
          onClick={() => setAudience(!audience)}
        >
          {audience ? <Pencil size={15} /> : <MonitorPlay size={16} />}{" "}
          {t(audience ? "returnToEdit" : "audiencePreview")}
        </button>
        {manage && (
          <div className="tpl-actions">
            <span className="tpl-save-state" role="status" data-dirty={dirty}>
              {busy ? (
                <LoaderCircle className="tpl-spin" size={13} />
              ) : dirty ? (
                <Circle size={9} />
              ) : (
                <Check size={14} />
              )}
              {t(busy ? "savingDraft" : dirty ? "localEdits" : "inSync")}
            </span>
            <button
              className={dirty ? "tpl-primary" : undefined}
              disabled={busy || stale || !dirty}
              onClick={() => task(() => persist())}
            >
              {t("saveDraft")}
            </button>
            <button
              className={dirty ? undefined : "tpl-primary"}
              disabled={
                busy ||
                stale ||
                (row.status === "published" && !dirty && !row.draft)
              }
              onClick={() => show("publish")}
            >
              {t(row.status === "published" ? "publishUpdate" : "publish")}
            </button>
            <DemoSelect
              disabled={busy}
              aria-label={t("more")}
              value=""
              onChange={(e) => show(e.target.value)}
            >
              <option value="">{t("more")}</option>
              {[
                "metadata",
                "replace",
                "export",
                ...(row.online && row.draft ? ["discard"] : []),
                "simulateConflict",
              ].map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </DemoSelect>
          </div>
        )}
      </header>
      {(error || stale) && (
        <div className="tpl-alert" role="alert">
          <span>{stale ? t("conflictError") : error}</span>
          {stale ? (
            <div className="tpl-actions">
              {manage && dirty && (
                <button onClick={() => show("export")}>
                  {t("backupEdits")}
                </button>
              )}
              <button onClick={() => (dirty ? show("reload") : fresh())}>
                {t("reload")}
              </button>
            </div>
          ) : (
            <Tool label={t("dismiss")} onClick={() => fail("")}>
              <X size={14} />
            </Tool>
          )}
        </div>
      )}
      <nav className="tpl-pane-nav" aria-label={t("editor")}>
        {(
          [
            ["layers", PanelLeft],
            ["canvas", Scan],
            ["properties", PanelRight],
          ] as const
        ).map(([k, Icon]) => (
          <button key={k} aria-pressed={pane === k} onClick={() => setPane(k)}>
            <Icon size={15} />
            {t(k)}
          </button>
        ))}
      </nav>
      <div className="tpl-editor-body" inert={busy || undefined}>
        <aside className="tpl-side scroll-area">
          <div className="tpl-tabs">
            {["layers", "materials"].map((k) => (
              <button
                key={k}
                aria-pressed={tab === k}
                onClick={() => setTab(k)}
              >
                {t(k)}
              </button>
            ))}
          </div>
          {tab === "layers" ? (
            <>
              {manage && (
                <div className="tpl-quick-add">
                  <span>{t("quickAdd")}</span>
                  <div>
                    <button onClick={addText}>
                      <Type size={15} />
                      {t("text")}
                      <Plus size={13} />
                    </button>
                    <button
                      onClick={() => {
                        setTab("materials");
                        requestAnimationFrame(() =>
                          root.current
                            ?.querySelector<HTMLElement>(".tpl-presets button")
                            ?.focus(),
                        );
                      }}
                    >
                      <ShoppingBag size={15} />
                      {t("addCard")}
                      <Plus size={13} />
                    </button>
                  </div>
                </div>
              )}
              {active.length > 0 && (
                <div className="tpl-layer-tools">
                  {icon("properties", <SlidersHorizontal />, () => select([]))}
                  {manage && (
                    <>
                      {icon(
                        "forwardLayer",
                        <ChevronUp />,
                        () => reorder(siblings[position + 1]!, selected!.id),
                        !selected ||
                          selected.locked ||
                          position >= siblings.length - 1,
                      )}
                      {icon(
                        "backwardLayer",
                        <ChevronDown />,
                        () => reorder(siblings[position - 1]!, selected!.id),
                        !selected ||
                          selected.locked ||
                          position < 1 ||
                          !!siblings[position - 1]?.isBackground,
                      )}
                      {icon(
                        "copyLayer",
                        <Copy />,
                        copyLayer,
                        !selected || protectedLayer,
                      )}
                      {icon(
                        "remove",
                        <Trash2 />,
                        remove,
                        !movable.some((l) => !l.isAnchorSlot),
                      )}
                    </>
                  )}
                </div>
              )}
              {(["product", "global"] as const)
                .filter((k) => sim.product || k === "global")
                .map((scope) => (
                  <details open className="tpl-layer-group" key={scope}>
                    <summary>
                      {t(scope)} <small>{doc[scopeKey(scope)].length}</small>
                    </summary>
                    {[...doc[scopeKey(scope)]].reverse().map((l) => (
                      <div
                        key={l.id}
                        className="tpl-layer-row"
                        data-selected={ids.includes(l.id)}
                        data-hidden={!l.visible}
                        data-drop={dragOver === l.id}
                        draggable={manage && !l.locked && !l.isBackground}
                        onDragStart={() => {
                          dragged.current = l.id;
                        }}
                        onDragOver={(e) => {
                          if (
                            !l.isBackground &&
                            l.id !== dragged.current &&
                            doc[scopeKey(l.scope)].some(
                              (x) => x.id === dragged.current,
                            )
                          ) {
                            e.preventDefault();
                            setDragOver(l.id);
                          }
                        }}
                        onDragEnd={() => {
                          dragged.current = "";
                          setDragOver("");
                        }}
                        onDrop={() => {
                          reorder(l, dragged.current);
                          dragged.current = "";
                          setDragOver("");
                        }}
                      >
                        <span className="tpl-layer-kind" aria-hidden="true">
                          {l.type === "text" ? (
                            <Type />
                          ) : l.type === "video" ? (
                            <Video />
                          ) : l.isAnchorSlot ? (
                            <UserRound />
                          ) : (
                            <ImageIcon />
                          )}
                          {!l.locked && manage && (
                            <GripVertical className="tpl-row-grip" />
                          )}
                        </span>
                        {rename === l.id ? (
                          <input
                            autoFocus
                            defaultValue={l.name}
                            maxLength={40}
                            onBlur={(e) => {
                              if (
                                e.target.value.trim() &&
                                e.target.value.trim() !== l.name
                              )
                                patch({ ...l, name: e.target.value.trim() });
                              setRename("");
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") e.currentTarget.blur();
                              if (e.key === "Escape") {
                                e.currentTarget.value = l.name;
                                setRename("");
                              }
                            }}
                          />
                        ) : (
                          <button
                            className="tpl-layer-name"
                            onDoubleClick={() => manage && setRename(l.id)}
                            onClick={(e) => {
                              if (narrow && !e.shiftKey) setPane("properties");
                              select(
                                e.shiftKey
                                  ? ids.includes(l.id)
                                    ? ids.filter((x) => x !== l.id)
                                    : [...ids, l.id]
                                  : [l.id],
                              );
                            }}
                          >
                            {l.needsCustomerAssetReview && (
                              <i className="tpl-dot" />
                            )}
                            {layerTitle(l, ui.label)}
                          </button>
                        )}
                        {manage && (
                          <>
                            <Tool
                              label={t(l.visible ? "hideLayer" : "showLayer", {
                                name: layerTitle(l, ui.label),
                              })}
                              onClick={() =>
                                patch({ ...l, visible: !l.visible })
                              }
                            >
                              {l.visible ? <Eye /> : <EyeOff />}
                            </Tool>
                            <Tool
                              label={t(l.locked ? "unlockLayer" : "lockLayer", {
                                name: layerTitle(l, ui.label),
                              })}
                              disabled={l.isBackground}
                              onClick={() => patch({ ...l, locked: !l.locked })}
                            >
                              {l.locked ? <LockKeyhole /> : <UnlockKeyhole />}
                            </Tool>
                          </>
                        )}
                      </div>
                    ))}
                  </details>
                ))}
            </>
          ) : (
            <fieldset disabled={!manage || busy} className="tpl-stack tpl-pad">
              <h3>{t("cards")}</h3>
              <div className="tpl-presets">
                {["classic", "sale", "ribbon"].map((k, i) => (
                  <button
                    key={k}
                    onClick={() => append(card(i, crypto.randomUUID()))}
                  >
                    <span
                      aria-hidden="true"
                      className={"tpl-preset-sample preset-" + k}
                    >
                      <i />
                      <b />
                      <em />
                    </span>
                    {t(k)}
                  </button>
                ))}
              </div>
              <button onClick={addText}>{t("addText")}</button>
              <Select
                searchable
                label={t("binding")}
                items={bindings}
                value={insert}
                set={(s) => setInsert(s as typeof insert)}
                display={ui.label}
              />
              <button
                onClick={() => append([component(insert, crypto.randomUUID())])}
              >
                {t("addBinding")}
              </button>
              <h3>{t("official")}</h3>
              <Select
                label={t("assetGroup")}
                items={["background", "sticker", "video", "font"]}
                value={group}
                set={(v) => {
                  setGroup(v);
                  setPlacement(v === "background" ? "asBackdrop" : "asOverlay");
                }}
                display={ui.label}
              />
              <Field label={t("assetSearch")}>
                <input
                  type="search"
                  value={assetTerm}
                  onChange={(e) => setAssetTerm(e.target.value)}
                />
              </Field>
              {group !== "font" && (
                <Select
                  label={t("placement")}
                  items={["asBackdrop", "asOverlay"]}
                  value={placement}
                  set={setPlacement}
                  display={ui.label}
                />
              )}
              {group === "font" ? (
                fonts
                  .filter((f) =>
                    f.toLowerCase().includes(assetTerm.trim().toLowerCase()),
                  )
                  .map((f) => (
                    <button
                      key={f}
                      onClick={() => {
                        if (selected?.textStyle)
                          patch({
                            ...selected,
                            textStyle: {
                              ...selected.textStyle,
                              fontFamily: f,
                              fontMaterialId: fontId(f),
                            },
                          });
                        else {
                          const l = component(
                            "text",
                            crypto.randomUUID(),
                            "global",
                          );
                          l.textStyle = {
                            ...l.textStyle!,
                            fontFamily: f,
                            fontMaterialId: fontId(f),
                          };
                          append([l]);
                        }
                      }}
                    >
                      {f}
                    </button>
                  ))
              ) : (
                <div className="tpl-swatches">
                  {Object.values(assets)
                    .filter(
                      (m) =>
                        m.group === group &&
                        m.name
                          .toLowerCase()
                          .includes(assetTerm.trim().toLowerCase()),
                    )
                    .map((m) => (
                      <button
                        key={m.id}
                        title={m.name}
                        onClick={() =>
                          placeAsset(
                            m,
                            placement === "asBackdrop"
                              ? doc.globalLayers[0]
                              : undefined,
                          )
                        }
                      >
                        {m.kind === "image" && <MaterialView m={m} />}
                        <small>{m.name}</small>
                      </button>
                    ))}
                </div>
              )}
              <input
                hidden
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    void task(() =>
                      upload(
                        f,
                        f.name,
                        "layer",
                        selected?.isBackground ? selected : undefined,
                      ),
                    );
                  e.target.value = "";
                }}
              />
              <button onClick={() => fileInput.current?.click()}>
                {t("upload")}
              </button>
              <button onClick={() => placeAsset(assets.ivory!)}>
                {t("sampleImage")}
              </button>
              <button onClick={() => task(() => sampleVideo(false))}>
                {t("sampleVideo")}
              </button>
              <button onClick={() => task(() => sampleVideo(true))}>
                {t("sampleFailed")}
              </button>
            </fieldset>
          )}
        </aside>
        <main className="tpl-workarea">
          <div className="tpl-canvas-tools">
            <div className="tpl-tabs">
              {["global", "product"].map((k) => (
                <button
                  key={k}
                  aria-pressed={sim.product === (k === "product")}
                  onClick={() => {
                    simulate({ ...sim, product: k === "product" });
                    select([]);
                  }}
                >
                  {t(k === "global" ? "globalView" : "productView")}
                </button>
              ))}
            </div>
            <Select
              label={t("safeZone")}
              disabled={busy}
              value={viewZone ?? doc.safeZoneProfile ?? "none"}
              items={safeZones}
              display={ui.label}
              set={(v) =>
                manage
                  ? change({ ...doc, safeZoneProfile: v as SafeZone })
                  : viewSafe(v as SafeZone)
              }
            />
          </div>
          <div
            className="tpl-board"
            onPointerDown={(e) => {
              if (!audience && e.target === e.currentTarget) select([]);
            }}
          >
            <Stage
              doc={doc}
              clean={audience}
              inspect={selected && manage ? inspectSelection : undefined}
              sim={sim}
              playing={
                playing &&
                foreground &&
                !modal &&
                (audience || !narrow || pane === "canvas")
              }
              zone={
                audience ? "none" : (viewZone ?? doc.safeZoneProfile ?? "none")
              }
              personBbox={audience ? null : bboxOverlay}
              ids={audience ? [] : ids}
              select={select}
              edit={manage && !busy && !audience ? change : undefined}
              assets={assets}
            />
            <div className="tpl-board-meta" aria-hidden="true">
              <span>1080 × 1920</span>
              <span>
                {(selected && layerTitle(selected, ui.label)) ??
                  (active.length
                    ? t("selectedCount", { count: active.length })
                    : "")}
              </span>
            </div>
            {manage &&
              (movable.length > 0 || past.length > 0 || future.length > 0) && (
                <div className="tpl-float">
                  {selected && narrow && (
                    <button
                      className="tpl-edit-selected"
                      onClick={inspectSelection}
                    >
                      <Pencil size={14} />
                      {t("editLayer")}
                    </button>
                  )}
                  {icon("undo", <Undo2 />, undo, !past.length)}
                  {icon("redo", <Redo2 />, redo, !future.length)}
                  {movable.length > 0 &&
                    alignTools.map(([k, Icon]) => (
                      <Tool
                        key={k}
                        label={t(k)}
                        disabled={!movable.length}
                        onClick={() => change(align(doc, movable, k))}
                      >
                        <Icon />
                      </Tool>
                    ))}
                </div>
              )}
          </div>
          <div className="tpl-sim-wrap">
            <button
              className="tpl-sim-toggle"
              aria-expanded={simOpen}
              onClick={() => setSimOpen(!simOpen)}
            >
              <SlidersHorizontal size={15} />
              {t("simulation")}
              <ChevronDown size={14} />
            </button>
            {motion(version) === "dynamic" && (
              <button
                className="tpl-play"
                aria-label={t(playing ? "pauseMotion" : "playMotion")}
                title={t(playing ? "pauseMotion" : "playMotion")}
                onClick={() => setMotionChoice(!playing)}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
            )}
            <div className="tpl-simulator" data-open={simOpen}>
              <Select
                searchable
                label={t("sampleHost")}
                items={["closeup", "half_body", "full_body", "hidden"]}
                value={
                  sim.host === "hidden" ? "hidden" : normalizeFraming(sim.host)
                }
                display={ui.label}
                set={(host) => simulate({ ...sim, host })}
              />
              <Select
                searchable
                label={t("sampleProduct")}
                items={["en", "id", "th", "vi", "zh", "ja", "placeholders"]}
                display={(k) =>
                  k === "placeholders"
                    ? t("placeholderPreview")
                    : (new Intl.DisplayNames(ui.locale, {
                        type: "language",
                      }).of(k) ?? k)
                }
                value={sim.lang}
                set={(lang) => simulate({ ...sim, lang, product: true })}
              />
              <label>
                <input
                  type="checkbox"
                  checked={sim.empty}
                  onChange={(e) =>
                    simulate({ ...sim, empty: e.target.checked, product: true })
                  }
                />{" "}
                {t("emptyPrice")}
              </label>
              {anchorBbox && !audience && (
                <label className="tpl-bbox-toggle">
                  <input
                    type="checkbox"
                    checked={showBbox}
                    onChange={(e) => setShowBbox(e.target.checked)}
                  />{" "}
                  {t("showBbox")}
                </label>
              )}
            </div>
          </div>
        </main>
        <aside className="tpl-side tpl-pad tpl-inspector scroll-area">
          <div className="tpl-section-title">
            <Layers3 size={16} />
            <strong>
              {active.length > 1
                ? t("selectedCount", { count: active.length })
                : selected
                  ? layerTitle(selected, ui.label)
                  : t("templateSettings")}
            </strong>
            {active.length > 0 && (
              <button onClick={() => select([])}>{t("deselect")}</button>
            )}
          </div>
          <fieldset disabled={!manage || busy} className="tpl-stack">
            {active.length > 1 ? (
              <div className="tpl-stack">
                <ul>
                  {active.map((l) => (
                    <li key={l.id}>{l.name}</li>
                  ))}
                </ul>
                <div className="tpl-layer-tools">
                  {alignTools.map(([k, Icon]) =>
                    icon(
                      k,
                      <Icon />,
                      () => change(align(doc, movable, k)),
                      !movable.length,
                    ),
                  )}
                </div>
              </div>
            ) : selected ? (
              <LayerInspector
                key={selected.id}
                ui={ui}
                l={selected}
                change={patch}
                anchorHint={
                  anchorBbox
                    ? t("bboxHint", { name: recAnchorName })
                    : undefined
                }
                sample={
                  sim.product
                    ? resolved(
                        selected,
                        simulatedProduct(sim),
                        sim.lang === "placeholders",
                      )
                    : null
                }
                previewText={() =>
                  simulate({ ...sim, lang: "placeholders", product: true })
                }
                replace={(f) =>
                  task(() => upload(f, f.name, "layer", selected))
                }
              />
            ) : (
              <>
                <p className="tpl-pick-hint">{t("canvasHint")}</p>
                <section className="tpl-cover-settings">
                  <div className="tpl-mini-cover">
                    <MaterialView m={assets[version.cover]} />
                  </div>
                  <div>
                    <h3>{t("coverArt")}</h3>
                    <small>{t("withVersion")}</small>
                    <button
                      onClick={() =>
                        task(async () => {
                          await upload(
                            await capture(doc, sim, assets),
                            "Canvas.png",
                            "cover",
                          );
                        })
                      }
                    >
                      <Camera size={14} />
                      {t("capture")}
                    </button>
                  </div>
                </section>
                <details className="tpl-fold tpl-upload-fold">
                  <summary>
                    <ImagePlus size={14} />
                    {t("uploadSettings")}
                  </summary>
                  <div>
                    {(["cover", "preview"] as const).map((k) => (
                      <FilePicker
                        key={k}
                        label={t(
                          k === "cover" ? "uploadCover" : "uploadPreview",
                        )}
                        hint={t(k === "cover" ? "coverHint" : "previewHint")}
                        accept={
                          k === "cover"
                            ? "image/png,image/jpeg,image/webp"
                            : "video/mp4"
                        }
                        onFile={(f) => void task(() => upload(f, f.name, k))}
                      />
                    ))}
                  </div>
                </details>
                <Select
                  label={t("pose")}
                  items={framings}
                  value={normalizeFraming(version.pose)}
                  set={(pose) => edit({ ...version, pose })}
                  display={ui.label}
                />
                <small>
                  {t("motion")} · {t(motion(version))}
                </small>
                <div className="tpl-listing-settings">
                  <h3>
                    <Settings2 size={16} />
                    {t("listingInfo")}
                  </h3>
                  <small>{t("immediate")}</small>
                  <button onClick={() => show("metadata")}>
                    {t("metadata")}
                  </button>
                </div>
              </>
            )}
            {Array.from(
              new Set(
                [
                  version.preview,
                  ...layers(doc).map((l) => l.materialRef?.materialId),
                ].filter((s): s is string => !!s),
              ),
            ).map((id) => {
              const m = assets[id];
              if (!m || m.kind !== "video") return null;
              const state = materialState(m);
              return (
                <div
                  className={state === "ready" ? "tpl-note" : "tpl-warn"}
                  key={id}
                >
                  {m.name} · {t(state)}{" "}
                  {state === "failed" && (
                    <button
                      onClick={() =>
                        task(async () => {
                          const r = await ui.run({
                            op: "retry",
                            id: row.id,
                            expected: rev,
                            material: id,
                          });
                          if (r.revision) revision(r.revision);
                        })
                      }
                    >
                      {t("retry")}
                    </button>
                  )}
                </div>
              );
            })}
          </fieldset>
        </aside>
      </div>
      {modal === "metadata" && (
        <MetadataDrawer
          ui={ui}
          row={row}
          expected={rev}
          close={() => show("")}
          saved={revision}
        />
      )}
      {modal === "replace" && (
        <ImportDialog
          ui={ui}
          replace
          close={() => show("")}
          apply={(p, files) => persist(p, "replace", files)}
        />
      )}
      {manage && modal === "export" && (
        <ExportDialog
          ui={ui}
          row={row}
          expected={stale ? row.revision : rev}
          sourceRevision={rev}
          localBackup={stale && dirty}
          version={dirty ? version : (row.draft ?? undefined)}
          close={() => show("")}
        />
      )}
      {modal === "publish" && (
        <PublishDialog
          ui={ui}
          row={row}
          expected={rev}
          payload={dirty ? { version, materials: [] } : undefined}
          close={() => show("")}
          done={() => {
            close();
          }}
        />
      )}
      {["leave", "reload", "discard", "simulateConflict"].includes(modal) && (
        <Dialog
          title={t(modal)}
          submit={t("confirm")}
          close={() => {
            cancelNavigation.current?.();
            cancelNavigation.current = null;
            resumeNavigation.current = null;
            show("");
          }}
          save={async () => {
            if (modal === "reload") {
              fresh();
              show("");
              return;
            }
            if (modal === "leave") {
              if (resumeNavigation.current) {
                allowPop.current = true;
                guardEditor(null);
                resumeNavigation.current();
              } else close();
              return;
            }
            const r = await ui.run({
              op: modal === "discard" ? "discard" : "conflict",
              id: row.id,
              expected: rev,
            });
            if (r.error) fail(ui.label(r.error));
            else if (modal === "discard" && row.online) {
              const v = structuredClone(row.online);
              setVersion(v);
              setBase(v);
              revision(r.revision!);
              undoStack([]);
              redoStack([]);
              select([]);
              fail("");
            }
            show("");
          }}
        >
          <p>{t(modal + "Note")}</p>
        </Dialog>
      )}
    </section>
  );
}
