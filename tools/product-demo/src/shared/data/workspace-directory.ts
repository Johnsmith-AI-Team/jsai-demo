// 评审用授权关系。客户名称是组织资料，不随界面语言改变。
const clients = [
  ["Aurora Beauty", "aurora"],
  ["品牌内容组", "brand.studio"],
  ["Northline Studio", "northline"],
  ["山野日用", "shanye"],
  ["Lumen Home", "lumen"],
  ["花间集", "huajian"],
  ["Still Objects", "still"],
  ["松间生活", "songjian"],
  ["Forma Lab", "forma"],
  ["谷雨工坊", "guyu"],
  ["Daylight Goods", "daylight"],
  ["青禾茶事", "qinghe"],
  ["Studio Miro", "miro"],
  ["拾光商店", "shiguang"],
  ["Moss Atelier", "moss"],
  ["见山户外", "jianshan"],
  ["Field Notes", "fieldnotes"],
  ["白露制作所", "bailu"],
  ["Orchid House", "orchid"],
  ["晚风家居", "wanfeng"],
  ["Fable Goods", "fable"],
  ["朝夕文具", "zhaoxi"],
  ["Nova Studio", "nova"],
  ["东岸生活", "eastbank"],
] as const;

export const workspacePageSize = 8;
export type DemoWorkspace = { name: string; handle: string; owner: boolean; source?:string;group?:string;tags?:string };
const sampleWorkspaces: DemoWorkspace[] = clients.map(([name, handle], i) => ({
  name, handle, owner: i === 0,
}));

const organizationAccounts = new Set([
  "linlan@demo.local",
  "zhouyu@demo.local",
]);

const organizationWorkspaces: Record<string, DemoWorkspace[]> = {
  "linlan@demo.local": [
    { name: "星河美妆", handle: "C-001", owner: true },
    { name: "山海食品", handle: "C-002", owner: false },
  ],
  "zhouyu@demo.local": [
    { name: "星河美妆", handle: "C-001", owner: false },
    { name: "山海食品", handle: "C-002", owner: false },
  ],
};

export function workspaceDirectory(
  account: string,
  sessionGrant: string | null,
  scope: "general" | "organization" = "general",
): DemoWorkspace[] {
  const entries =
    scope === "organization"
      ? organizationWorkspaces[account] ?? (organizationAccounts.has(account) ? [] : sampleWorkspaces)
      : account === "mei@example.com"
        ? sampleWorkspaces
        : [];
  if (!sessionGrant || entries.some((entry) => entry.name === sessionGrant))
    return entries;
  return [{ name: sessionGrant, handle: account, owner: true }, ...entries];
}
export function findWorkspaces(
  entries: DemoWorkspace[],
  query: string,
) {
  const normalized = (s: string) => s.trim().normalize("NFKC").toLowerCase();
  const term = normalized(query).replace(/^@/, "");
  return entries.filter(
    (x) =>
      normalized(x.name).includes(term) || normalized(x.handle).includes(term),
  );
}
