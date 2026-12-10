import type { ComponentProps, ReactNode } from "react";
import { AlertCircle, Inbox, Info, LockKeyhole, X } from "lucide-react";
import { Button, cn } from "@ai-live/ui";
import { ContentSkeleton, type SkeletonLayout } from "./loading-feedback";
import { useTranslations } from "@ai-live/i18n/react";
import { useScenario } from "../scenario/scenario-context";

export function Panel({
  children,
  className,
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "rounded-xl border border-border bg-card text-card-foreground shadow-xs",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-base font-semibold tracking-tight">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  children,
  tone = "primary",
  className,
}: {
  children: ReactNode;
  tone?: "primary" | "success" | "warning" | "muted" | "danger";
  className?: string;
}) {
  const tones = {
    primary: "bg-badge-primary-background text-badge-primary-foreground",
    success: "bg-badge-success-background text-badge-success-foreground",
    warning: "bg-warning/10 text-warning",
    muted: "bg-muted text-muted-foreground",
    danger: "bg-destructive/10 text-destructive",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PageState({
  state,
  layout,
}: {
  state: "loading" | "empty" | "error" | "forbidden";
  layout?: SkeletonLayout;
}) {
  const t = useTranslations();
  const { setViewState } = useScenario();
  if (state === "loading") return <ContentSkeleton layout={layout} />;
  const content = {
    empty: {
      icon: Inbox,
      title: t("states.emptyTitle"),
      description: t("states.emptyDescription"),
    },
    error: {
      icon: AlertCircle,
      title: t("states.errorTitle"),
      description: t("states.errorDescription"),
    },
    forbidden: {
      icon: LockKeyhole,
      title: t("states.forbiddenTitle"),
      description: t("states.forbiddenDescription"),
    },
  }[state];
  const Icon = content.icon;
  return (
    <div className="flex min-h-80 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-6 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <h2 className="text-lg font-semibold">{content.title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
        {content.description}
      </p>
      {state !== "empty" ? (
        <Button
          className="mt-5"
          variant="outline"
          onClick={() => setViewState("normal")}
        >
          {t("actions.retry")}
        </Button>
      ) : null}
    </div>
  );
}

export function Modal({
  title,
  description,
  children,
  onClose,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const t = useTranslations();
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-secondary/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-xl border border-border bg-popover p-6 text-popover-foreground shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            {description ? (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("actions.closePanel")}
            onClick={onClose}
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function Toast() {
  const { toast } = useScenario();
  if (!toast) return null;
  return (
    <div
      role="status"
      key={toast}
      className="mc-toast fixed right-5 bottom-5 z-[70] flex max-w-sm items-center gap-2 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground shadow-xl"
    >
      <Info aria-hidden="true" className="size-4" />
      {toast}
    </div>
  );
}
