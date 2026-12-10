import { getRequestConfig } from "next-intl/server";

// 仅提供 next-intl 的静态默认配置。页面语言包在 [locale]/layout 构建时直接加载，
// 不读取 requestLocale，避免静态导出依赖请求头。
export default getRequestConfig(async () => ({
  locale: "zh-CN",
  messages: {},
}));
