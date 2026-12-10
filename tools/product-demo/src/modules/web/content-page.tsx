"use client";

import { useTranslations } from "@ai-live/i18n/react";
import { Button, PageHeader } from "@ai-live/ui";
import { FileText, Music2, Plus, Video } from "lucide-react";
import { useScenario } from "../../shared/scenario/scenario-context";
import { PageState, Panel } from "../../shared/components/ui";

export function ContentPage() {
  const t = useTranslations();
  const { viewState, notify } = useScenario();
  if (viewState !== "normal") return <PageState state={viewState} layout="cards" />;
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-start justify-between gap-4">
        <PageHeader
          title={t("web.contentLibrary")}
          description={t("web.pendingFeature")}
        />
        <Button onClick={() => notify(t("web.pendingFeature"))}>
          <Plus aria-hidden="true" className="size-4" />
          {t("actions.uploadContent")}
        </Button>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {[
          {
            icon: FileText,
            title: "新品讲解 · 直播脚本",
            meta: "1,284 字 · v3",
          },
          { icon: Music2, title: "中文女声 · 产品讲解", meta: "03:42 · WAV" },
          { icon: Video, title: "数字人出镜画面", meta: "1080P · 待确认" },
        ].map(({ icon: Icon, title, meta }) => (
          <Panel key={title} className="p-5">
            <span className="grid size-10 place-items-center rounded-lg bg-badge-primary-background text-badge-primary-foreground">
              <Icon aria-hidden="true" className="size-5" />
            </span>
            <h2 className="mt-5 text-sm font-semibold">{title}</h2>
            <p className="mt-2 text-xs text-muted-foreground">{meta}</p>
            <Button
              className="mt-5 w-full"
              variant="outline"
              size="sm"
              onClick={() => notify(t("web.pendingFeature"))}
            >
              {t("actions.details")}
            </Button>
          </Panel>
        ))}
      </div>
    </div>
  );
}
