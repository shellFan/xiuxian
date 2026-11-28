# BUILD_AND_STARTUP_REPORT — 构建与启动测试（FINAL QA）

- 基线 HEAD `951ac42` · 运行时：本机无系统 Node，测试/构建经 `ELECTRON_RUN_AS_NODE`（Electron 28.3.3 as Node 18.18.2）

## 1. 依赖与类型检查

| 步骤 | 命令 | 结果 |
|---|---|---|
| 依赖安装检查 | node_modules 在位（root + desktop，含 electron/tsc/tsx）；packager 依赖完整 | OK |
| 类型检查 | `tsc -p tsconfig.game.json --noEmit` | **EXIT=0，零错误** |
| Lint | 项目未配置 lint script（package.json 无 eslint/tslint）——以 tsc strict 全量类型检查作为静态检查口径，如实记录 | 不适用（无 lint 配置） |

## 2. 单元/集成测试（生产构建口径）

- `tsc -p tsconfig.game.json --outDir tests/.compiled --noEmit false` → EXIT=0
- `node tests/run-all.cjs` → **188 个测试文件全执行，EXIT=0，零失败**（较 V10.1 的 180 文件增加 8：V10.2 池/频控/卡牌功能/20 级职级/功法路线等新测试）
- `scripts/check-v2-content.cjs` → **CONTENT CHECK PASSED**（141 事件、30 功法、30 装备、32 配方、105 成就、42 情境等全量内容校验 + 跨池 ID 一致性）

## 3. 生产构建（真实构建链）

| 步骤 | 结果 |
|---|---|
| Cocos web-desktop 构建（`scripts/build-web.cjs`） | EXIT=0；**fresh 校验 PASS**（产物完整性/时间戳），构建期输入哈希前后一致；Cocos 返回码 36 按链路约定接受 |
| 构建产物 provenance | `sourceHash=9a355a490449 artifactHash=4c0738fa35ef buildId=build-20261119220435-61200` |
| 运行时拷贝（`copy-web-build.cjs`） | PASS，旧运行时保留至 history（不覆盖验证过产物） |
| EXE 打包（electron-packager v28.3.3 + asar） | PASS（见 4.打包事故记录） |

### 打包事故记录（如实，已解决）

打包三次失败，根因为 **Electron-as-Node 的 fs 补丁拦截 `.asar` 路径写入**（extract-zip 写 `default_app.asar` 时被 asar 拦截器判"Invalid package"而中断，留下半提取模板）。处理：`process.noAsar = true` 包装器后打包成功；损坏的旧输出目录与 packer 临时缓存以**改名让位**方式处理（未执行任何删除命令）。该问题为 QA 环境特有（正式机系统 Node 不受影响），记入 BUG_LIST 工具项。

## 4. 游戏启动/关闭/再启动（真实运行时）

### EXE（打包运行时，冷启动）

- `cdp-runner --mode exe --soak-minutes 1`：BootGate 全过（electronReady/cocosReady/facadeReady/creationComplete/homeVisible/resourcesReady/heroSpriteReady/chapterValid），`gapFailures/blankFailures/heartbeatFailures` 全空，run.json **PASS**
- 真实交互动作：升级/装备穿戴/领任务/晋升页面四类操作（截图+状态 JSON 存证：`ai/reports/final-qa/exe-boot/`）
- 关闭与再启动：探针随采样结束正常退出进程；deep-gameplay-probe J6 含**保存→重载→状态一致**（31 关/59 灵石/2 队员），18-restart 截图验证二次启动

### H5（web 运行时，http://127.0.0.1:8633）

- h5-server HTTP 200（serves fresh web-desktop 产物）
- deep-gameplay-probe（fresh build 全流程）：boot 门 PASS、29 关连打、8 场卡牌战斗、招募/装备/升级、**存档一致性 PASS**
- perf-probe：DCL 219ms / load 529ms / 63 资源 12.8MB 传输

## 5. 启动检查项

| 检查 | 结果 |
|---|---|
| 编译错误 | 无（tsc EXIT=0；浏览器控制台由探针 BootGate 监听，无未捕获异常） |
| 资源缺失 | 无（fresh 校验 + resourcesReady 门） |
| 启动白屏/卡死 | 无（blankFailures 空 + homeVisible 门） |
| 加载失败 | 无（63 资源全部 200，top slow 24ms） |
| 异常退出 | 无（心跳 heartbeatFailures 空） |

## 6. 结论

构建与启动 **PASS**：类型/测试/内容/构建/运行时全链绿灯，产物 provenance 可追溯。
