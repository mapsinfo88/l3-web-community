# l3-web — L3 前端

Vue 3 + TypeScript + Vite 前端工程，包含平台主体、业务页面、低代码表单渲染与 BPM 设计器。

## 环境要求

- Node.js **22 或更高版本**
- pnpm **9 或更高版本**，仓库锁定版本为 `10.34.9`
- 仅预览界面时不需要 JDK 或 MySQL

```bash
node --version
pnpm --version
corepack enable
pnpm install --frozen-lockfile
```

## 路径 A：前端 Mock 预览

Mock 使用本仓 `contracts/` 中的 OpenAPI 契约，由 Prism 在本机返回固定样例。

```bash
# 终端 1
pnpm mock:prism

# 终端 2
pnpm dev
```

开发服务器地址以 Vite 输出为准，默认端口为 `5273`。

**Mock 边界**：Prism 只验证前端对契约的消费和页面交互，不连接数据库，不执行真实鉴权、业务写入或流程引擎。Mock 成功不能作为真实后端已验收的证据。

## 路径 B：连接真实后端

先按 `../l3water/DEPLOY.md` 启动后端，再在仓库根目录创建 `.env.development.local`：

```dotenv
VITE_API_MODE=legacy
VITE_PROXY_TARGET=http://127.0.0.1:8180
```

重新启动 `pnpm dev`。真实后端验收使用部署文档中的登录、健康检查和业务链路命令，不以 Mock E2E 代替。

## 构建与校验

```bash
pnpm contract:check
pnpm typecheck
pnpm test:unit
pnpm build
pnpm ci:offline
```

- `contract:check`：校验契约结构、消费清单和生成类型是否同步。
- `ci:offline`：依次执行架构红线、契约镜像、ESLint、Prettier、类型检查、单测、Mock E2E、生产构建和制品校验。
- `live:check`：连接真实服务，必须显式运行；不属于离线 CI。

生成带版本和逐文件 SHA-256 的静态制品：

```bash
pnpm artifact:build
```

产物位于 `artifact/l3-web-<package.json.version>/`。正式发布版本由 `package.json` 与发布 manifest 共同校验。

## 目录

| 路径               | 用途                       |
| ------------------ | -------------------------- |
| `src/`             | 前端源码                   |
| `contracts/`       | OpenAPI 契约真源           |
| `scripts/`         | 契约、Mock、CI 与制品脚本  |
| `public/`          | 静态公共资源               |
| `.env.example`     | 环境模板：复制为 `.env` / `.env.development` 使用，本机 env 不入库 |
| `.env.production`  | 生产构建配置，默认真实网关 |

## 表单与后端扩展

- [纯 TypeScript form-schema consumer 示例](src/modules/lowcode/form-preview/formSchema.ts) 与 [Vitest 测试](src/modules/lowcode/form-preview/__tests__/formSchema.test.ts)：覆盖字段顺序、字符串归一、多选逗号编码、switch `1/0` 和可选属性；仅为 Node 纯逻辑测试，不声称 SFC 或浏览器覆盖。
- 两个仓库以相邻目录检出时，可阅读后端 [ARCHITECTURE.md](../l3water/ARCHITECTURE.md)、[EXTENDING.md](../l3water/EXTENDING.md) 和 [CONTRACT-COMPATIBILITY.md](../l3water/CONTRACT-COMPATIBILITY.md)，了解服务边界、显式接线限制与契约兼容纪律。

## 许可与贡献

本项目采用 BSL 1.1，属于源码可见许可，并非 OSI 认证开源许可。贡献前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [LICENSE](LICENSE)。

本项目基于 [pure-admin](https://github.com/pure-admin/vue-pure-admin)（MIT，Copyright (c) 2020-present）二次开发；上游许可全文随包提供于 [LICENSE-pure-admin.txt](LICENSE-pure-admin.txt)，不得删除或用本项目 LICENSE 覆盖——两份许可覆盖不同来源的代码，不是二选一关系。
