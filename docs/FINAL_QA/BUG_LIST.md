# BUG_LIST — 缺陷分级清单（QA-R2 独立终验）

分级口径（任务书 §13）：P0 无法启动/数据丢失/存档损坏/重大经济漏洞；P1 核心玩法不可用/重要结算错误/重复发奖/关键流程中断；P2 普通功能异常/UI 无法正常使用/明显性能问题；P3 视觉细节/优化。

## 本轮新发现

### BUG-001 · P1 · 已修复 ✅

- **模块**：存档 / 卡组预设（Cocos 转译链）
- **文件**：`assets/scripts/services/save-service.ts:555`（sanitizeDeckPresetExcludesRecord）
- **复现**：使用卡组预设保存排除集 → 存档 → 重载 → 排除集丢失
- **预期**：排除集字符串数组保真
- **实际（发布 bundle）**：`[...new Set(clean)]` 被 Cocos 转译为 `[].concat(new Set(clean))` → `[Set]` → JSON `[{}]` → 重载清洗为空
- **证据**：发布 EXE asar 含 6 处损坏模式；bundle 提取函数实跑 `{"1":["card_a","card_b","card_a","card_c"]}`→`{"1":[{}]}`；单测 Node 环境通过（环境分歧暴露面）
- **根因**：V10.2 新增代码遗漏项目 F02 约定（player-data.ts 已有 `Array.from, NOT spread` 规范注释）
- **修复**：`Array.from(new Set(clean))` + Cocos 重建 + 桌面拷贝 + EXE 重打包；门禁 PASS（iterator-spread scan clean）；vm 实跑输出保真
- **回归**：`check-web-v1-build.cjs` F02 扫描（构建门禁常驻）+ 功能驱动 F20 预设往返保真
- **影响面**：仅 cardDeckPresetExcludes 字段（该功能数据丢失），整份存档不受结构性影响 → 定级 P1（非 P0）

### BUG-002 · P1 · 已修复 ✅

- **模块**：每日任务（CULTIVATE_3「修炼3次」）
- **文件**：缺失接线（修复于 `assets/scripts/services/cultivation-service.ts` cultivate 成功路径）
- **复现**：任意玩家点击修炼 N 次 → 每日任务「修炼3次」进度恒 0/3
- **预期**：每次成功修炼 +1 进度，3 次后可领奖励（工资 60+修为 40）
- **实际**：`addProgress('CULTIVATE_3')` 全库无生产调用点（work→WORK_10_MIN/FISH_3_MIN、career-event→EVENT_3、kpi→KPI_COMPLETE、merge→MERGE_5、promotion→PROMOTION_1 均有接线，唯 CULTIVATE_3 缺失）；且无任何测试覆盖该接线
- **证据**：功能驱动 F12 progress=["cultivate-3:0/3",…]（6 次修炼后仍 0/3）
- **修复**：cultivate() 成功路径（save+emit 之后、rollback try 块内）添加 `this.context.dailyTasks.addProgress('CULTIVATE_3', 1)`
- **回归**：`tests/daily/daily-task-service.test.ts::testCultivateWiresCultivate3Progress`（注入时钟确定性 3 连击→3/3→领取→工资+60）+ 驱动 F12 复测 3/3 completed
- **影响面**：该任务奖励不可达 + 池内占位但永不完成（玩家体验缺陷），不破坏其他结算 → P1

### BUG-003 · P2（OPEN，非本轮回归）· 欢迎简报弹窗时段/路径相关渲染抑制

- **模块**：桌面 UI 层（desktop/ui-overlay.js `showWelcomeBackPopup` / `dispatchNextModal`）
- **现象**：以 injectOffline（lastSaveTime=now-2h/10h + Storage 冻结 + reload）驱动时，**深夜（~01:00–03:30 UTC+8）欢迎简报弹窗不渲染**；W2-preview 正常（effective=7218s、stones=12），离线检查点完好未结算（收益不丢失，后续启动可领）。
- **A/B 证据（决定性）**：同一官方探针（ad-wiring-probe）+ 同参数 + **修复前旧 bundle**（history/web-desktop-20261120161748）在 03:0x 同样 FAIL；同工具同 bundle 于 06:21（晨间）PASS（W1–W5 全过，result-1795102874174/1795126999750.json）→ **与本轮两处 P1 修复及重建无关**。
- **影响面**：仅探针式 reload 路径在深夜时段的弹窗渲染；正常玩家路径（boot-gate 8/8、18 屏旅程、晨间探针）弹窗表现正常；收益不丢失仅延迟呈现。发布前晨间窗口复现定位（候选因素：dispatch 时序/时钟小时相关的仲裁分支）。
- **根因**：未定位（如实标注）——已排除：本轮修复、bundle 差异、离线收益为零、检查点被消费。
- **回归**：晨间窗口 ad-wiring-probe 复跑 + 自然启动流（非注入式 reload）人工核验。

### OBS-UI-1 · P3 · 记录

- 18 屏旅程中 `12-equipment.png` 实际内容为飞剑传书弹窗（弹窗仲裁时序使然）；证据命名与内容偏移，非产品缺陷。

## 已知遗留（前轮备案，本轮复核维持）

### BUG-ECO-1 · P3 · 产品决策项

- L10→L11 停滞 ≈336 天（45 天闸门超期；V10.2 五人格模拟 + 本轮复跑一致）；与 UNFINISHED 报告 BLOCKED-6 同源。需策划确认是否下调 10–19 级出勤目标。

### P3 备案（沿用，均不阻塞发布）

| 项 | 说明 |
|---|---|
| 架构双源 | animation-trigger-map.json 双源、命格文案桌面/TS 双源、craft.json 与 v2/items.json 双配方源 |
| 文档债 | CHANGELOG 停更于 rc.1 |
| 依赖新鲜度 | tsx/typescript 等非最新（不擅自升级） |
| facade dev* 方法 console 可达 | 单机小游戏风险可接受；isProduction 门控 debug 面板 |
| BGM 真实资源缺失 | 程序化合成垫兜底，开关真实生效 |
| ZCode IAB webview 启动卡死 | 环境特定（DEF-003），真实 Chrome/EXE 不受影响 |

## BLOCKED（环境缺失，非缺陷）

1. 微信/抖音真机激励视频验证（B-1，上线激励广告前必须）
2. 微信主包 4MB 分包（B-3，需产品确认方案）
3. 抖音构建 420s 超时（D4）
4. BGM 素材采购
5. 刘海屏真机安全区实测

## 统计

| 等级 | 本轮新发现 | 已修复 | 遗留 |
|---|---|---|---|
| P0 | 0 | — | 0 |
| P1 | **2** | **2**（BUG-001/002） | **0** |
| P2 | **1**（BUG-003 欢迎简报时段相关渲染抑制，OPEN——A/B 证明非本轮回归；收益不丢失仅延迟呈现） | — | **1** |
| P3 | 2（OBS-UI-1/BUG-ECO-1）+ 6 备案 | — | 8 |
| BLOCKED | 5 项环境 | — | — |
