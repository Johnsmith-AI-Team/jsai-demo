"use client";
import { useState } from "react";
import { useManagement } from "../admin/management-ui";
import { staff } from "../voices/access";
import { scopeIds } from "../../shared/scenario/admin-access-model";
import { administrator } from "./access";
import { audit } from "./events";
import { effective, validLimits } from "./rules";
import type { Limits } from "./types";
import { Action, Field, Select, useText, useWrite } from "./common";
export function LimitPanel({ org = "" }: { org?: string }) {
  const { data } = useManagement(),
    current = effective(data.anchors, org),
    custom = !!data.anchors.overrides[org];
  return <LimitForm key={org} {...{ org, current, custom }} />;
}
function LimitForm({
  org,
  current,
  custom,
}: {
  org: string;
  current: Limits;
  custom: boolean;
}) {
  const { data, id, m } = useManagement(),
    write = useWrite(),
    t = useText();
  const version = JSON.stringify([custom, current]);
  const [draft, setDraft] = useState<{
    base: string;
    inherit: boolean;
    value: Limits;
    reason: string;
  }>();
  const form = draft ?? {
    base: version,
    inherit: !custom,
    value: current,
    reason: "",
  };
  const { inherit, value, reason } = form;
  const edit = (p: Partial<typeof form>) => setDraft({ ...form, ...p });
  const stale = form.base !== version;
  const values = org && inherit ? data.anchors.limits : value,
    allowed =
      administrator(data, id) && (!org || scopeIds(data, id).includes(org));
  return (
    <section className="an-section an-stack">
      <h3>{t(org ? "override" : "limits")}</h3>
      {!org && <p className="mg-muted">{m("techGuardrailsHint")}</p>}
      {org && (
        <Select
          label="override"
          value={inherit ? "inherit" : "custom"}
          values={
            allowed ? ["inherit", "custom"] : [inherit ? "inherit" : "custom"]
          }
          change={(v) => edit({ inherit: v === "inherit" })}
        />
      )}
      <div className="an-fields">
        {(Object.keys(values) as (keyof Limits)[]).map((k) => (
          <Field key={k} label={k}>
            <input
              type="number"
              step={k === "fileGB" ? "0.1" : "1"}
              disabled={!allowed || (!!org && inherit)}
              value={Number.isNaN(values[k]) ? "" : values[k]}
              onChange={(e) =>
                edit({
                  value: { ...value, [k]: e.currentTarget.valueAsNumber },
                })
              }
            />
          </Field>
        ))}
      </div>
      {allowed && (
        <>
          <Field label="limitReason">
            <input
              value={reason}
              maxLength={200}
              onChange={(e) => edit({ reason: e.target.value })}
            />
          </Field>
          {stale && (
            <div role="alert" className="an-alert">
              {t("draftChanged")}{" "}
              <Action label="loadLatest" onClick={() => setDraft(undefined)} />
            </div>
          )}
          {!validLimits(values) && (
            <p role="alert" className="mc-danger">
              {t("limitRange")}
            </p>
          )}
          <Action
            label="saveLimits"
            disabled={
              stale ||
              !reason.trim() ||
              !validLimits(values) ||
              (inherit === !custom &&
                JSON.stringify(values) === JSON.stringify(current))
            }
            onClick={async () => {
              if (
                await write((s) => {
                  if (
                    !administrator(s, id) ||
                    (org && !scopeIds(s, id).includes(org))
                  )
                    return "denied";
                  if (!validLimits(values) || !reason.trim()) return "invalid";
                  if (
                    JSON.stringify([
                      !!s.anchors.overrides[org],
                      effective(s.anchors, org),
                    ]) !== form.base
                  )
                    return "stale";
                  if (!org) s.anchors.limits = { ...value };
                  else if (inherit) delete s.anchors.overrides[org];
                  else s.anchors.overrides[org] = { ...value };
                  audit(
                    s,
                    staff(s, id)!,
                    org ? "override" : "limits",
                    org || "platform",
                    [JSON.stringify(current)],
                    [JSON.stringify(effective(s.anchors, org))],
                    reason,
                  );
                  return null;
                })
              )
                setDraft(undefined);
            }}
          />
        </>
      )}
    </section>
  );
}
