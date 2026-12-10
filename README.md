# AI Live 交互 Demo

[打开 Demo](https://johnsmith-ai-team.github.io/jsai-demo/) · [前台工作台](https://johnsmith-ai-team.github.io/jsai-demo/zh-CN/web/) · [管理后台](https://johnsmith-ai-team.github.io/jsai-demo/zh-CN/admin/)

本仓库提供独立运行的产品评审样例，包含账号与组织、额度、声音、主播、内容安全及直播模板等交互。使用浏览器本地模拟数据，支持简体中文、英语和日语。

## 本地运行

使用 Node.js 24、pnpm 10.11.1 和 Make。在仓库根目录执行以下命令。

```sh
make -C tools/product-demo dev
```

打开 [本地首页](http://localhost:3400/jsai-demo/)。

## 构建与发布

```sh
make -C tools/product-demo test typecheck lint build
```

静态页面生成在 `tools/product-demo/out/`，挂载路径为 `/jsai-demo/`。推送到 `main` 后，GitHub Actions 会执行相同检查，并将通过检查的静态文件发布到 GitHub Pages。[查看构建记录](https://github.com/Johnsmith-AI-Team/jsai-demo/actions/workflows/pages.yml)
