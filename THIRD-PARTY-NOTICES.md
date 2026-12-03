# 第三方许可与代码归属声明

> 最后更新：2026-11-30。第三方依赖范围：`0.1.0-m0` 前端 lockfile 对应的 817 个 npm 组件，其中 243 个运行期、574 个开发期组件。完整机器可读清单由发布流程生成，随 Release 放在后端源码包的 `sbom/frontend-sbom.cdx.json` 与 `sbom/frontend-sbom.csv`。

本声明记录代码来源和许可事实，不构成法务意见。项目自有代码采用 [BSL 1.1](LICENSE)；上游代码和第三方依赖保留各自许可。

## 1. 代码来源

| 来源 | 范围 | 许可 | 文件 |
|---|---|---|---|
| 上游脚手架 | 由 `pure-admin/vue-pure-admin` 派生、改造后的骨架代码 | MIT | [LICENSE-pure-admin.txt](LICENSE-pure-admin.txt) |
| 本项目自有代码 | `src/modules/l3/**`、`src/api/**`、`contracts/**` 等业务实现 | BSL 1.1 | [LICENSE](LICENSE) |
| 第三方依赖 | `package.json` 与 `pnpm-lock.yaml` 锁定的 npm 包 | 逐组件见发布包内 SBOM | 各包自带许可文本 |

MIT 允许修改和再分发，但要求保留原版权与许可声明。因此 `LICENSE-pure-admin.txt` 必须逐字保留，不得用项目 `LICENSE` 覆盖；两份许可覆盖不同来源，不是二选一关系。

## 2. 全量依赖取证

- 运行期清单由 `pnpm licenses list --prod --json` 生成。
- 全量清单由 `pnpm licenses list --json` 生成，并用运行期清单区分 runtime 与 development。
- 当前 817 个组件均有许可表达式，`NOASSERTION` 为 0；这不表示法务已经批准最终分发。
- 当前 npm SBOM 记录 lockfile 的 SHA-256，但尚未为每个 npm 组件写入制品哈希；组件完整性和来源仍以 lockfile、包管理器校验与发布包清单为准。

### 需要特别保留的条款

| 组件 | 版本 | 许可表达式 | 约束 |
|---|---|---|---|
| `bpmn-js` | 18.31.1 | MIT AND LicenseRef-bpmn-io-watermark-preservation | 渲染图表中的 bpmn.io 水印源码不得移除或修改，水印必须完整可见且不被遮挡；附 [上游文本](licenses/bpmn-js-18.31.1-LICENSE.txt) |
| `speakingurl` | 14.0.1 | BSD-3-Clause | 保留版权、条件和免责声明；附 [上游文本](licenses/speakingurl-14.0.1-LICENSE.txt) |
| `lightningcss` / `lightningcss-win32-x64-msvc` | 1.30.2 | MPL-2.0 | 当前为开发期依赖；若分发相关制品，按 MPL 2.0 确认源码与修改声明义务 |
| `argparse` | 2.0.1 | Python-2.0 | 当前为开发期依赖；保留上游许可 |
| `caniuse-lite` | 1.0.30001819 | CC-BY-4.0 | 当前为开发期依赖；保留署名与许可信息 |
| `@isaacs/cliui`、`glob`、`jackspeak`、`lru-cache`、`minimatch`、`minipass`、`package-json-from-dist`、`path-scurry`、`sax` | 见 SBOM | BlueOak-1.0.0 | 当前为开发期依赖；保留上游版权与许可文本 |

前端全量清单中还存在 MPL-2.0、Python-2.0、CC-BY-4.0 和 BlueOak-1.0.0 组件，因此不能沿用“未发现 copyleft、商业分发无传染性风险”的旧结论。运行期、开发期和最终交付形态必须分别由法务确认。

## 3. 生成物与契约

- `src/contracts-gen/**` 由 `contracts/*.openapi.yaml` 生成，属于本项目自有代码（BSL 1.1）。
- 契约真源在本仓 `contracts/`；`l3water/contracts/` 是发布流程生成的只读镜像，不手改。
- 前端 `package.json` 标记 `private: true`，当前承诺是源码和 `dist/` 静态树，不承诺发布 npm 包。

## 4. 商标与授权

“Business Source License” 是 MariaDB Corporation Ab 的商标，本仓库仅在许可文本中按原样引用。项目名称、Logo、背书、案例引用和官方徽章不在代码许可的自动授予范围内；相关授权状态以法务/商务书面确认为准。

BSL 1.1 不是 OSI 开源许可。每个版本首次公开发布三年后转为 Apache-2.0；具体日期以该版本首次公开发布记录为准。集成、托管、转售、商业支持和 FDE 边界见发布包内的 `docs/INTEGRATOR-LICENSING-FAQ.md`。
