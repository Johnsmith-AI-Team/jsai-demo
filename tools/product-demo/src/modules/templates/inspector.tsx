"use client";
import { useState } from "react";
import { layerTitle } from "./library";
import { keepOnStage } from "./geometry";
import {
  bindings,
  fontId,
  fonts,
  type VisualLayer,
  type TextStyle,
} from "./types";
import { Field, FilePicker, Select, type UI } from "./ui";
function NumberField({
  label,
  value,
  set,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  set: (v: number) => void;
  min?: number;
  max?: number;
  step: number;
}) {
  const [typing, setTyping] = useState<string | null>(null);
  return (
    <Field label={label}>
      <input
        type="number"
        value={typing ?? Number(value.toFixed(2))}
        min={min}
        max={max}
        step={step}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const input = e.currentTarget;
          setTyping(input.value);
          if (
            Number.isFinite(input.valueAsNumber) &&
            input.validity.valid &&
            input.valueAsNumber !== value
          )
            set(input.valueAsNumber);
        }}
        onBlur={(e) => {
          const n = e.currentTarget.valueAsNumber;
          if (typing !== null && Number.isFinite(n)) {
            const bounded = Math.min(
              max ?? Infinity,
              Math.max(min ?? -Infinity, n),
            );
            const rounded = Number(
              (
                (min ?? 0) +
                Math.round((bounded - (min ?? 0)) / step) * step
              ).toFixed(4),
            );
            if (rounded !== value) set(rounded);
          }
          setTyping(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </Field>
  );
}
export function LayerInspector({
  ui,
  l,
  change,
  replace,
  sample,
  previewText,
  anchorHint,
}: {
  ui: UI;
  l: VisualLayer;
  change: (l: VisualLayer) => void;
  replace: (file: File) => void;
  sample: string | null;
  previewText: () => void;
  anchorHint?: string;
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
    <NumberField
      key={k}
      label={ui.label(k)}
      value={value}
      set={set}
      min={min}
      max={max}
      step={step}
    />
  );
  return (
    <div className="tpl-stack">
      <Field label={t("layerName")}>
        <input
          maxLength={40}
          value={layerTitle(l, ui.label)}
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
      {(l.type === "image" || l.type === "video") && (
        <>
          <Select
            label={t("fit")}
            value={l.objectFit ?? "cover"}
            items={["cover", "contain"]}
            display={(v) => t(v === "cover" ? "fitCover" : "contain")}
            set={(v) => change({ ...l, objectFit: v as "cover" | "contain" })}
          />
          <FilePicker
            label={t("replaceAsset")}
            accept="image/png,image/jpeg,image/webp,video/mp4"
            hint={t("layerFileHint")}
            onFile={replace}
          />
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
      {l.type === "text" && s && (
        <>
          {l.binding ? (
            <>
              <div className="tpl-field-sample">
                <small>
                  {t("currentSample")} · {ui.label(l.binding.kind)}
                </small>
                <strong>{sample ?? t("hiddenSample")}</strong>
              </div>
              <div className="tpl-binding-text">
                {(["prefix", "suffix", "fallbackText"] as const).map((k) => (
                  <Field key={k} label={t(k)}>
                    <input
                      data-content-edit={k === "prefix" || undefined}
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
              </div>
              {l.binding.fallbackText && (
                <button type="button" onClick={previewText}>
                  {t("placeholderPreview")}
                </button>
              )}
            </>
          ) : (
            <Field label={t("text")}>
              <textarea
                data-content-edit
                maxLength={300}
                value={l.text}
                onChange={(e) => change({ ...l, text: e.target.value })}
              />
            </Field>
          )}
          <h3 className="tpl-subhead">{t("textAppearance")}</h3>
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
          <details className="tpl-fold">
            <summary>{t("fineType")}</summary>
            <div className="tpl-grid2">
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
              {num(
                "paddingX",
                s.paddingX,
                (v) => style({ paddingX: v }),
                0,
                200,
              )}
              {num(
                "paddingY",
                s.paddingY,
                (v) => style({ paddingY: v }),
                0,
                200,
              )}
            </div>
          </details>
        </>
      )}
      <details className="tpl-fold" open={l.type !== "text"}>
        <summary>{t("layoutGeometry")}</summary>
        <div>
          <fieldset disabled={l.locked || l.isBackground} className="tpl-grid2">
            {(["left", "top", "width", "height"] as const).map((k) =>
              num(
                k,
                l[k],
                (v) => {
                  const next = { ...l, [k]: v };
                  if (l.isAnchorSlot && k === "width")
                    next.height = (v * 16) / 9;
                  if (l.isAnchorSlot && k === "height")
                    next.width = (v * 9) / 16;
                  change(keepOnStage(next));
                },
                k === "width" || k === "height" ? 1 : undefined,
              ),
            )}
          </fieldset>
          {l.isAnchorSlot && <p className="tpl-note">{t("ratioLock")}</p>}
          {l.isAnchorSlot && anchorHint && (
            <p className="tpl-info-tip">{anchorHint}</p>
          )}
          {num(
            "opacity",
            l.opacity,
            (v) => change({ ...l, opacity: v }),
            0,
            1,
            0.05,
          )}
        </div>
      </details>
      {l.scope === "product" && (
        <details className="tpl-fold">
          <summary>{t("binding")}</summary>
          <div>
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
                  hideWhenEmptyBinding:
                    (v as (typeof bindings)[number]) || null,
                })
              }
            />
            {(l.binding?.kind === "product_price" ||
              l.binding?.kind === "promotion_text" ||
              l.hideWhenEmptyBinding === "product_price" ||
              l.hideWhenEmptyBinding === "promotion_text") && (
              <p className="tpl-info-tip">{t("priceEmptyTip")}</p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
