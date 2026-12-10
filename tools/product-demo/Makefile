.DEFAULT_GOAL := help
.PHONY: help install dev test typecheck lint build
help: ## 列出所有命令
	@grep -E '^[a-zA-Z_-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "} {printf "  %-16s %s\n", $$1, $$2}'
install: ## 安装样例项目依赖
	pnpm install --frozen-lockfile
	# link: 依赖不会自动安装被链接共享包的依赖；先准备其独立 node_modules。
	pnpm --dir ../../packages/ts/i18n install --frozen-lockfile
	pnpm --dir ../../packages/ts/ui install --frozen-lockfile
dev: install ## 本地开发（http://localhost:3400/jsai-demo/zh-CN/web）
	pnpm dev
test: install ## 场景规则单元测试
	pnpm test
typecheck: install ## TypeScript 检查
	pnpm typecheck
lint: install ## ESLint 与样式检查
	pnpm lint
build: install ## 静态导出到 out/
	pnpm build
