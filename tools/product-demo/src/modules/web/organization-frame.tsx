"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "@ai-live/i18n/react";
import { ChevronRight } from "lucide-react";

export function OrganizationTrail() {
  const t = useTranslations(),
    locale = useLocale();
  return (
    <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
      <Link href={`/${locale}/web/`}>{t("organization.workspace")}</Link>
      <ChevronRight size={13} />
      <span className="text-foreground">{t("nav.organization")}</span>
    </div>
  );
}
