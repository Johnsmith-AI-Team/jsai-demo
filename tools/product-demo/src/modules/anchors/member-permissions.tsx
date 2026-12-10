"use client";
import { useAccess } from "../../shared/scenario/admin-access-store";
import type { Workspace } from "../voices/types";
import { userScope } from "./access";
import { audit } from "./events";
import { useText, useWrite } from "./common";
export function AnchorMemberPermissions({ w }: { w: Workspace }) {
  const data = useAccess(),
    write = useWrite(),
    t = useText(),
    user = userScope(data, w);
  if (
    w.source !== "member" ||
    !user?.customer.members.some(
      (m) => m.owner && m.email === w.email && !m.disabled,
    )
  )
    return null;
  return (
    <fieldset className="an-section an-stack">
      <legend>{t("memberPermissions")}</legend>
      {user.customer.members
        .filter((m) => !m.owner && !m.disabled)
        .map((member) => (
          <label className="an-check" key={member.email}>
            <input
              type="checkbox"
              checked={!!member.manageAnchors}
              onChange={(e) => {
                const grant = e.target.checked;
                void write((s) => {
                  const u = userScope(s, w),
                    target = u?.customer.members.find(
                      (m) =>
                        m.email === member.email && !m.disabled && !m.owner,
                    );
                  if (
                    !u?.manage ||
                    !target ||
                    !u.customer.members.some(
                      (m) => m.owner && m.email === w.email && !m.disabled,
                    )
                  )
                    return "denied";
                  const previous = !!target.manageAnchors;
                  target.manageAnchors = grant;
                  audit(
                    s,
                    u.actor,
                    "memberPermissions",
                    w.org,
                    [member.name, String(previous)],
                    [member.name, String(grant)],
                    "",
                    Date.now(),
                    true,
                  );
                  return null;
                });
              }}
            />
            {member.name}
          </label>
        ))}
    </fieldset>
  );
}
