"use client";
import { DemoSelect } from "../../shared/components/demo-select";
import { useState, type ReactNode } from "react";
import { Button } from "@ai-live/ui";
import { useTranslations } from "@ai-live/i18n/react";
import { Play } from "lucide-react";
import { useScenario } from "../../shared/scenario/scenario-context";
import { writeAssetTransaction } from "../../shared/scenario/admin-access-store";
import { Dialog } from "../admin/management-ui";
import { Badge } from "../../shared/components/ui";
import type { AccessData } from "../../shared/scenario/admin-access-model";
export const useText = () => useTranslations("anchor");
export function useWrite() {
  const t = useText(),
    { notify } = useScenario();
  return async (
    reduce: (s: AccessData) => string | null,
    success = "saved",
  ) => {
    const result = await writeAssetTransaction(reduce);
    if (!result.ok) {
      notify(t(result.error));
      return false;
    }
    if (success) notify(t(success));
    return true;
  };
}
export function Action({
  label,
  onClick,
  disabled,
  title,
  primary = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  primary?: boolean;
}) {
  const t = useText();
  return (
    <Button
      type="button"
      variant={primary ? "default" : "outline"}
      onClick={onClick}
      disabled={disabled}
      title={title && t(title)}
    >
      {t(label)}
    </Button>
  );
}
export function State({ value }: { value: string }) {
  const t = useText();
  return (
    <Badge
      tone={
        ["ready", "approved", "succeeded", "published", "done"].includes(value)
          ? "success"
          : ["rejected", "blocked", "failed", "error"].includes(value)
            ? "danger"
            : value === "needs_ops_attention" || value === "pending_review"
              ? "warning"
              : ["training", "queued", "ready_to_train", "extracting"].includes(
                    value,
                  )
                ? "primary"
                : "muted"
      }
    >
      {t(value)}
    </Badge>
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const t = useText();
  return (
    <label className="an-field">
      <span>{t(label)}</span>
      {children}
    </label>
  );
}
export function Select({
  label,
  value,
  change,
  values,
  allowEmpty = false,
  display,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  values: readonly string[];
  allowEmpty?: boolean;
  display?: (v: string) => string;
}) {
  const t = useText();
  return (
    <Field label={label}>
      <DemoSelect
        searchable={["selectHost", "voice", "clips", "language"].includes(label) || undefined}
        aria-label={t(label)}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {allowEmpty && <option value="">—</option>}
        {values.map((v) => (
          <option key={v} value={v}>
            {display ? display(v) : t(v)}
          </option>
        ))}
      </DemoSelect>
    </Field>
  );
}
export function Tick({
  value,
  change,
  label,
}: {
  label: string;
  value: boolean;
  change: (v: boolean) => void;
}) {
  const t = useText();
  return (
    <label className="an-check">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => change(e.target.checked)}
      />
      {t(label)}
    </label>
  );
}
export function Confirm({
  label,
  close,
  run,
  children,
  needReason = false,
  max = 500,
}: {
  label: string;
  close: () => void;
  run: (reason: string) => Promise<boolean>;
  children?: ReactNode;
  needReason?: boolean;
  max?: number;
}) {
  const [reason, set] = useState(""),
    t = useText();
  return (
    <Dialog
      title={t(label)}
      close={close}
      submit={t("confirm")}
      disabled={needReason && !reason.trim()}
      save={async () => {
        if (await run(reason)) close();
      }}
    >
      <div className="an-stack">
        {children}
        {needReason && (
          <Field label="reason">
            <textarea
              required
              maxLength={max}
              value={reason}
              onChange={(e) => set(e.target.value)}
            />
          </Field>
        )}
        {label === "reject" && (
          <button
            type="button"
            className="mg-link"
            onClick={() => set(t("blurReason"))}
          >
            {t("blurReason")}
          </button>
        )}
      </div>
    </Dialog>
  );
}
export function Thumbnail({
  name,
  id,
  poster,
  open,
}: {
  name: string;
  id: string;
  poster?: string;
  open: () => void;
}) {
  const t = useText();
  return (
    <button
      type="button"
      className="an-thumb"
      style={poster ? { backgroundImage: "url(" + poster + ")" } : undefined}
      data-tone={id.charCodeAt(id.length - 1) % 4}
      aria-label={t("preview") + " " + name}
      onClick={open}
    >
      <Play size={16} />
    </button>
  );
}
