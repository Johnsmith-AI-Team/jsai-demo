export type Customer = {
  id: string;
  name: string;
  industryKey: string;
  owner: string;
  liveStatus: "live" | "scheduled" | "idle";
  agencyId: string | null;
  liveMinutes: number;
};

export const customers: Customer[] = [
  {
    id: "C-001",
    name: "星河美妆",
    industryKey: "beauty",
    owner: "林岚",
    liveStatus: "live",
    agencyId: "agency-aurora",
    liveMinutes: 3200,
  },
  {
    id: "C-002",
    name: "山海食品",
    industryKey: "food",
    owner: "陈默",
    liveStatus: "scheduled",
    agencyId: "agency-aurora",
    liveMinutes: 1800,
  },
  {
    id: "C-003",
    name: "云野家居",
    industryKey: "home",
    owner: "周青",
    liveStatus: "scheduled",
    agencyId: null,
    liveMinutes: 2400,
  },
  {
    id: "C-004",
    name: "拾光文具",
    industryKey: "retail",
    owner: "许知",
    liveStatus: "idle",
    agencyId: null,
    liveMinutes: 800,
  },
  {
    id: "C-005",
    name: "林间茶事",
    industryKey: "food",
    owner: "唐宁",
    liveStatus: "live",
    agencyId: "agency-aurora",
    liveMinutes: 1500,
  },
  {
    id: "C-006",
    name: "木棉服饰",
    industryKey: "fashion",
    owner: "沈乔",
    liveStatus: "scheduled",
    agencyId: null,
    liveMinutes: 1200,
  },
  {
    id: "C-007",
    name: "小野户外",
    industryKey: "outdoor",
    owner: "赵川",
    liveStatus: "idle",
    agencyId: null,
    liveMinutes: 600,
  },
  {
    id: "C-008",
    name: "青禾母婴",
    industryKey: "family",
    owner: "顾欣",
    liveStatus: "scheduled",
    agencyId: "agency-aurora",
    liveMinutes: 900,
  },
  {
    id: "C-009",
    name: "南屿旅行",
    industryKey: "travel",
    owner: "苏遥",
    liveStatus: "idle",
    agencyId: null,
    liveMinutes: 500,
  },
  {
    id: "C-010",
    name: "澄明眼镜",
    industryKey: "retail",
    owner: "陆川",
    liveStatus: "scheduled",
    agencyId: null,
    liveMinutes: 1100,
  },
  {
    id: "C-011",
    name: "北辰数码",
    industryKey: "digital",
    owner: "蒋航",
    liveStatus: "live",
    agencyId: "agency-north",
    liveMinutes: 4600,
  },
  {
    id: "C-012",
    name: "禾风宠物",
    industryKey: "pets",
    owner: "夏栀",
    liveStatus: "scheduled",
    agencyId: null,
    liveMinutes: 700,
  },
];

export const personas = [
  {
    id: "customer-owner",
    app: "web",
    name: "林岚",
    roleKey: "customerOwner",
    organization: "星河美妆",
  },
  {
    id: "customer-member",
    app: "web",
    name: "周雨",
    roleKey: "customerMember",
    organization: "星河美妆",
  },
  {
    id: "customer-invitee",
    app: "web",
    name: "许舟",
    roleKey: "customerMember",
    organization: "受邀人",
  },
  {
    id: "platform-admin",
    app: "admin",
    name: "平台管理员",
    roleKey: "platformAdmin",
    organization: "AI Live 平台",
  },
  {
    id: "platform-operator-a",
    app: "admin",
    name: "运营 A",
    roleKey: "operator",
    organization: "AI Live 平台",
  },
  {
    id: "platform-operator-unassigned",
    app: "admin",
    name: "新运营",
    roleKey: "operator",
    organization: "AI Live 平台",
  },
  {
    id: "agency-manager",
    app: "admin",
    name: "极光代理商管理员",
    roleKey: "agencyManager",
    organization: "极光代运营",
  },
  {
    id: "platform-resource-admin",
    app: "admin",
    name: "资源管理员",
    roleKey: "resourceAdmin",
    organization: "AI Live 平台",
  },
  {
    id: "platform-dual",
    app: "admin",
    name: "林双（双身份）",
    roleKey: "platformAdmin",
    organization: "平台 + 极光代运营",
  },
] as const;

export const initialMembers = [
  {
    id: "M-001",
    name: "林岚",
    email: "linlan@demo.local",
    roleKey: "customerOwner",
    status: "active",
    lastActive: "10:24",
  },
  {
    id: "M-002",
    name: "周雨",
    email: "zhouyu@demo.local",
    roleKey: "customerMember",
    status: "active",
    lastActive: "09:48",
  },
  {
    id: "M-003",
    name: "许舟",
    email: "xuzhou@demo.local",
    roleKey: "customerMember",
    status: "invited",
    lastActive: "—",
  },
];

// Country, business language, scheduling zone and settlement currency are independent fields.
export const customerChannels = ["Shopee", "TikTok"];
export const customerMarkets = [
  ["SG", "en", "Asia/Singapore", "SGD"],
  ["MY", "ms", "Asia/Kuala_Lumpur", "MYR"],
  ["ID", "id", "Asia/Jakarta", "IDR"],
  ["US", "en", "America/New_York", "USD"],
  ["SG", "zh", "Asia/Singapore", "SGD"],
  ["TH", "th", "Asia/Bangkok", "THB"],
  ["VN", "vi", "Asia/Ho_Chi_Minh", "VND"],
  ["TH", "th", "Asia/Bangkok", "THB"],
  ["JP", "ja", "Asia/Tokyo", "JPY"],
  ["PH", "en", "Asia/Manila", "PHP"],
  ["US", "en", "America/Los_Angeles", "USD"],
  ["MY", "en", "Asia/Kuala_Lumpur", "MYR"],
] as const;
