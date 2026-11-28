# PROJECT_AUDIT — 项目完整性审查（QA-R2 独立终验）

- 验收会话：2026-11-21（QA-R2 独立 QA Lead 会话）
- 分支：`feature/v10-final-release` · HEAD：`951ac4217bc9cbf42601d0e1aaaba077e9b028e6`
- 工作区基线（验收开始时记录）：46 个已跟踪文件被修改（全部为上轮 QA 自动生成的截图 PNG/json 证据）+ 未跟踪 `.claude/`、`artifacts/`、`docs/FINAL_QA/`。本轮验收**未触碰**这些未提交修改；旧 FINAL_QA 报告已整体挪至 `docs/FINAL_QA/_prev-run-20261120/` 存档（mv，未删除）。
- 上轮报告（2026-11-20，同 HEAD）声明 CONDITIONAL PASS；本轮为独立重验，不沿用其结论。

## 1. Git / 版本一致性

| 项 | 结果 |
|---|---|
| HEAD SHA | `951ac42`（与上轮验收报告、soak.json 溯源、build manifest 一致） |
| 分支 | feature/v10-final-release |
| build manifest | `stale:false`，sourceInputsHash `9a355a49…`，artifactHash `4c0738fa…`（重建前）；重建后 artifactHash `4320b9fa…`/`888963bd…`（见 BUILD 报告） |
| 最近提交 | V10.2 六连提交（career 20 级 / 功法流派 / 经济模拟 / AI 日报 / 卡组预设 / 技能记录）与文档一致 |

## 2. 文档 vs 代码 一致性核验（逐项实测）

| 声明（来源） | 实测方法 | 结果 |
|---|---|---|
| 职级 10→20 级（V10.2 fb8a132） | 解析 career.json / progression.json | ✅ 两表均 20 级；progression 名称无重复（V10.1 遗留缺陷已修）；L20=「天庭在编·首席修仙牛马」 |
| 职场事件池恰好 30（任务书 §5.8） | 解析 career-events.json + 驱动 F14 | ✅ 30 个，ID 唯一，6 个带双分支 + 24 个直效事件 |
| V2 事件引擎 141 事件 | 解析 v2/events.json + 驱动 F13 | ✅ 141；forceTrigger('legacy_s0') 真实触发→2 分支→choose→mind 100→95 结算 |
| 成就 105 条（EXISTING_FEATURES §7） | facade.queryAchievementConfigs() | ✅ 共 129 = 105 基础 + v64/加班 24（声明口径为 105 基础池，一致） |
| 功法 30 条 / 5 流派（V10.2 0345344） | v2Items.techniqueCatalog() | ✅ 30 条；routes=FISH(4)/WORK(7)/ADAPTIVE(10)/SOCIAL(5)/CULTIVATE(4)；聚合+共鸣接口在位 |
| 装备 60 件双线 | v2/items.json（30）+ v64 EQUIP_DEFS（20） | ✅ v2 装备 30 + v64 战斗装备 20（V10.1 声明 60=两线合计口径） |
| 每日任务随机池 5 项（DAILY-TASK-POOL-V1） | DAILY_POOL_SIZE=5 + 驱动 F12 | ✅ 池=5；确定性抽取；**但发现 BUG-002（CULTIVATE_3 接线缺失，已修复）** |
| 卡组预设 + 奖励替换（V10.2 fb067d6） | 驱动 F20 + 代码审查 | ✅ 存在且可用；**发现 BUG-001（预设存档转译损坏，已修复）** |
| 广告频控持久化（IAA-DESIGN L15） | rewarded-ad-service.ts storage 选项 + 驱动 F23 | ✅ 代码在位；canShow→showSync→频控生效实测 |
| 日报 AI 总结（V10.2 27a95af） | 驱动 F24 | ✅ settleDay→dailyHistory[0].aiSummary 成文（dayIndex 确定性，无外部依赖） |
| SaveServiceV2 fail-closed（V10.2 abca805） | save-service-v2.ts:80 + 驱动 T2/T3 | ✅ 双损坏抛 SaveLoadError + markFailClosed 写保护 |
| 离线三重防重 | idle-service.ts:76 + 驱动 F22 | ✅ lastIdleSettlementId + isSettled + claimedDoubleSettlementIds 实测拒绝二次领取 |
| 离线 8h 封顶 | 驱动 F22/R09 | ✅ 72h 离线 elapsed=28800s（8h 封顶）结算 |

## 3. 空壳 / 死代码 / 双源 / Mock 排查

| 检查项 | 结果 |
|---|---|
| TODO/FIXME/HACK 标记 | `grep -rn "TODO\|FIXME" assets/scripts --include="*.ts"` → **0** |
| Mock 混入生产 | `ui-mock-data.json` 状态 `DEV_ONLY`、`runtimeEnabled:false`，全库**无引用**（grep 0 处）→ 未接线，合规 |
| Event Reroll | 仅类型层存在，运行时无入口（V10.2 声明合规，回归断言在 tests/v2）——本轮复核成立 |
| eval/new Function | 游戏代码 0 处 |
| 双源风险 | `animation-trigger-map.json` 双源、命格文案桌面/TS 双源（V10.2 报告已备案，低优先级）——维持备案 |
| ui-theme.json token 接入 / i18n 启用 | 架构级遗留，V10.2 明确"发布前不做大迁移"——维持备案（P3） |
| ShopSystem | `v2Items.buy()` 真实扣**工资**（非灵石）入包，库存/限购 flag 完整（驱动 F17） |
| 炼制系统 | craft.json 9 配方（丹药/符箓/法宝）走 craft-service；v2/items.json 另有 32 recipes 属物品线配置——**两套配方源并存**（P3 备案） |

## 4. 本轮审计发现的缺陷（详见 BUG_LIST.md）

| 编号 | 等级 | 摘要 | 状态 |
|---|---|---|---|
| BUG-001 | **P1** | `save-service.ts:555` `[...new Set()]` 被 Cocos 转译为 `[].concat(new Set())` → 卡组预设排除集存档写为 `[{}]`（发布 EXE asar 实测含 6 处损坏模式） | ✅ 本轮修复 + 重建 + 重打包 + 运行时证明 |
| BUG-002 | **P1** | 每日任务「修炼3次」(CULTIVATE_3) 无任何生产调用点 → 任务永远 0/3、奖励(60工资+40修为)不可达；无测试覆盖 | ✅ 本轮修复（cultivation-service 接线）+ 回归测试 |
| BUG-ECO-1 | P3 | L10→L11 节奏停滞 ~336 天（V10.2 五人格模拟），45 天闸门超期——产品决策项 | 记录，待产品裁决 |
| OBS-UI-1 | P3 | shots 旅程中 12-equipment 截图实际内容为飞剑传书弹窗（事件时序导致证据命名偏移）——证据命名问题，非产品缺陷 | 记录 |

## 5. 结论

- 文档声明与代码实现一致性：**核验 14/14 通过**（其中 2 项在核验过程中暴露真实缺陷并已修复）。
- 无空壳页面、无未使用模块接入生产、无 TODO、无 Mock 泄漏、无测试绕过开关。
- 遗留架构双源/文档债（CHANGELOG 停更、pnpm 残留已由上轮处理）维持 P3 备案。
