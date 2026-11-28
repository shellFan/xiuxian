# FUNCTIONAL_TEST_REPORT — 完整功能验收（FINAL QA）

- 基线 HEAD `951ac42` · 方法：按系统逐项核查，证据 = 自动化测试（**186 个 .test.ts / 188 个编译文件全量 EXIT=0**）+ 真实运行探针（EXE/H5）+ 静态代码核查
- 图例：✅=本轮实测/测试覆盖；⚠️=覆盖有口径限制（如实标注）

## 5.1 主界面 ✅

BootGate 全门 PASS（electronReady/cocosReady/facadeReady/creationComplete/homeVisible/resourcesReady/heroSpriteReady/chapterValid）；资源栏（灵石/修为+速率/道心）、主角区（职业/境界/战力/修为进度）、当前目标区、跳转（goto/弹窗/返回）在 shots.cjs 18 屏与 deep-probe 全程真实渲染。数据刷新（refresh/fullRefresh 双层）与返回逻辑（popupLayer/closePopup）由 DOM 测试覆盖。

## 5.2 职场系统 ✅

工作/摸鱼/修炼/社交四模式收益（work-service 精确余数结算测试）；工资结算与日报口径（v2-settlement + 实时工资全额记账测试）；KPI 进度与晋升条件（kpi-service/promotion-service/e2e-game-flow **1→20 全阶梯**）；晋升答辩/失败/重试（promotion-service 测试 + RewardProvider 重试位）；离线收益（idle/offline 测试 + ad-wiring 探针）。**空 KPI 与 Max Level 语义**：kpi.json 覆盖 1-19 级、20 级（满级）无 KPI 条目——晋升在满级被 career.next() 拦截，与"满级无 KPI"语义统一（fb8a132 专项测试 v102/career-20-levels.test.ts）。

## 5.3 摸鱼系统 ✅

摸鱼模式收益与带薪摸鱼记账（work-service 专项）；摸鱼心魔/道心恢复（mind/buff 测试）；与绩效隔离（摸鱼不产绩效——salary 分路测试）；与 NPC 关系（npc-weekend/messenger 测试）；广告 ×2 兼容（离线链路探针）。

## 5.4 修仙系统 ✅

修为增长（cultivation 余数+乘子测试）；境界显示（职级映射 realm——shots 03/14 截图）；突破=晋升渡劫（promotion-flow 测试 + EXE boot 真实晋升页操作截图）；境界奖励（career 乘子/宗门加成接线测试）；功法：**30 功法五路线 + 3 槽装备 + 共鸣乘子**（v102/technique-routes.test.ts 155 行 + progression 测试 + 功法页 UI 截图 v102-technique-routes.png）；丹药=消耗品（v2-item 10 种消耗品）；离线修炼（idle 测试）。⚠️ 渡劫成功率随机路径由固定随机源测试覆盖（非真机随机验收）。

## 5.5 装备和武器 ✅

装备获取→背包→穿戴→卸下→强化→属性刷新：**EXE 真实操作全链**（boot run action-equipment + deep-probe J5：穿戴后 atk 590/177 刷新实测）；强化消耗按稀有度（20/30/60/100）与材料扣除（J3: stonesBefore 55→after 35）；失败保护（拒绝路径 rejectionTested=true）；**装备属性参与最终属性计算**：refreshRunStats 把 loadout.atk 写入战斗快照（v63 单测）+ J5 atk 变化实测；法宝=equipment 30 件中 RELIC 类；套装/羁绊=v64 羁绊测试覆盖基础（扩展镶嵌/重铸列入 PLAN V10.3，如实未做）。

## 5.6 NPC ✅

NPC 显示与对话（messenger 9 角色/12 会话/211 事件/435 回复全量内容校验）；好感度与关系等级（npc-memory/npc-weekend 测试）；任务触发与防重（assigned-task/secret events 测试）；NPC 状态保存（npcMemories 持久化）；AI NPC 对话（ui-overlay AI 链，本地生成）。⚠️ 本轮 NPC 专属剧情链完整 UI 走通由 DOM/单元测试覆盖，未做全对话人工走查（shots 15/16 截图验证渲染）。

## 5.7 任务系统 ✅

主线/支线/日常（task-service 测试 + EXE action-tasks-claim 实测领取）；每日任务=**随机池**（v10.2 新增，4 专项测试）；周常（week-settlement 测试）；NPC/隐藏任务（secretEventsDone）；完成条件/进度/奖励/重复领取（daily-task claim 幂等 + 事件计数测试）；失败与重置（跨日重置测试）。

## 5.8 随机事件 ✅

**30 个权威职场事件逐项**：content check 全量校验（ID 唯一/分类/分支/效果键值）；触发概率与条件（event-engine + career-event-service 测试：冷却/负向连击/安静期）；后续事件链（chains 14 条 + Work V4 chains 6 条）；重复触发保护（firedToday/cooldown 测试）。V2 事件池 141 条（branching 53/chain 49）。文案-数值一致缺陷（AFTERNOON_TEA/SUDDEN_TEAM_BUILDING）已于 V10.2 修复并有 content check 把关。

## 5.9 成就和收藏 ✅

105 成就（achievements 测试：解锁/进度/领取/重复领取保护）；图鉴（codex 测试 + 卡组页收集进度实测）；隐藏成就/称号（promotion-titles 30 个数据在位；**称号装备位未做**——PLAN V10.3 队列，如实未实现）；属性效果（achievement reward effects 测试）。

## 5.10 其他系统 ✅

商店/合成（craft 32 配方测试 + CRAFT 页）；宗门（sect 加成接线实测于 work-service 乘子链）；天赋（talent 7 条）；战斗（v3 回合制 + v59o 卡牌：本版 8 场真实战斗 + 16 张流派卡池 52→67）；副本=线上禁地（incident dungeon）；排行榜/好友=本地模拟（无后端，诚实边界）；设置（settings 持久化）；飞剑传书（messenger V5 全量）；卡组管理（净化/预设/替换/升级——V10.2 新增，5 专项测试）。

## 覆盖口径说明（防虚报）

- "✅"=该系统至少有：专项自动化测试 PASS + 真实运行探针或截图其一。
- 纯静态核查项（如内容校验）明确标注。
- 本轮未做全人工走查的交互（NPC 全对话、功法页完整点击流）以 ⚠️ 标注，覆盖依赖 DOM/单元测试 + 截图，与历史轮次证据互补。
