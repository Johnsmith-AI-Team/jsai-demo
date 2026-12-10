import type { ReactNode } from "react";
import { useTranslations } from "@ai-live/i18n/react";
import { ChevronRight } from "lucide-react";
import { useFrame } from "../../shared/components/frame-context";

export function AdminPageHeader({
  title,
  path,
  children,
}: {
  title: string;
  path: readonly string[];
  children?: ReactNode;
}) {
  const t = useTranslations("design");
  const { go } = useFrame();
  return (
    <header className="admin-page-head">
      <nav aria-label={t("breadcrumb")}>
        <button type="button" onClick={() => go("adminHome")}>
          {t("ops")}
        </button>
        {path.map((key, index) => (
          <span
            key={key}
            aria-current={index === path.length - 1 ? "page" : undefined}
          >
            <ChevronRight size={12} aria-hidden="true" />
            {t(key)}
          </span>
        ))}
      </nav>
      <div className="admin-head-row">
        <h1>{title}</h1>
        {children}
      </div>
    </header>
  );
}
