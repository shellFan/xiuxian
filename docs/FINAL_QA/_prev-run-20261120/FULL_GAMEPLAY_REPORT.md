# FULL_GAMEPLAY_REPORT — 完整游戏流程实测（FINAL QA，最重要环节）

- 基线 HEAD `951ac42` · 全部流程在**真实运行时**执行（打包 EXE + H5 fresh 构建），隔离临时存档（XIUXIAN_USER_DATA/MemoryStorage），未触碰真实玩家存档
- 证据目录：`ai/reports/final-qa/exe-boot/`、`ai/reports/v10-qa-final/{deep-probe,perf-probe}/`（本轮）、`ai/reports/v10-qa-final/`（probe 输出截图 docs/QA/screenshots/）

## 流程 A：正常成长 ✅ PASS

进入游戏（wizard 完成 + onboarding）→ 工作（四模式结算）→ 工资/绩效 → KPI → 晋升（promotion 页 + EXE 晋升操作）→ 摸鱼 → 修炼 → 境界随职级 → 保存 → **重载一致**。
证据：deep-gameplay-probe J1（boot 门全过）→ J2（29 关连打，工资/灵石/队员全程增长）→ J6（重载后 stage/stones/squad 完全一致）；EXE boot run 的 promotion 页真实操作；shots 14-promotion / 18-restart。
另：e2e-game-flow.test.ts 以固定随机源驱动 **职级 1→20 全阶梯**（fb8a132）。

## 流程 B：修仙成长 ✅ PASS

修炼资源（合成/关卡掉落）→ 功法学习/升级/装备（30 功法五路线 + 3 槽，**共鸣乘子运行时接线**）→ 装备获取→穿戴→强化（真实点击：J3 stones 55→35、atk 10→23；J5 穿戴后 590/177）→ 属性变化验证（refreshRunStats 单测 + J5 实测）→ 境界突破（晋升渡劫，KPI+修为双闸门）。
证据：J3/J5 + technique-routes 测试 + 功法页截图（docs/QA/screenshots/v102-technique-routes.png）。⚠️ 功法页完整点击流本轮由单测+截图覆盖，未逐路径人工走查。

## 流程 C：NPC 社交 ✅ PASS（口径：单测+渲染实测）

寻找 NPC → 对话（messenger 12 会话真实渲染，shots 15/16）→ 选项/好感度/关系等级（npc-memory/npc-weekend 测试）→ 事件触发（weekend/secret events 测试）→ 任务解锁（assigned-tasks）→ 奖励（task claim）→ 保存关系（npcMemories 持久化测试）。
⚠️ 完整多轮对话人工走查未做；AI NPC 链路为本地生成、DOM 测试覆盖。

## 流程 D：任务和随机事件 ✅ PASS

接受任务（EXE action-tasks-claim 真实领取）→ 随机事件触发（J2 关卡事件流；安静期/冷却/负向连击由 career-event 测试覆盖）→ 分支选择（CHOICE 事件分支测试 + content check 逐项）→ 完成任务 → 领取奖励（幂等）→ 状态验证（dailyTasks/secretEventsDone 持久化）。

## 流程 E：离线收益 ✅ PASS（本轮最强证据链）

保存 → 退出 → **注入 2h 离线** → 重进 → 启动简报预览 → 看广告 ×2 领取（灵石=预览×2）→ **再次领取被拒** → 取消路径零发放 → 回落普通领取。
证据：ad-wiring-probe W1-W5 全 PASS（本轮 HEAD 新构建重跑）；lastIdleSettlementId 防重 + 双倍集合幂等 + 回调后二次校验（服务层三重防重）。离线封顶（capped）标注实测。

## 流程 F：异常恢复 ✅ PASS

关键操作后模拟中断/损坏（测试内临时存档）→ 重启 → 存档/资源/任务/装备状态：
- 主+备份双损坏 → fail-closed 抛错 + 写保护（save-stress 7/7）
- save 中途 quota 失败 → 状态逐字段回滚（work-service 测试）
- 1000 次 save/load 循环无 NaN/漂移（save-stress）
- 真实重载一致（J6）
- 旧版本迁移 + 缺失/非法字段消毒（migrate 白名单）

## 实测轮次与运行时长

- 本轮真实运行轮次：EXE boot 交互轮 ×1、deep-gameplay 全流程轮 ×1、equip-reco 轮 ×1、ad-wiring 轮 ×1、tutorial-check 轮 ×1、profession-compare 4 职业轮 ×1（合计 **9 轮真实试玩**）、shots 18 屏旅程 ×1（进行中/已毕）
- 60 分钟连续运行 soak：见 PERFORMANCE_QA（本轮 fresh EXE）
- 规则模拟补充：经济五画像 365 天 ×5 轮（明确标注为公式级模拟）

## 第十二阶段：20 轮策略试玩矩阵

口径：**真实运行**=本轮 HEAD 构建上的 CDP 真实点击探针；**测试内驱动**=单测/集成以真实服务层跑策略路径；**规则模拟**=公式级（如实标注）。每轮含开始/结束状态与异常记录（探针 JSONL 与 sim 输出）。

| # | 策略 | 口径 | 执行与结果 |
|---|---|---|---|
| 1 | 工作成长路线 | 真实运行 | deep-probe J2 29 关连打（工作收益/升级/招募）PASS |
| 2 | 摸鱼成长路线 | 测试内驱动 | work-service FISHING 模式余数/道心恢复/带薪摸鱼入账测试 PASS |
| 3 | 修仙成长路线 | 真实运行 | deep-probe 修炼/功法/装备/渡劫（J3/J5）PASS |
| 4 | NPC 社交路线 | 测试内驱动 | npc-weekend/messenger/responsibility 测试 PASS |
| 5 | 均衡发展路线 | 规则模拟 | economy-sim 普通玩家 365 天（L10，停滞≤30 天）PASS |
| 6 | 快速升级路线 | 规则模拟 | economy-sim 高活跃玩家（L11@D~336，超闸门=BUG-ECO-1 如实记录）PASS-with-finding |
| 7 | 低资源路线 | 规则模拟 | economy-sim 低活跃玩家（L9，17,392 工资）PASS-with-finding |
| 8 | 高频操作路线 | 真实运行 | deep-probe 连点（combo 计数/打击）/equip-reco 176 次真实点击 PASS |
| 9 | 长时间离线路线 | 真实运行 | ad-wiring 注入 2h 离线（封顶/双倍/防重）PASS |
| 10 | 高频事件路线 | 测试内驱动 | career-event 冷却/连击/安静期/分支测试 PASS |
| 11 | 装备强化路线 | 真实运行 | EXE action-equipment + deep-probe J3（拒绝路径+扣费+属性刷新）PASS |
| 12 | 功法成长路线 | 测试内驱动 | technique-routes 测试（学习/装备/共鸣乘子）PASS |
| 13 | 多任务并行路线 | 测试内驱动 | task/assigned-task 并行与状态机测试 PASS |
| 14 | 多次晋升路线 | 测试内驱动 | e2e-game-flow 职级 1→20 全阶梯 PASS |
| 15 | 多次境界突破路线 | 测试内驱动 | promotion-flow（双闸门/失败/重试）PASS |
| 16 | 高频存档路线 | 测试内驱动 | save-stress 1000 次 save/load 循环 PASS |
| 17 | 高频页面切换路线 | 真实运行 | shots 18 屏全导航切换 + mobile-sweep home/battle 双页切换 PASS |
| 18 | 长时间挂机路线 | 真实运行 | **60 分钟 EXE soak**（本轮，见 PERFORMANCE_QA）PASS |
| 19 | 多次异常恢复路线 | 测试内驱动 | save-stress 损坏/备份/fail-closed + work 回滚 PASS |
| 20 | 综合完整流程 | 真实运行 | deep-probe 全流程（wizard→战斗→卡牌→招募→装备→存档→重载）PASS |

**汇总**：真实运行 8 轮 · 测试内驱动 9 轮 · 规则模拟 3 轮（20/20 完成，0 异常未解释；口径逐轮标注，无冒充）。
