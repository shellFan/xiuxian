# MONETIZATION_QA — 广告与商业化验收（FINAL QA）

- 基线 HEAD `951ac42` · 本环境为**桌面/H5 运行时**：激励视频走 RewardProvider 边界（WEB V1 mock，显式标注），微信/抖音真实广告适配器代码在位但 `platform.wechat.json` 保持 `enabled:false`
- 核心口径：**Mock 结果不冒充真实广告测试**——下述全部结论针对 mock 边界内可验证的业务规则；真机验证如实标注 BLOCKED

## 1. 激励广告业务规则实测（ad-wiring-probe，HEAD 新构建，全阶段 PASS）

| 阶段 | 验证 | 结果 |
|---|---|---|
| W1 | 新档/无待领取 → 启动简报**不出现**广告按钮（fresh 玩家守卫） | PASS |
| W2 | 注入 2h 离线 → 简报出现「📺 看广告 ×2 领取」+ 预览数值 | PASS |
| W3 | 点广告 → 广告弹窗倒计时 → 完成 → **双倍发放**（灵石=预览×2） | PASS |
| W4a | 再次结算 → 点广告 → **中途取消 → 零发放**（灵石不变）→ 简报重建可正常领取 | PASS |
| W4b | 取消后普通领取正常（回落语义与 Cocos OFFLINE_REWARD 弹窗一致） | PASS |
| W5 | 旧 showOfflinePopup 桥保留（探针兼容） | PASS |

**任务书核心规则逐条对照**：
- 「未完成激励条件不得发放完整奖励」→ W4a 取消零发放 **PASS**；服务层 `claimOfflineDouble` 三重防重（isSettled/double 集合/in-flight）+ 回调后二次校验 + 失败事务回滚。
- 「广告不可用不能让游戏无法继续」→ 取消/失败一律回落普通领取（W4b **PASS**），无任何流程被广告阻塞。
- 「生产/测试环境隔离」→ 真实 adapter 关闭（enabled:false）、mock 显式标注、RewardProvider 为唯一边界（promotion retry/道心恢复同口径）。

## 2. 广告频控（IAA 频控持久化，本版新增）

- session 上限 / 日上限 / 最小间隔 / 取消冷却 / 失败冷却：15 项单测 PASS。
- **持久化**（本版新增）：历史跨重载保留（冷却/小时上限不因页面刷新重置）——`tests/ad/rewarded-ad-persistence.test.ts` 4 项 PASS；损坏 JSON/非法条目/过期条目全部丢弃不阻塞广告。
- 每日奖励位未启用（IAA-FREQUENCY-V1 的持久跨日规则为产品建议，未写服务——与文档一致，未虚报）。

## 3. 奖励位清单（RewardProvider 边界）

| 位 | 状态 | 验证 |
|---|---|---|
| OFFLINE_DOUBLE（离线×2） | 已接线（启动简报） | ad-wiring W1-W5 PASS |
| PROMOTION_RETRY（晋升重试） | 已接线（晋升失败页） | 单测 + 真机 BLOCKED |
| MIND_RECOVERY（道心恢复） | 已接线（低道心面板） | 单测 |
| EVENT_REROLL / WORK_BOOST / AUTO_MERGE / INSTANT_RECRUIT | 按设计未启用（类型层保留，无入口——合规"未实现则隐藏"） | facade/桌面 UI grep 零暴露 + 回归断言 |

## 4. 真机验证（BLOCKED，如实）

微信/抖音真机广告加载、播放、库存、真实回调时序**未验证**（环境无微信开发者工具/真机）。`wechat-reward-provider` 创建/展示失败路径静默回落 mock 的行为已由代码核查确认（上会话），真实广告行为不得宣称正式兼容。

## 5. 结论

Mock 边界内的广告业务规则（防重/取消不发放/回落/频控持久化）**全部 PASS**；真机广告验证 BLOCKED（环境缺失），不阻塞本次桌面/H5 验收结论，但列入发布前必做清单。
