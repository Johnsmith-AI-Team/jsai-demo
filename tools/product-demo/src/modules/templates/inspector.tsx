"use client";
import { keepOnStage } from "./geometry";
import {
  bindings,
  fontId,
  fonts,
  type VisualLayer,
  type TextStyle,
} from "./types";
import { Field, Select, type UI } from "./ui";
export function LayerInspector({
  ui,
  l,
  change,
  replace,
}: {
  ui: UI;
  l: VisualLayer;
  change: (l: VisualLayer) => void;
  replace: (file: File) => void;
}) {
  const { t } = ui,
    s = l.textStyle;
  const style = (patch: Partial<TextStyle>) =>
    change({ ...l, textStyle: { ...s!, ...patch } });
  const num = (
    k: string,
    value: number,
    set: (v: number) => void,
    min?: number,
    max?: number,
    step = 1,
  ) => (
    <Field key={k} label={ui.label(k)}>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={Number(value.toFixed(2))}
        onChange={(e) => {
          if (Number.isFinite(e.target.valueAsNumber))
            set(
              Math.max(
                min ?? -Infinity,
                Math.min(max ?? Infinity, e.target.valueAsNumber),
              ),
            );
        }}
      />
    </Field>
  );
  return (
    <div className="tpl-stack">
      <h3>{t("properties")}</h3>
      <Field label={t("layerName")}>
        <input
          maxLength={40}
          value={l.name}
          onChange={(e) => change({ ...l, name: e.target.value })}
        />
      </Field>
      {l.needsCustomerAssetReview && (
        <div className="tpl-warn">
          {t("reviewNote")}{" "}
          <button
            type="button"
            onClick={() => change({ ...l, needsCustomerAssetReview: false })}
          >
            {t("reviewed")}
          </button>
        </div>
      )}
      <fieldset disabled={l.locked || l.isBackground} className="tpl-grid2">
        {(["left", "top", "width", "height"] as const).map((k) =>
          num(
            k,
            l[k],
            (v) => {
              const next = { ...l, [k]: v };
              if (l.isAnchorSlot && k === "width") next.height = (v * 16) / 9;
              if (l.isAnchorSlot && k === "height") next.width = (v * 9) / 16;
              change(keepOnStage(next));
            },
            k === "width" || k === "height" ? 1 : undefined,
          ),
        )}
      </fieldset>
      {l.isAnchorSlot && <p className="tpl-note">{t("ratioLock")}</p>}
      {num(
        "opacity",
        l.opacity,
        (v) => change({ ...l, opacity: v }),
        0,
        1,
        0.05,
      )}
      {(l.type === "image" || l.type === "video") && (
        <>
          <Select
            label={t("fit")}
            value={l.objectFit ?? "cover"}
            items={["cover", "contain"]}
            display={(v) => t(v === "cover" ? "fitCover" : "contain")}
            set={(v) => change({ ...l, objectFit: v as "cover" | "contain" })}
          />
          <Field label={t("replaceAsset")}>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,video/mp4"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) replace(f);
                e.target.value = "";
              }}
            />
          </Field>
        </>
      )}
      {l.type === "video" && (
        <label>
          <input
            type="checkbox"
            checked={l.isLoop !== false}
            onChange={(e) => change({ ...l, isLoop: e.target.checked })}
          />{" "}
          {t("loop")}
        </label>
      )}
      {l.scope === "product" && (
        <>
          <Select
            label={t("binding")}
            empty={t("unset")}
            items={bindings.filter((k) =>
              l.type === "image"
                ? ["product_image", "brand_logo"].includes(k)
                : l.type === "text" &&
                  !["product_image", "brand_logo"].includes(k),
            )}
            value={l.binding?.kind ?? ""}
            display={ui.label}
            set={(kind) =>
              change({
                ...l,
                binding: kind
                  ? { kind: kind as (typeof bindings)[number] }
                  : null,
                ...(kind === "brand_logo" ? { objectFit: "contain" } : {}),
              })
            }
          />
          <Select
            label={t("hideWhenEmpty")}
            empty={t("unset")}
            items={bindings}
            value={l.hideWhenEmptyBinding ?? ""}
            display={ui.label}
            set={(v) =>
              change({
                ...l,
                hideWhenEmptyBinding: (v as (typeof bindings)[number]) || null,
              })
            }
          />
        </>
      )}
      {l.type === "text" && s && (
        <>
          {l.binding ? (
            <>
              {(["prefix", "suffix", "fallbackText"] as const).map((k) => (
                <Field key={k} label={t(k)}>
                  <input
                    value={l.binding?.[k] ?? ""}
                    onChange={(e) =>
                      change({
                        ...l,
                        binding: { ...l.binding!, [k]: e.target.value },
                      })
                    }
                  />
                </Field>
              ))}
            </>
          ) : (
            <Field label={t("text")}>
              <textarea
                maxLength={300}
                value={l.text}
                onChange={(e) => change({ ...l, text: e.target.value })}
              />
            </Field>
          )}
          <Select
            label={t("font")}
            value={s.fontFamily}
            items={fonts}
            set={(family) =>
              style({ fontFamily: family, fontMaterialId: fontId(family) })
            }
          />
          <div className="tpl-grid2">
            {num(
              "fontSize",
              s.fontSize,
              (v) => style({ fontSize: v }),
              12,
              160,
            )}
            {num(
              "fontWeight",
              s.fontWeight,
              (v) => style({ fontWeight: v }),
              100,
              900,
              100,
            )}
            {num("maxLines", s.maxLines, (v) => style({ maxLines: v }), 1, 6)}
            {num(
              "lineHeight",
              s.lineHeight,
              (v) => style({ lineHeight: v }),
              0.5,
              4,
              0.05,
            )}
            {num(
              "letterSpacing",
              s.letterSpacing,
              (v) => style({ letterSpacing: v }),
              -4,
              30,
              0.1,
            )}
            {num(
              "borderRadius",
              s.borderRadius,
              (v) => style({ borderRadius: v }),
              0,
              300,
            )}
            {num("paddingX", s.paddingX, (v) => style({ paddingX: v }), 0, 200)}
            {num("paddingY", s.paddingY, (v) => style({ paddingY: v }), 0, 200)}
          </div>
          <Select
            label={t("textAlign")}
            value={s.textAlign}
            items={["left", "center", "right"]}
            display={ui.label}
            set={(v) => style({ textAlign: v as TextStyle["textAlign"] })}
          />
          <div className="tpl-grid2">
            <Field label={t("color")}>
              <input
                type="color"
                value={s.color}
                onChange={(e) => style({ color: e.target.value })}
              />
            </Field>
            <Field label={t("backgroundColor")}>
              <input
                type="color"
                value={
                  s.backgroundColor === "transparent"
                    ? "#ffffff"
                    : s.backgroundColor
                }
                onChange={(e) => style({ backgroundColor: e.target.value })}
              />
            </Field>
          </div>
          <button
            type="button"
            onClick={() => style({ backgroundColor: "transparent" })}
          >
            {t("transparent")}
          </button>
        </>
      )}
    </div>
  );
}
