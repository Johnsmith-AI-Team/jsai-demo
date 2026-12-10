import type {
  AccessData,
  Permission,
} from "../../shared/scenario/admin-access-model";
// Add only the new domain to older saved scenarios. Preserve all customer,
// staffing, and unrelated permission edits made during earlier reviews.
export function upgradeSafety(data: AccessData, defaults: AccessData) {
  if (data.safety) return;
  data.safety = defaults.safety;
  for (const role of data.roles) {
    const legacy = role.permissions.map(String);
    const preset = defaults.roles.find(
      (r) => r.org === role.org && r.id === role.id && !role.custom,
    );
    let permissions: Permission[] = [];
    if (role.org === "platform") {
      if (preset)
        permissions = preset.permissions.filter((p) => p.startsWith("safety."));
      else if (legacy.includes("safety.manage"))
        permissions = ["safety.view", "safety.rules_manage"];
      else if (legacy.includes("safety.view")) permissions = ["safety.view"];
    }
    role.permissions = [
      ...role.permissions.filter((p) => !p.startsWith("safety.")),
      ...permissions,
    ];
  }
}
