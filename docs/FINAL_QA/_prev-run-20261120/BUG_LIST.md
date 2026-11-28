# BUG_LIST — 缺陷清单（FINAL QA，2026-11-20，HEAD 951ac42）

**统计：P0 = 0 · P1 = 0 · P2 = 0 · P3 = 13 · BLOCKED（环境）= 5**

## P0（0）

无。

## P1（0）

无。

## P2（0）

无。（历史 P2：ZCode IAB webview 引擎启动卡死 DEF-003 为**环境特定**问题（仅 ZCode 内嵌 webview，桌面 EXE/H5 不受影响），保留环境级跟踪，不计入产品 P2——见 BLOCKED-5。）

## P3（13）

| 编号 | 模块 | 问题 | 证据/位置 | 修复建议 |
|---|---|---|---|---|
| BUG-ECO-1 | 经济/晋升 | 11-20 级长期停滞超 45 天闸门（高活跃 L10→L11 实测 336 天、低活跃 100 天、广告参与 60 天） | economy-sim 五画像（ECONOMY_AUDIT §1） | 产品决策：下调 10-19 级 KPI 出勤目标或加中段晋升奖励 |
| BUG-ECO-2 | 经济/广告 | 广告 ×2 价值集中在前中期（普通玩家 L10@120 天 vs 广告参与 L10@240 天） | 同上 | V12.0 增益位规划补齐 |
| BUG-UI-1 | QA 工具 | 11-card-result 结算静态帧连续多轮未被截图钩子捕获（功能本身实测正常） | shots 日志（09/10 捕获、11 缺失） | 奖励阶段截图钩子（v10-ultimate 复盘项） |
| BUG-UI-2 | QA 工具 | 17-daily-report 捕获与战斗事件弹窗时序重叠 | artifacts 截图 | shots 脚本先 dismiss 弹窗再截图 |
| BUG-UI-3 | 桌面 UI | 1280×720 主界面主角卡底部存在轻微视口边缘裁切（可滚动，不影响操作） | 03-cave-home.png 目检 | 主卡底部留白/压缩 |
| BUG-UI-4 | 资源 | 最大 PNG 2.76MB（加载 24ms 无实际卡顿） | perf-probe topSlow | 压缩/转 WebP |
| BUG-SEC-1 | 依赖 | Electron 28.3.3 已过官方支持窗口（本地单机、无远程攻击面，实际风险低） | package.json | 下版本升级 Electron（勿在本轮擅自升级） |
| BUG-SEC-2 | 测试 | 存档注入 fuzz 套件缺位（migrate 白名单已覆盖常规注入面） | SECURITY_QA §5 | 补 fuzz 用例 |
| BUG-ARCH-1 | 配置 | 3 个孤儿配置零引用（ui-theme.json/ui-mock-data.json/i18n zh-CN.json） | grep 零命中 | 接入或移除（产品决策） |
| BUG-ARCH-2 | 维护性 | 命格文案桌面/TS 双源 + animation-trigger-map 双源（漂移风险） | ui-overlay.js:3856 vs view-model.ts:84 | 收敛单源 |
| BUG-RESP-1 | 适配 | 任务书视口 393×852 / 412×915 未单独驱动（同断点组 390/414 已覆盖）；真机安全区无法验证 | mobile-sweep 5 视口 | 下轮补驱动；真机 BLOCKED |
| BUG-DESIGN-1 | 职业 | 点击伤害不随职业区分（4 职业 clickDamage 恒 10；队伍攻击已区分）——确认是否设计意图 | profession-compare-probe VERDICT | 策划确认；若需差异接入 profession 点击乘子 |
| BUG-TOOL-1 | QA 环境 | Electron-as-Node 下 pack 需 noAsar 包装器（.asar 写入被 fs 补丁拦截）；正式机系统 Node 不受影响 | BUILD_AND_STARTUP §3 事故记录 | 正式 CI 用系统 Node |

## BLOCKED（环境缺失，非缺陷）

| # | 项 | 阻塞原因 |
|---|---|---|
| B-1 | 微信/抖音激励视频真机验证 | 无开发者工具/真机；adapter enabled:false 保持 |
| B-2 | 抖音小游戏构建 | 420s 构建窗口超时（历史 D4） |
| B-3 | 微信主包 4MB 分包 | 需产品确认分包方案 |
| B-4 | BGM 真实音乐资源 | 无音频素材 |
| B-5 | ZCode IAB webview 启动卡死（DEF-003） | ZCode 环境内引擎加载问题，桌面/H5 不复现 |

## 已修复复核（历史缺陷在本轮的回归确认）

V10 QA 15 项缺陷、V10.1 9 项、V10.2 补全 15 项（含 fail-closed/任务池/频控持久化/卡组预设/Transform/日报 AI/向导自动前进/修为显示/命格文案）——本轮全部回归 PASS，详见 REGRESSION_REPORT。
