import { writeAssetTransaction } from "../../shared/scenario/admin-access-store";
import { storeFiles } from "./blob-store";
import { activePerson } from "../../shared/scenario/admin-access-model";
import {
  applyTemplate,
  permitted,
  type Command,
  type Outcome,
} from "./actions";
export async function commitTemplate(
  who: string,
  command: Command,
  files?: Map<string, Blob>,
): Promise<Outcome> {
  let result: Outcome = {};
  const tx = await writeAssetTransaction(
    (draft) => {
      result = applyTemplate(draft, who, command);
      if (result.error) {
        const actor = activePerson(draft, who);
        if (!actor) return result.error;
        const row =
          "id" in command && permitted(draft, who)
            ? draft.templates.items.find((r) => r.id === command.id)
            : undefined;
        draft.log.unshift({
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          actor: who,
          actorName: actor.name,
          org: actor.org,
          action: "tpl_" + command.op,
          target: row?.code ?? "templates",
          before: [],
          after: [],
          reason: "",
          failureCode: "tpl_error_" + result.error,
          result:
            result.error === "denied" || result.error === "scopeDenied"
              ? "refused"
              : "failure",
        });
      }
      return null;
    },
    files?.size
      ? async () => {
          if (!result.error) return storeFiles(files);
        }
      : undefined,
  );
  return tx.ok ? result : { error: tx.error };
}
