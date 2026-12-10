"use client";
import { writeAssetTransaction } from "../../shared/scenario/admin-access-store";
import { applySafety, type Command, type Outcome } from "./actions";
export async function commitSafety(
  id: string,
  command: Command,
): Promise<Outcome> {
  let outcome: Outcome = {};
  const result = await writeAssetTransaction((s) => {
    outcome = applySafety(s, id, command, Date.now(), () =>
      crypto.randomUUID(),
    );
    // A refused operation only commits its audit entry; invalid edits commit nothing.
    return outcome.error === "denied" ? null : (outcome.error ?? null);
  });
  return result.ok ? outcome : { error: result.error };
}
