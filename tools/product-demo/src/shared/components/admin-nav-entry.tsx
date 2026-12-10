"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { Info } from "lucide-react";
import { DesignLayer, dismissLayer } from "./design-layer";

type EntryProps = Pick<ComponentProps<"button">, "onClick" | "aria-current" | "aria-expanded" | "disabled" | "title"> & {
  label: string;
  detail?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  className?: string;
  collapsed?: boolean;
  heading?: boolean;
};

export function AdminNavEntry({
  label, detail, leading, trailing, className, collapsed, heading, ...action
}: EntryProps) {
  const t = useTranslations("design");
  const row = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  const [reading, setReading] = useState(false);

  useEffect(() => {
    const el = row.current;
    if (!el || collapsed) return;
    const labels = [...el.querySelectorAll<HTMLElement>(".nav-name")];
    const measure = () => {
      // 按没有提示按钮时的宽度判断，否则窗口变宽后，按钮本身可能让文字一直放不下。
      el.setAttribute("data-measuring", "");
      const overflows = labels.some(node => node.clientHeight > 0 && node.scrollHeight > node.clientHeight + 1);
      el.removeAttribute("data-measuring");
      setClipped(overflows);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    labels.forEach(node => resize.observe(node));
    document.fonts.addEventListener("loadingdone", measure);
    return () => {
      resize.disconnect();
      document.fonts.removeEventListener("loadingdone", measure);
    };
  }, [label, detail, collapsed]);

  const closeName = () => dismissLayer(() => {
    setReading(false);
    // 查看全文时窗口可能被拉宽，原按钮消失后，把焦点还给同一项菜单。
    if (row.current && !row.current.querySelector(".nav-name-more")) {
      requestAnimationFrame(() => row.current?.querySelector<HTMLElement>("button, h3")?.focus({ preventScroll: true }));
    }
  });

  const name = !collapsed && (detail ? (
    <span className="nav-name-pair">
      <b className="nav-name">{label}</b>
      <small className="nav-name">{detail}</small>
    </span>
  ) : <span className="nav-name">{label}</span>);

  return (
    <>
      <div className="nav-entry" ref={row}>
        {heading ? <h3 tabIndex={-1}>{name}</h3> : (
          <button type="button" className={className} title={action.title ?? (collapsed ? label : undefined)} {...action}>
            {leading}{name}{trailing}
          </button>
        )}
        {!collapsed && clipped && (
          <button type="button" className="nav-name-more" aria-haspopup="dialog"
            aria-label={t("viewFullNavName", { name: label })} title={t("fullNavName")}
            onClick={event => {
              event.currentTarget.focus({ preventScroll: true });
              setReading(true);
            }}>
            <Info size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {reading && (
        <DesignLayer name="nav-full-name" title={t("fullNavName")} close={closeName}>
          <p>{label}</p>
          {detail && <p>{detail}</p>}
        </DesignLayer>
      )}
    </>
  );
}
