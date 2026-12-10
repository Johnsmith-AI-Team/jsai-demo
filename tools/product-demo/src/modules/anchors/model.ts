import type { AccessData } from "../../shared/scenario/admin-access-model";
import { advanceClones } from "./training";
import { advancePublic } from "./public-model";
export { customerAction } from "./customer-model";
export { adminAction, trainingChecks } from "./training";
export function advanceAnchors(s: AccessData, now: number) {
  advanceClones(s, now);
  advancePublic(s, now);
  return null;
}
export function anchorDeadline(s: AccessData) {
  const times = s.anchors.clones
    .flatMap((a) => [
      ...a.batches.map((b) => b.due),
      ...a.clips.map((c) => c.asrDue),
    ])
    .concat(s.anchors.public.map((a) => a.due));
  return times.reduce<number>((n, t) => Math.min(n, t ?? Infinity), Infinity);
}
