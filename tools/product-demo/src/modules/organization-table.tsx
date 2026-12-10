import type { ReactNode } from "react";
import styles from "./organization-layout.module.css";

type Column = { key: string; label: string; compactLabel?: boolean };

export function OrganizationTable({
  kind,
  label,
  columns,
  rows,
}: {
  kind: "members" | "mine" | "invitations" | "records" | "customers";
  label: string;
  columns: Column[];
  rows: { id: string; values: Record<string, ReactNode>;open?:()=>void }[];
}) {
  return (
    <table
      className={styles.table}
      data-layout={kind}
      aria-label={label}
      role="table"
    >
      <thead role="rowgroup">
        <tr role="row">
          {columns.map((c) => (
            <th key={c.key} scope="col" role="columnheader" data-field={c.key}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((r) => (
          <tr key={r.id} role="row" data-openable={r.open?true:undefined} onClick={r.open?e=>{if(!(e.target as HTMLElement).closest("button,a,input")){e.currentTarget.querySelector<HTMLButtonElement>("[data-profile]")?.focus({preventScroll:true});r.open?.();}}:undefined}>
            {columns.map((c) => (
              <td
                key={c.key}
                role="cell"
                data-field={c.key}
                style={{ gridArea: c.key }}
              >
                {c.compactLabel && (
                  <span className={styles["compact-label"]} aria-hidden="true">
                    {c.label}
                  </span>
                )}
                {r.values[c.key]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
