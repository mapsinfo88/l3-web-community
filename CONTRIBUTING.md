# 参与贡献 · l3-web

## 先读

1. [README.md](README.md)：环境、Mock 与真实后端路径。
2. [../l3water/ARCHITECTURE.md](../l3water/ARCHITECTURE.md)：跨仓架构边界与公开接口候选。
3. [../l3water/CONTRIBUTING.md](../l3water/CONTRIBUTING.md)：跨仓契约和后端规则。

## 开发前置

- Node.js **22+**
- pnpm **9+**，推荐使用仓库锁定的 `10.34.9`

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm ci:offline
```

## 架构红线

- **R4**：手写业务代码不得新增 legacy 物理列名硬编码，例如 `Event_ID`、`Is_Submit`、`Task_Status`。
- 使用 `src/contracts-gen/` 的领域类型；确需转换时只在本域 `api.ts` 适配层做一次。
- 基线只降不升，不得为通过门禁上调。

后端 R1/R2/R3/R5/R6 见 `../l3water/agents.md`。

## 契约纪律

- `contracts/*.openapi.yaml` 是前端唯一真源。
- `src/contracts-gen/*.d.ts` 由脚本生成，不手改。
- 写接口必须在 `src/api/adapters/policy.ts` 登记策略。
- 契约变更后运行：

```bash
node scripts/contract.mjs check
node scripts/sync-contracts.mjs write
node scripts/sync-contracts.mjs check
```

## 验证纪律

- `pnpm ci:offline` 必须全绿；脚本明确跳过的步骤不计为通过。
- Prism Mock 只能证明前端契约消费和交互，不能代替真实后端验收。
- UI 行为改动需用 `VITE_API_MODE=legacy` 连接真实服务走查，证据放入 `reports/<批次>/`。
- 不提交密码、token、真实客户数据或作者机器绝对路径。

## 提交说明

格式：`type(scope): 一句话`。`type` 使用 `feat` / `fix` / `refactor` / `chore` / `docs` / `style`。

一个提交只做一件事；跨仓契约改动同批提交。
