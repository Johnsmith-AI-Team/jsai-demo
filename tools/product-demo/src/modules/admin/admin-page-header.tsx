import type { ReactNode } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { ChevronRight } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";

export function AdminPageHeader({
  title,
  path,
  description,
  metadata,
  parentLink,
  icon,
  children,
}: {
  title: string;
  path: readonly string[];
  description?: string;
  metadata?: ReactNode;
  parentLink?: { label: string; open: () => void };
  icon?: ReactNode;
  children?: ReactNode;
}) {
  const t = useTranslations("design");
  const { go } = useFrame();
  return (
    <header className={"admin-page-head" + (metadata ? " mc-customer-heading" : "")}>
      <nav aria-label={t("breadcrumb")}>
        <button type="button" onClick={() => go("adminHome")}>
          {t("ops")}
        </button>
        {path.map((key, index) => (
          <span
            key={key}
            aria-current={!parentLink && index === path.length - 1 ? "page" : undefined}
          >
            <ChevronRight size={12} aria-hidden="true" />
            {parentLink && index === path.length - 1
              ? <button type="button" className="mc-parent-link" aria-label={parentLink.label} onClick={parentLink.open}>{t(key)}</button>
              : t(key)}
          </span>
        ))}
      </nav>
      <div className="admin-head-row">
        {metadata ? (
          <div className="mc-heading-identity">
            {icon}
            <div><h1>{title}</h1><div className="mc-heading-meta">{metadata}</div></div>
          </div>
        ) : description ? (
          <div className="sf-page-title">
            {icon}
            <div><h1>{title}</h1><p>{description}</p></div>
          </div>
        ) : <h1>{title}</h1>}
        {children}
      </div>
    </header>
  );
}
