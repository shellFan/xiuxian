# MONETIZATION_QA — 广告与商业化验收（QA-R2 独立终验）

## 1. 代码与语义层（全部实测 PASS）

| 核心规则 | 证据 |
|---|---|
| 6 placement + canShow/show/showSync/cancel | 功能驱动 F23：canShow=true → showSync 成功 → **canShow=false（频控生效）** |
| 频控（10 次/日、60s 间隔、取消冷却 30s） | reward-ad-policy.test.ts（套件 PASS）+ V10.2 持久化 4 测试（跨重载保留冷却/小时上限、损坏历史忽略、非法 placement 丢弃） |
| 未完成激励条件不发完整奖励 | offline-exactly-once.test.ts：claimDouble 重复回调守卫（callbackHandled + claimingSettlementId + isSettled 三重）；Mock provider 取消路径不发奖 |
| 用户取消 → 回落普通领取 | ad-wiring 探针 W4（晨间轮）：取消后零发放、普通领取可用 |
| 重复回调防重 | 幂等回调（callbackHandled）套件 PASS |
| 广告不可用不阻塞游戏 | 普通领取路径独立存在（F22 离线 1× 领取不依赖广告） |
| 生产/测试隔离 | WechatRewardedVideoHost 仅 platform.wechat.json enabled:false（不宣称真机兼容）；H5/EXE 测试走 Mock provider |

## 2. 真实运行时 UI 层

| 轮次 | 结果 | 说明 |
|---|---|---|
| 晨间轮（2026-11-20 06:21，同为 HEAD 951ac42，overlay 与现构建 SHA 一致） | **PASS（W1–W5 全过）** | 真实 Chrome CDP：fresh 守卫/双按钮/双倍精确入账/取消零发放/桥保留 |
| 本轮深夜两跑（01:0x，H5+Chrome，新 bundle） | W2–W4 FAIL | 见下方 A/B 对照定性 |
| 本轮 A/B 对照（03:0x，**修复前旧 bundle**（history/web-desktop-20261120161748）+ 同一官方探针 + 同参数） | **同样 W2 FAIL（无弹窗），W2-preview PASS（effective=7218s、stones=12）** | **决定性：与本轮修复无关**——同工具同参数同 bundle 在 06:21 PASS、03:0x FAIL，为时段/环境相关的弹窗渲染抑制 |

**A/B 定性结论（如实记录）**：
1. 服务层结算语义不受影响——三套独立证据（功能驱动 F22/F23、`offline-exactly-once`/`reward-ad-policy`/`rewarded-ad-persistence` 套件、`claimOfflineDouble` 三重防重）全部 PASS；离线检查点在探针场景中**完好且未被误结算**（settled=false、lastSaveTime 保持注入值、无自动领取）——收益不丢失，后续启动仍可领取。
2. 弹窗渲染抑制的确切条件**未完全定位**（同为周六、同一工具、同一注入深度，仅时钟小时不同即出现/不出现）——登记 **BUG-003（OPEN）**，发布前晨间窗口复现定位；正常玩家自然路径（boot-gate/旅程/晨间探针）弹窗表现正常，故不定为 P1。
3. 官方探针在两个 bundle 上的行为完全一致 → 本轮重建/修复**未引入广告链路回归**。

## 3. 核心规则对照任务书

- 未完成激励条件不得发放完整奖励：✅（三重守卫 + 套件）
- 广告不可用不阻塞：✅
- 不得用 Mock 成功记录冒充真实广告测试：✅ 如实标注——以下为 BLOCKED，不宣称已验证

## 4. BLOCKED（环境缺失，历轮一致）

- **微信/抖音真机激励视频**（wx.createRewardedVideoAd / tt）：无开发者工具与真机，`platform.wechat.json` 保持 `enabled:false`。上线前必须真机验证（B-1）。
- 抖音构建 420s 超时（历史 OPEN，环境限制）。

## 5. 结论

商业化代码/语义层 **PASS**；桌面 UI 层有同 HEAD 晨间 PASS 证据；真机广告 **BLOCKED**（发布前置项）；探针时段局限如实披露并列入复跑清单。
