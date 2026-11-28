# FUNCTIONAL_TEST_REPORT — 完整功能验收（QA-R2 独立终验）

- 方法：三层证据——① 188 文件全量自动化套件（真实编译代码）；② QA-R2 全系统功能驱动 **两轮共 43 项**（`tmp/qa-r2/functional-driver.cjs` 25 项 + `functional-driver-2.cjs` 18 项，真实 GameFacade+真实配置+真实存档服务，非 Mock）；③ 真实运行时 UI 驱动（Chrome/EXE CDP：boot-gate、18 屏旅程、广告接线探针、移动扫描）。

## 1. 全系统功能驱动结果（第一轮 25/25 PASS）

| # | 系统 | 验证内容 | 关键证据 |
|---|---|---|---|
| F1 | 主界面 | snapshot HUD 字段完整合法 | career=1 mind=100/100 workMode/spiritStones |
| F2 | 职场 | WORK 模式 tick 工资结算+余数沉淀 | 0→261.00；salaryRemainder=全精度分子（1560000000，设计口径"跨 tick/save 精确衔接"） |
| F3 | 摸鱼 | FISHING 模式修为/道心增益 | cult 0→218（工资×0.6/修为×1.1 生效） |
| F4 | 修仙 | cultivate 点击修炼+冷却 | 3 次点击（冷却等待）→ 修为增长 |
| F5 | 职场 | KPI 需求读取→绩效达标→canPromote 翻转 | reqs=WORK_SECONDS/CULTIVATION/TASK_DONE；nextExp=300→can1=true |
| F6 | 职场 | **Max Level 语义统一**：L20 封顶 canPromote=false | L20「天庭在编·首席修仙牛马」；晋升答辩 MAX_LEVEL 拒绝（矩阵 R01 实证） |
| F7 | 装备 | 穿戴→战力变化→卸下恢复（**属性真实参与战斗计算**） | powerScore 241→290→241（eq_weapon_1） |
| F8 | 装备 | 强化扣费+等级提升 | lv1→2，灵石 10000→9970（enhanceCost 30+1碎片） |
| F9 | NPC | 好感度 change→value/档位 | BOSS 0→25，NORMAL→FRIENDLY（5 档关系） |
| F10 | NPC | queryNpcBuffs 六项关系增益实时可见 | count=6（晋升答辩%/HR洞察%/Bug权重×等） |
| F11 | 社交 | 好友送礼+领回礼 | friends=10，gift=true，claim=5 灵石 |
| F12 | 任务 | 每日池 5 项+真实完成+领取+幂等+**修炼接线（BUG-002 修复验证）** | cultivate-3 3/3 completed；领取后 claimed=true；二次领取抛 already claimed |
| F13 | 随机事件 | V2 引擎 141 池：触发→分支→结算 | legacy_s0 → 2 choices → choose → mind 100→95 |
| F14 | 随机事件 | 职场池恰好 30、ID 唯一、6 分支+24 直效 | 与任务书 §5.8 要求一致 |
| F15 | 成就 | 成就配置+状态查询 | 129 configs（105 基础+v64/加班），status=LOCKED |
| F16 | 炼制 | craft.json 配方+职级门槛+消耗修为/灵石 | 职级门槛拒绝正确（artifact_lingpai） |
| F17 | 商店 | **以工资结算**扣款入包 | mat_lingcao 20 工资，salary 100000→99980 |
| F18 | 功法 | 30 功法目录+聚合+5 流派 | FISH/WORK/ADAPTIVE/SOCIAL/CULTIVATE |
| F19 | 卡牌 | 卡组 manifest+图鉴目录 | total=10（strike×5/block×4/java×1），catalog=207 |
| F20 | 卡牌 | **卡组预设保存→存档→重载保真（BUG-001 回归点）** | excl=["card_strike"] 重载后完全一致 |
| F21 | 宗门 | 4 宗门选择+modifiers 生效 | PRIVATE 民企宗 salaryMultiplier=1.15 |
| F22 | 离线 | 真实离线段→领取→**二次领取拒绝** | 9h 离线→28800s（8h 封顶）→工资 432→484→二次抛 already claimed |
| F23 | 广告 | canShow→showSync→**频控生效** | c1=true → show → c2=false |
| F24 | 日常 | 下班结算+日报 AI 总结成文 | aiSummary="今天主修「埋头工作」0.2 小时。入账：工资 1、修为 0…" |
| F25 | 晋升 | 渡劫答辩 start→submit→通过升级 | level 1→2 |

## 1b. 功能驱动第二轮（剩余已开发模块，18/18 PASS——落实"不遗漏已开发模块"）

| # | 系统 | 验证内容 | 关键证据 |
|---|---|---|---|
| G1 | 挑战 | 通天塔进入/退出 | {ok:true,floor:1} |
| G2 | 事故 | 事故检出+登记+恢复判定 | inc_id DETECTED；canRecover=false（时限未到，语义正确） |
| G3 | 加班 | 自愿加班 startVoluntary(1800,paid)→tick→finish | {source:VOLUNTARY,plannedSeconds:1800} |
| G4 | 信使 | 飞剑传书徽章/会话/待回复接口 | badge 结构完整（新手期空列表合法） |
| G5 | 教程 | skipTutorial | WELCOME→NONE，tutorialCompleted=true |
| G6 | 排行榜 | 榜单+玩家排名 | 31 entries，playerRank=25 |
| G7 | 项目 | 战斗推进→项目/决策接口 | decisions=4 |
| G8 | 周常 | 周目标生成 | 3 goals（wg_ontime…）带目标/奖励 |
| G9 | 日常 | 周末 4 选 1（非周末无入口=正确设计） | 周六检测→chooseWeekend(SECLUDED_CULTIVATE)→chosen |
| G10 | 养成 | 天赋选择 | HARD_WORKER 生效 |
| G11 | 养成 | takeRest 恢复**疲劳**（LEAVE 语义）+ 生活行为接口 | 5 项生活行为；道心恢复走摸鱼/生活行为（语义修正后核实） |
| G12 | 卡牌 | 事故→卡牌 Boss 战 run→10 回合推进 | 战斗视图完整（phase/turn/wave/player/enemies） |
| G13 | 日常 | 首页目标领取 | 3 goals，done=1 可领 |
| G14 | 职场 | 公司/宗门差异切换 | FOREIGN salaryMul=1.05（民企 1.15 对照） |
| G15 | 修仙 | 心魔状态 | devSetDemon(3) 可见 |
| G16 | 健壮性 | 内存态 NaN 受控抛出 + **存档链 mind 钳制**（save-service:130，生产不可达） | reload 后 mind=100 |
| G17 | 仲裁 | 事件先决→日报可结算（弹窗仲裁顺序） | canSettle=true |
| G18 | 职场 | offer 决策接口 | 无 offer 时受控拒绝 {ok:false} |

## 2. 任务书重点专项核验

| 任务书要求 | 实测 | 结论 |
|---|---|---|
| §5.2 空 KPI 要求是否错误判定完成 | 满级（L20）canPromote=false 且无 KPI 目标入池（daily pool gate）；Max Level 语义统一 | ✅ 无误判 |
| §5.5 装备属性真实参与最终属性 | F7 战力 241→290→241 往返验证 | ✅ 真实参与 |
| §5.6 NPC 好感度/关系等级/防重 | F9/F10；记忆卡 queryNpcCard（BOSS/stageName/disposition） | ✅ |
| §5.7 任务重复领取保护 | F12 二次领取抛错 | ✅ |
| §5.8 30 事件逐项 | F14（ID 唯一/分类/分支）+ content:check 引用/权重校验 PASS | ✅ |
| §5.9 成就重复领取保护 | claim 抛 already claimed（套件覆盖） | ✅ |
| 离线收益不重复结算 | F22 + R09 + 离线 exactly-once 套件 | ✅ |

## 3. 缺口与备注

- 每日任务 EVENT_3/KPI_COMPLETE/MERGE_5/PROMOTION_1 的进度接线各有生产调用点（career-event/kpi/merge/promotion service），CULTIVATE_3 曾缺失（BUG-002，已修复）。
- 商店货币为工资（非灵石）——设计口径，UI 有对应呈现；审计记录于 ECONOMY_AUDIT。
- 真实运行时 UI 层证据见 UI_VISUAL_QA.md / FULL_GAMEPLAY_REPORT.md。
