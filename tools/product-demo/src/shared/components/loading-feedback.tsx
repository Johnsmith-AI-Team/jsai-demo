"use client";
import { Skeleton } from "@ai-live/ui/skeleton";
import { useTranslations } from "@ai-live/i18n/react";

export function BrandLoading() {
  const t = useTranslations("design");
  return (
    <div className="boot-screen" role="status">
      <div className="boot-signal" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <span>{t("preparing")}</span>
    </div>
  );
}

export type SkeletonLayout =
  | "overview"
  | "live"
  | "table"
  | "cards"
  | "directory";
const line = (size: "short" | "medium" | "long") => (
  <Skeleton className={`sk-line sk-${size}`} />
);
function Rows({ count = 4 }: { count?: number }) {
  return Array.from({ length: count }, (_, i) => (
    <div className="sk-row" key={i}>
      <Skeleton className="sk-avatar" />
      <div>
        {line("medium")}
        {line("short")}
      </div>
      {line("short")}
    </div>
  ));
}
export function ContentSkeleton({
  layout = "table",
}: {
  layout?: SkeletonLayout;
}) {
  const t = useTranslations();
  return (
    <div
      className={`content-skeleton sk-${layout}`}
      data-skeleton={layout}
      role="status"
      aria-label={t("states.loadingTitle")}
    >
      <div aria-hidden="true">
        {layout === "directory" ? (
          <Rows count={5} />
        ) : (
          <>
            <header>
              {line("short")}
              {line("medium")}
            </header>
            {(layout === "overview" || layout === "live") && (
              <div className="sk-metrics">
                {Array.from({ length: layout === "live" ? 4 : 3 }, (_, i) => (
                  <div key={i}>
                    {line("short")}
                    {line("medium")}
                  </div>
                ))}
              </div>
            )}
            {layout === "live" ? (
              <div className="sk-studio">
                <section>
                  {line("short")}
                  <div className="sk-video">
                    <Skeleton className="sk-play" />
                  </div>
                </section>
                <section>
                  {line("medium")}
                  <Rows count={3} />
                </section>
                <section>
                  {line("short")}
                  {line("long")}
                  {line("long")}
                  {line("medium")}
                </section>
              </div>
            ) : layout === "overview" ? (
              <div className="sk-overview-grid">
                <section>
                  {line("short")}
                  <Rows count={2} />
                </section>
                <section>
                  {line("short")}
                  <div className="sk-chart">
                    {[28, 42, 35, 54, 46, 60, 50, 68, 57, 80, 72, 88].map(
                      (h) => (
                        <Skeleton key={h} style={{ height: `${h}%` }} />
                      ),
                    )}
                  </div>
                </section>
              </div>
            ) : layout === "cards" ? (
              <div className="sk-card-grid">
                {[0, 1, 2].map((i) => (
                  <section key={i}>
                    <Skeleton className="sk-avatar" />
                    {line("medium")}
                    {line("short")}
                  </section>
                ))}
              </div>
            ) : (
              <section className="sk-table">
                <div className="sk-table-head">
                  {line("short")}
                  {line("short")}
                </div>
                <Rows count={6} />
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
