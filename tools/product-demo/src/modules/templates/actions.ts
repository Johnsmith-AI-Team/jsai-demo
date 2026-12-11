import {
  activePerson,
  can,
  enabledChannelIds,
  platform,
  visibleCustomers,
  type AccessData,
} from "../../shared/scenario/admin-access-model";
import {
  blankDocument,
  currentVersion,
  layers,
  metadata,
  normalizeFraming,
  normalizePlatformCode,
  type Material,
  type Metadata,
  type Origin,
  type Template,
  type Version,
} from "./types";
import { sessions, sessionSnapshot } from "./library";
import {
  available,
  gates,
  partners,
  prohibited,
  structure,
} from "./validation";
export const permitted = (s: AccessData, who: string, manage = false) =>
  activePerson(s, who)?.org === platform &&
  can(s, who, manage ? "templates.manage" : "templates.view") &&
  can(s, who, "templates.view");
export const visibleSessions = (s: AccessData, who: string, org: string) =>
  permitted(s, who, true) && visibleCustomers(s, who).some((c) => c.id === org)
    ? sessions.filter((x) => x.org === org)
    : [];
export type Payload = {
  version: Version;
  materials: Material[];
  meta?: Metadata;
  origin?: Origin;
  file?: string;
  warnings?: string[];
};
type Target = { id: string; expected: number };
export type Command =
  | { op: "create"; name: string; chinese?: string; platforms?: string[] }
  | { op: "extract"; org: string; session: string }
  | { op: "import"; payload: Payload }
  | (Target &
      (
        | { op: "save" | "replace"; payload: Payload }
        | { op: "metadata"; meta: Metadata }
        | {
            op: "publish";
            consent: boolean;
            original?: boolean;
            payload?: Payload;
          }
        | {
            op: "discard" | "offline" | "delete" | "copy" | "conflict";
          }
        | {
            op: "export";
            track?: "online" | "draft" | "local";
            sourceRevision?: number;
          }
        | { op: "retry"; material: string }
      ));
export type Outcome = {
  id?: string;
  revision?: number;
  error?: string;
  detail?: string;
};
function register(s: AccessData, payload: Payload) {
  const v = structuredClone(payload.version),
    table = s.templates.materials;
  for (const m of payload.materials) {
    const existing = Object.values(table).find((a) => a.sha256 === m.sha256);
    const id = existing?.id ?? m.id;
    if (!existing) table[id] = structuredClone(m);
    for (const l of layers(v.document))
      if (l.materialRef?.materialId === m.id) l.materialRef.materialId = id;
    if (v.cover === m.id) v.cover = id;
    if (v.preview === m.id) v.preview = id;
  }
  return v;
}
function checkVersion(v: Version) {
  const issue = structure(v.document)[0];
  return issue
    ? { error: issue.key, detail: issue.at }
    : prohibited(v.document)
      ? { error: "unsafe" }
      : null;
}
export function applyTemplate(
  s: AccessData,
  who: string,
  cmd: Command,
  now = Date.now(),
  uid = () => crypto.randomUUID() as string,
): Outcome {
  if (!permitted(s, who, true)) return { error: "denied" };
  const db = s.templates;
  let row = "id" in cmd ? db.items.find((r) => r.id === cmd.id) : undefined;
  if ("id" in cmd && (!row || row.revision !== cmd.expected))
    return { error: row ? "conflictError" : "missing" };
  const before = row ? [row.status, "v" + row.revision] : [],
    details: string[] = [];
  function create(meta: Metadata, v: Version, origin: Origin) {
    const month = new Date(now).toISOString().slice(0, 7).replace("-", "");
    const id = uid(),
      stamp = now.toString(16).padStart(12, "0");
    const result: Template = {
      id:
        stamp.slice(0, 8) +
        "-" +
        stamp.slice(8) +
        "-7" +
        id.slice(15, 18) +
        id.slice(18),
      code: "TPL-" + month + "-" + String(++db.serial).padStart(4, "0"),
      meta: structuredClone(meta),
      revision: 0,
      status: "draft",
      ever_published: false,
      visibility_mode: "all_customers",
      online: null,
      draft: { ...structuredClone(v), revision: 1 },
      history: [],
      origin,
      total: 0,
      recent: 0,
    };
    db.items.unshift(result);
    return result;
  }
  switch (cmd.op) {
    case "create": {
      const channels = enabledChannelIds(s);
      const nextPlatforms = cmd.platforms
        ? [...new Set(cmd.platforms.map(normalizePlatformCode))]
        : [];
      if (
        !cmd.name.trim() ||
        cmd.name.length > 80 ||
        (cmd.chinese?.length ?? 0) > 80 ||
        nextPlatforms.some((p) => !channels.includes(p))
      )
        return { error: "gateInfo" };
      const m = metadata(cmd.name.trim());
      if (cmd.chinese?.trim()) m.names.zh = cmd.chinese.trim();
      m.platforms = nextPlatforms;
      row = create(
        m,
        {
          document: blankDocument("room1"),
          cover: "",
          preview: "",
          pose: "universal",
          revision: 1,
        },
        { kind: "blank" },
      );
      break;
    }
    case "extract": {
      const src = visibleSessions(s, who, cmd.org).find(
        (x) => x.id === cmd.session,
      );
      if (!src) return { error: "scopeDenied" };
      if (src.ratio !== "9:16") return { error: "portraitOnly" };
      const m = metadata(src.name);
      m.platforms = [src.platform];
      m.categories = [
        src.org === "C-001" ? "beauty" : src.org === "C-002" ? "food" : "tech",
      ];
      const snapshot = sessionSnapshot(src);
      row = create(
        m,
        register(s, {
          materials: snapshot.materials,
          version: {
            document: snapshot.document,
            cover: "",
            preview: "",
            pose: "universal",
            revision: 1,
          },
        }),
        { kind: "extract", source_org_id: src.org, source_content_id: src.id },
      );
      break;
    }
    case "import":
    case "replace":
    case "save": {
      const issue = checkVersion(cmd.payload.version);
      if (issue) return issue;
      const v = register(s, cmd.payload);
      v.pose = normalizeFraming(v.pose);
      if (cmd.op === "import")
        row = create(cmd.payload.meta ?? metadata(""), v, {
          ...cmd.payload.origin,
          kind: "import",
        });
      else {
        row!.draft = { ...v, revision: row!.revision + 1 };
        if (cmd.payload.origin?.source_org_id)
          row!.origin = { ...cmd.payload.origin };
      }
      if (cmd.payload.file)
        details.push(cmd.payload.file, ...(cmd.payload.warnings ?? []));
      break;
    }
    case "metadata": {
      const m: Metadata = {
        ...cmd.meta,
        internalNote: cmd.meta.internalNote ?? "",
        platforms: [
          ...new Set((cmd.meta.platforms ?? []).map(normalizePlatformCode)),
        ],
      };
      const channels = enabledChannelIds(s);
      if (
        !m.names.en?.trim() ||
        Object.values(m.names).some((x) => x.length > 80) ||
        m.internalNote.length > 300 ||
        Object.values(m.descriptions ?? {}).some((x) => x.length > 200) ||
        m.platforms.some((p) => !channels.includes(p)) ||
        m.categories.some(
          (k) =>
            !row!.meta.categories.includes(k) &&
            !s.anchors.categories.some((o) => o.enabled && o.code === k),
        ) ||
        !Number.isInteger(m.weight) ||
        m.weight < 0 ||
        m.weight > 9999
      )
        return { error: "gateInfo" };
      if (partners(s, m).invalid) return { error: "gatePartner" };
      for (const key of Object.keys(m) as (keyof Metadata)[]) {
        if (JSON.stringify(row!.meta[key]) !== JSON.stringify(m[key])) {
          before.push(key + "=" + JSON.stringify(row!.meta[key]));
          details.push(key + "=" + JSON.stringify(m[key]));
        }
      }
      row!.meta = structuredClone(m);
      break;
    }
    case "publish": {
      if (row!.status === "published" && !row!.draft && !cmd.payload)
        return { error: "invalidState" };
      if (cmd.original && row!.status !== "offline")
        return { error: "invalidState" };
      // Stage newly referenced materials until every publication check passes.
      const candidate = {
        ...s,
        templates: { ...db, materials: { ...db.materials } },
      };
      const v = cmd.payload
        ? register(candidate, cmd.payload)
        : cmd.original
          ? row!.online
          : currentVersion(row!);
      if (!v) return { error: "missing" };
      const values = gates(candidate, row!, v, cmd.consent);
      if (values.includes(false)) return { error: "publishBlocked" };
      db.materials = candidate.templates.materials;
      // Relisting the existing online version changes availability only.
      const newVersion = !cmd.original && (!!row!.draft || !!cmd.payload);
      if (newVersion) {
        if (row!.online) row!.history.push(row!.online);
        row!.online = {
          ...structuredClone(v),
          publishedAt: now,
          revision: row!.revision + 1,
        };
      }
      row!.draft = null;
      row!.ever_published = true;
      row!.status = "published";
      if (row!.origin.source_org_id) details.push("consent=" + cmd.consent);
      break;
    }
    case "offline":
      if (row!.status !== "published") return { error: "invalidState" };
      row!.status = "offline";
      break;
    case "discard":
      if (!row!.online || !row!.draft) return { error: "invalidState" };
      row!.draft = null;
      break;
    case "delete":
      if (row!.ever_published) return { error: "invalidState" };
      db.items = db.items.filter((x) => x !== row);
      break;
    case "copy": {
      const original = row!,
        m = structuredClone(original.meta),
        p = partners(s, m);
      if (!available(p.anchor)) m.anchor = "";
      if (!available(p.voice)) m.voice = "";
      m.badge = "";
      m.weight = 0;
      m.names.en = (m.names.en || original.code).slice(0, 73) + " (Copy)";
      if (m.names.zh) m.names.zh = m.names.zh.slice(0, 76) + "（副本）";
      details.push(original.code);
      row = create(m, original.online ?? currentVersion(original), {
        ...original.origin,
        kind: "copy",
      });
      break;
    }
    case "retry": {
      const mat = db.materials[cmd.material];
      if (
        !mat ||
        mat.kind !== "video" ||
        (!layers(currentVersion(row!).document).some(
          (l) => l.materialRef?.materialId === mat.id,
        ) &&
          currentVersion(row!).preview !== mat.id)
      )
        return { error: "missing" };
      mat.state = "processing";
      mat.fail = false;
      mat.due = now + 1700;
      details.push(mat.name);
      break;
    }
    case "export":
      if (cmd.track)
        details.push(
          "version=" + cmd.track,
          "sourceRevision=" + (cmd.sourceRevision ?? cmd.expected),
        );
      break;
    case "conflict":
      break;
  }
  if (!row) return { error: "missing" };
  if (cmd.op !== "export") {
    row.revision++;
    row.updatedAt = new Date(now).toISOString();
    row.updatedBy = who;
  }
  if (row.origin.source_org_id)
    details.push(
      "source_org_id=" + row.origin.source_org_id,
      "source_content_id=" + row.origin.source_content_id,
    );
  s.log.unshift({
    id: uid(),
    at: new Date(now).toISOString(),
    actor: who,
    actorName: activePerson(s, who)!.name,
    org: platform,
    action: "tpl_" + cmd.op,
    target: row.code,
    before,
    after: [
      row.id,
      row.meta.names.en ?? "",
      row.status,
      "v" + row.revision,
      ...details,
    ],
    reason: "",
    result: "success",
  });
  return { id: row.id, revision: row.revision };
}
