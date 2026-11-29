# H5/微信小游戏版「商业级」界面优化 + 玩法测试修复

## Context

用户要求：拉最新代码 → 优化 H5（微信小游戏版）界面 → 玩法测试 → 有问题直接改 → 达到商业版本质量。

**界面体系事实**（探索确认）：H5 版界面 = DOM Overlay 栈，位于 `desktop/`：
- 宿主 `ui-overlay.js`（4546 行：五屏导航+子页+弹窗队列 `#PopupLayer`/`dispatchNextModal`）
- 扩展模块 `ui-overlay-v2.js` / `ui-v59f-home.js` / `ui-merge-home.js` / `ui-battle-card.js` / `ui-game-feel.js`（经 `__V2UI__`/`__V59F__` 等桥接注入宿主工具）
- 样式 `ui-overlay.css`（2982 行）
- 由 `desktop/patch-html.cjs` 注入 Cocos 构建；业务数据全部经 `window.__GAME_FACADE__`（140+ query/命令方法），UI 层不建第二套状态

**测试基建事实**：Electron + `XIUXIAN_USER_DATA`（存档隔离，`desktop/main.cjs:48`）+ `--remote-debugging-port=9222` CDP 注入（facade 调用 + 真实 DOM 点击 + 截图）；全量测试 `npm test`（164 文件）；内容门禁 `npm run gameplay-v2:check`。

**已知待修清单**（历史报告 + 截图证据）：
- N.12 弹窗/导航三项：①弹窗模态阻断底部导航 ②弹窗流与战斗面板呈现仲裁冲突 ③长弹窗关闭按钮需滚动才可见（`.ux-popup` 无固定关闭入口）
- 截图可见硬伤：弹窗标题与稀有度徽章重叠、分类 chip「今日工作·日常」换行错位、「项目攻坚」页大面积空白、底部提示文字溢出裁切
- 2026-10-16 playtest 旧账待复验：合成材料不足按钮仍可点、购买/装备无成功反馈、宗门已选仍显示选择按钮、下班/加班状态矛盾等
- 战斗节奏观测（N.12：90–150s 未结束，需先定位是脚本问题还是真缺陷）

## 范围裁决（用户未答，按推荐默认）

- ✅ 界面硬化 + 视觉规范统一（保持现有深蓝+米黄风格，不重做设计 token）
- ✅ 玩法链路自动化测试 + 发现的问题直接修
- ✅ 战斗节奏问题：限时排查，确认真缺陷（停滞/死锁/回合不推进）才修数值，否则只记录
- ❌ 本轮不动：经济漏洞（离线 1.8 倍/周末发薪）、IAA 限频写入服务、内容安全 4 条文案、微信平台启用——记入 outOfScopeFindings 供下一轮裁决

## 执行步骤

### Phase 1 — 环境准备与基线
1. 记录 git HEAD/branch/status（AGENTS.md 要求），`git pull --ff-only` 拉最新（今天远端 fetch 可能仍超时，失败则报告并用本地 HEAD 继续）
2. 基线验证：`npm test`（全量 164 文件）+ `npm run gameplay-v2:check`；不绿先修编译/测试断裂再继续
3. 构建链：`npm run pc:build`（Cocos 3.8.4）→ `npm run pc:copy`（注入 overlay）
4. 起测试实例：`XIUXIAN_USER_DATA=<mkdtemp 临时目录>` + `electron . --remote-debugging-port=9222`（**绝不读写真实存档**）

### Phase 2 — 当前构建全量视觉审计
新写 `ai/work/playtest-commercial.cjs`（复用 ai/work/playtest*.cjs 的 CDP 模式）：逐 tab（首页/任务/项目/修仙/晋升/更多+子页）截图 + 可见文本 dump + console 错误收集；逐类弹窗（事件/周报/广告/离线/欢迎）强制触发截图。
产出：当前版本硬伤清单（旧账逐条判定"仍在/已修"）。

### Phase 3 — UI 硬伤修复（`desktop/ui-overlay*.js`、`ui-overlay.css` 为主）
1. **长弹窗固定关闭入口**：`.ux-popup` 增加统一 header（标题行右侧固定 ✕，不随内容滚动）；复用现有 `closePopup()`（ui-overlay.js:410）
2. **弹窗不阻断导航**：`.ux-modal-layer` 点击穿透策略——底部导航可点，点击导航自动关闭非强制弹窗再切页；强制选择类事件（含选项按钮未处理）保持模态
3. **弹窗流与战斗呈现仲裁**：战斗进行中挂起非关键弹窗（入队待战斗结束），战斗面板与 popup 互斥呈现
4. **弹窗标题与徽章重叠**、**分类 chip 换行**：CSS 修正（flex 布局/nowrap/层级）
5. **「项目攻坚」空页**：按 `docs/UI-IA.md` 信息架构补内容区（Build 选择入口卡+当前项目状态+空态规范），至少达到非空白可读
6. Phase 2 审计新发现的问题逐条修
7. UI 层修不了、确属 `assets/scripts/` 业务层问题的（如合成材料不足可点击、购买无反馈），改 facade/服务层后重跑 Cocos 构建

### Phase 4 — 视觉规范统一（CSS 为主）
- 统一按钮三态（primary/secondary/disabled + active 按压反馈）、弹窗规范（scrim 透明度、圆角、内边距、安全区 `env(safe-area-inset-*)` 复查）、底部导航选中态/徽章对齐、间距节奏一致性
- emoji 图标保留但统一尺寸/底色容器（无新美术资源，不做图替换）

### Phase 5 — 玩法链路自动化测试 + 修复
1. 扩展 `playtest-commercial.cjs` 为全链路：创建角色→跳过入职→任务开始/领取→合成盘合成→丹药/功法使用→修炼→事件处理→战斗出牌（`.ux-bc-card`/`[data-action="battleEndTurn"]`）→晋升检查→广告弹窗（Mock provider）→存档→重启→存档一致性
2. 战斗节奏：实测战斗时长；跑 `node tools/v59o-card-battle-sim.cjs` 对照；确认为停滞类缺陷则修（时间盒 1 小时），纯节奏感受只记录
3. 发现的问题按 Phase 3 同样规则修复，重跑脚本直到全链路绿

### Phase 6 — 全量回归
1. `npm test` + `npm run gameplay-v2:check` 全绿
2. 若改了 `assets/scripts/`：重跑 Cocos 构建 + `pc:copy`；否则仅 `pc:copy`
3. 重跑 `playtest-commercial.cjs`：全链路 PASS + 全 tab 截图无硬伤
4. 产出报告 `ai/reports/V61-COMMERCIAL-UI-PASS.md`（修复清单、截图、outOfScopeFindings）

## 关键文件

| 文件 | 动作 |
|---|---|
| `desktop/ui-overlay.js`（弹窗队列/导航/页面渲染） | 修 N.12 三项 + 硬伤 |
| `desktop/ui-overlay.css`（2982 行样式） | 固定关闭头/chip/按钮态/弹窗规范 |
| `desktop/ui-v59f-home.js` / `ui-overlay-v2.js` / `ui-merge-home.js` / `ui-battle-card.js` | 各自页面内硬伤 |
| `desktop/patch-html.cjs` | 仅当新增文件需注入 |
| `ai/work/playtest-commercial.cjs`（新建） | 视觉审计 + 全链路玩法测试 |
| `ai/reports/V61-COMMERCIAL-UI-PASS.md`（新建） | 验收报告 |
| `assets/scripts/**` | 仅当业务缺陷需要（触发重建） |

## 验收标准（商业版本口径）

1. `npm test` 164 文件全绿；`gameplay-v2:check` 通过
2. N.12 三项弹窗/导航问题全部消除（可用自动化断言：弹窗开启时点击底部导航能切换）
3. 全 tab + 全弹窗截图无文字溢出/重叠/空白页硬伤
4. 创建→任务→合成→修炼→事件→战斗→晋升→存档全链路自动化 PASS，0 console 错误
5. 全程使用隔离存档，真实存档零接触

## 安全与流程约束（AGENTS.md）

- `AI_AUTO_COMMIT=false`：不 commit、不 push，改动留在工作区
- 执行前记录 HEAD/branch/status；不做任何危险命令
- 游戏测试一律 `XIUXIAN_USER_DATA` 隔离存档