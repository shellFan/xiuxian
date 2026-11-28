# BUILD_AND_STARTUP_REPORT — 构建与启动测试（QA-R2 独立终验）

- 会话：2026-11-21 · HEAD `951ac42` · 工具链：**Electron-as-Node v18.18.2**（本机无独立 Node，V10.2 报告 §7 记载的标准路径）+ Cocos Creator 3.8.4（`C:\ProgramData\cocos\editors\Creator\3.8.4`）

## 1. 构建链实测

| 步骤 | 命令 | 结果 |
|---|---|---|
| 依赖安装 | `npm install`（node_modules 已在位） | ✅ 根/桌面依赖完整 |
| 类型检查 | `tsc -p tsconfig.game.json --noEmit` | ✅ EXIT=0 零错误 |
| 全量测试 | `tsc --outDir tests/.compiled` + `node tests/run-all.cjs` | ✅ **188 文件全过，EXIT=0，0 失败/0 跳过** |
| 内容校验 | `node scripts/check-v2-content.cjs` | ✅ CONTENT CHECK PASSED（27 材料/30 功法/30 装备/32 配方/42 局势/211 信使事件…） |
| 场景检查 | `check-web-v1-scene.cjs` | ✅ PASS（720×1280 设计分辨率、单一 CocosBootstrapComponent） |
| 构建完整性门 | `check-web-v1-build.cjs` | ⚠️ **验收初始 FAIL（BUG-001：bundle 含 1 处转译损坏）→ 修复重建后 PASS** |
| Cocos 重建 | `build-web.cjs`（Creator 3.8.4 CLI） | ✅ 21s，产物 `build-20261120161645-74496`，provenance 记录 |
| 桌面拷贝 | `copy-web-build.cjs` | ✅ PASS（旧运行时改名让位至 history/，未删除） |
| EXE 打包 | `pack-exe.cjs`（项目官方 noAsar 打包器） | ✅ app.asar 19.4MB，4 marker 全过，icon/版本戳 |

**构建门禁 FAIL→PASS 的完整证据链（BUG-001）**：
- 修复前：`desktop/build/web-desktop/assets/main/index.js` 含 `concat(new Set(` ×1（源 `save-service.ts:555`）；**发布 EXE 的 app.asar 含 6 处**（2026-11-20 06:16 打包版）
- 运行时证明（修复前）：从发布 bundle 提取函数实跑 `{"1":["card_a","card_b","card_a","card_c"]}` → `{"1":[{}]}`
- 修复：`Array.from(new Set(clean))`（与 player-data.ts F02 既定模式一致）
- 修复后：门禁 PASS（"iterator-spread scan clean, manifest FRESH, overlay SHA match"）；bundle 中 `concat(new Set(` =0、`Array.from(new Set(` =8；vm 沙箱实跑输出 `{"1":["card_a","card_b","card_c"]}`（保真+去重）
- EXE 重打包后 asar 复扫：损坏模式 **0** 处

## 2. 启动测试（真实运行时）

| 运行时 | 方式 | 结果 |
|---|---|---|
| **H5 + 真实 Chrome**（CDP，隔离 profile） | `cdp-runner --mode h5 --url http://127.0.0.1:8630/` | ✅ **BOOT-GATE 8/8 PASS**（electronReady/cocosReady/facadeReady/creationComplete/homeVisible/resourcesReady/heroSpriteReady/chapterValid） |
| **EXE（重打包产物）**（CDP，XIUXIAN_USER_DATA 隔离存档） | `cdp-runner --mode exe` | ✅ **BOOT-GATE 8/8 PASS**（同上） |
| 启动→关闭→再启动 | shots 旅程 18-restart + J6 重载一致性（本轮 17 屏旅程含 restart 步） | ✅ 重载后状态一致 |
| 加载性能 | perf-probe：DCL 261ms / load 724ms / 63 资源 / 12.8MB 传输 | ✅ 无白屏/卡死/资源失败 |

启动日志检查：两运行时 manifest.jsonl 无 fatal/error 事件；`[BOOT]` 全链（Storage adapter → GameFacade initialized → exposed → started）正常。

## 3. 环境限制（如实记录）

1. **ZCode IAB webview 启动卡死**（DEF-003，环境特定）：In-app browser 中 Cocos 场景不启动（`cc.director.getScene()`=null）。与 V10.1/V10.2 记录一致，非本轮回归。**绕行方案**：真实 Chrome（CDP）+ EXE 双运行时实测，两者均 PASS。
2. electron-packager 打包路线在本环境不可用（zip 模板解压不完整），按项目既定方案使用 `scripts/pack-exe.cjs`（昨日 QA 会话引入的 noAsar 方案），本轮实测成功。
3. 微信/抖音小游戏运行时构建：无开发者工具/真机，BLOCKED（沿用历轮口径）。

## 4. 结论

构建链完整可用；**发现并修复 1 个 P1 构建门禁违规（BUG-001）**；修复后双运行时（真实 Chrome H5 + 修复版 EXE）启动验收全过。
