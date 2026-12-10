import type { AccessData } from "../../shared/scenario/admin-access-model";
import type { Workspace } from "../voices/types";
import { library, recommended, userScope } from "./access";
import { active, available, sku } from "./rules";
import type { Studio } from "./types";
export const emptyStudio = (): Studio => ({
  anchor: "",
  voice: "",
  map: {},
  script: "",
  background: false,
});
export function studioHosts(s: AccessData, w: Workspace) {
  if (!userScope(s, w)) return [];
  return [
    ...s.anchors.clones.filter(
      (a) =>
        a.org === w.org &&
        !a.disabled &&
        !a.blocked &&
        (a.clips.some(available) || a.batches.some(active)),
    ),
    ...library(s, w),
  ];
}
export type StudioEdit =
  | { op: "host" | "voice"; id: string }
  | { op: "script"; value: string; previous: string }
  | { op: "background"; value: boolean }
  | { op: "include"; product: string; value: boolean }
  | { op: "clip"; product: string; clip?: string; previous?: string };
export function editStudio(
  s: AccessData,
  w: Workspace,
  expectedHost: string,
  edit: StudioEdit,
) {
  const u = userScope(s, w);
  if (!u) return "denied";
  const current = s.anchors.studios[w.org] ?? emptyStudio();
  if (current.anchor !== expectedHost) return "stale";
  const host = studioHosts(s, w).find(
    (a) => a.id === (edit.op === "host" ? edit.id : current.anchor),
  );
  if (!host) return "unavailable";
  if (edit.op === "host") {
    const rec = "voice" in host && recommended(s, w.org, host.voice);
    s.anchors.studios[w.org] = {
      ...emptyStudio(),
      anchor: host.id,
      voice: rec ? rec.id : "",
      script: current.script,
      excludedProducts: current.excludedProducts,
    };
    return null;
  }
  switch (edit.op) {
    case "voice":
      if (edit.id && !recommended(s, w.org, edit.id)) return "unavailable";
      current.voice = edit.id;
      break;
    case "background":
      if (edit.value && host.config.mode === "scene") return "unavailable";
      current.background = edit.value;
      break;
    case "script":
      if (current.script !== edit.previous && current.script !== edit.value)
        return "stale";
      current.script = edit.value;
      break;
    case "include":
    case "clip": {
      if (!u.customer.products.some((p) => sku(p) === edit.product))
        return "unavailable";
      if (edit.op === "include") {
        const excluded = new Set(current.excludedProducts);
        if (edit.value) excluded.delete(edit.product);
        else excluded.add(edit.product);
        current.excludedProducts = [...excluded];
        break;
      }
      if (current.map[edit.product] !== edit.previous) return "stale";
      if (
        !host.clips.some(available) ||
        (edit.clip &&
          !host.clips.some((c) => c.id === edit.clip && available(c)))
      )
        return "unavailable";
      if (edit.clip === undefined) delete current.map[edit.product];
      else current.map[edit.product] = edit.clip;
      break;
    }
  }
  return null;
}
