"use client";
import { useEffect, useRef, type ReactNode, type CSSProperties } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { X } from "lucide-react";

export function dismissLayer(done: () => void) {
  const dialog = document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ?? Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(-1);
  if (!dialog || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    return done();
  if (dialog.dataset.closing) return;
  dialog.dataset.closing = "true";
  const motion = dialog.animate(
    [
      { opacity: 1 },
      {
        opacity: 0,
        transform: dialog.classList.contains("drawer")
          ? "translateX(12px)"
          : dialog.classList.contains("nav")
            ? "translateX(-12px)"
            : "translateY(4px)",
      },
    ],
    { duration: 150, easing: "ease-out", fill: "forwards" },
  );
  motion.onfinish = () => {
    if (dialog.isConnected) done();
  };
}

export function DesignLayer({
  title,
  kind = "modal",
  anchor,
  name,
  close,
  children,
  eyebrow,
  icon,
  customHeading = false,
  hideClose = false,
  variant,
}: {
  title: string;
  kind?: "modal" | "menu" | "drawer" | "nav" | "search";
  anchor?: DOMRect | null;
  name?: string;
  close: () => void;
  children: ReactNode;
  eyebrow?: string;
  icon?: ReactNode;
  customHeading?: boolean;
  hideClose?: boolean;
  variant?: "record" | "switch-status";
}) {
  const t = useTranslations("design");
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    const el = document.activeElement;
    d.showModal();
    const field = d.querySelector<HTMLElement>("[data-initial-focus]");
    field?.focus();
    return () => {
      d.close();
      if (el instanceof HTMLElement && el.isConnected)
        el.focus({ preventScroll: true });
    };
  }, []);
  const style =
    kind === "menu" && anchor
      ? ({
          "--anchor-x": `${Math.max(8, Math.min(anchor.left, window.innerWidth - 332))}px`,
          "--anchor-y": `${Math.min(anchor.bottom + 8, window.innerHeight - 220)}px`,
          "--anchor-bottom": `${Math.max(8, window.innerHeight - anchor.top + 8)}px`,
          "--near-bottom": undefined,
        } as CSSProperties)
      : undefined;
  return (
    <dialog
      ref={ref}
      data-panel={name}
      data-variant={variant}
      className={`design-layer ${kind}${anchor && anchor.top > window.innerHeight * 0.65 ? " rises" : ""}`}
      style={style}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target !== ref.current) return;
        const r = ref.current!.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          close();
      }}
    >
      <div className="layer-inner">
        {!customHeading && (
          <div className="layer-heading">
            {icon && (
              <span className="layer-symbol" aria-hidden="true">
                {icon}
              </span>
            )}
            {eyebrow ? (
              <div className="layer-titles">
                <small>{eyebrow}</small>
                <h2>{title}</h2>
              </div>
            ) : (
              <h2>{title}</h2>
            )}
            {!hideClose && (
              <button
                type="button"
                aria-label={t("close")}
                title={t("close")}
                onClick={close}
              >
                <X size={17} />
              </button>
            )}
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
