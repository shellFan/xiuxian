# SECURITY_QA — 安全与异常审计（FINAL QA）

- 基线 HEAD `951ac42` · 方法：代码核查 + 自动化测试 + 探针实测；无联网渗透能力，外部攻击面按本地单机游戏口径评估

## 1. 输入与注入

| 项 | 结论 | 证据 |
|---|---|---|
| 存档注入 | migrate() 白名单重建：非白名单字段丢弃、类型/范围非法重置默认、saveVersion 上限校验、workers 非法整档拒绝 | save-service.ts:109+、game-context.ts:268 |
| 手工改档越界值 | 资源类字段经 sanitizeNumberRecord（负数/非整数剔除）；careerLevel 越界回退 1（启动崩溃防护） | sanitizeNumberRecord、game-context.ts:288 |
| 昵称等用户输入 | validateNickname（空/超 12 可见字符/非法字符拒绝）；昵称渲染经 escHtml | character-rules.ts:262 |
| AI NPC 聊天输入 | 用户消息不走 eval/innerHTML 拼接（textContent/DOM API），对话数据本地生成 | ui-overlay.js AI NPC 链 |
| HTML 注入 | 桌面 UI 全量 escHtml 转义（渲染器统一约定）；Cocos 侧 Label.setText 无 HTML 语义 | ui-overlay.js/ui-battle-card.js |

## 2. 数值与状态异常

| 项 | 结论 | 证据 |
|---|---|---|
| 资源负数 | addNonNegative floor 0；mind 钳制 [0, maxMind] | effect-service.ts:62-70 |
| 数值溢出 | 全部资源 delta 校验 Number.isSafeInteger，非法抛错（不回绕） | effect-service.ts:44-47 |
| 重复奖励 | 任务 claim 幂等（重复抛错）；离线结算 settlementId 防重；广告频控 session/日/间隔三重闸 | daily-task-service、ad-wiring 探针 |
| 重复请求 | 卡牌动作 lastActionId 幂等；广告 watching 单飞 + pendingCompleteTimer 取消清理（V10 QA P3 修复） | card-types.ts、rewarded-ad-service.ts |

## 3. 调试接口与测试开关

| 项 | 结论 | 证据 |
|---|---|---|
| DEV 面板 | Release 构建不开放（`?dev=1` 显式开启才渲染；packaged EXE 无 query 入口时显示"未开放"） | ui-overlay-v2.js:284-293 |
| 防调试 | DebugProtection 服务（isProduction 可配置）；facade clearSave 生产环境直接 throw | debug-protection.ts、game-facade.ts:1387 |
| 生产 Mock | MockRewardProvider 仅作默认 provider，平台装配时注入真实边界；RewardedAdService 显式标注 WEB V1 mock——**无 Mock 冒充真实广告**（真机验证 BLOCKED 如实声明） | game-context.ts:302 |

## 4. 敏感信息与日志

- 无 API key/密钥入库（`openai` 依赖存在于 package.json 但运行时未装配密钥——analytics 为 NoOpTransport，不上报）。
- 错误日志：process.stdout/stderr 仅本地；toast/errMsg 不含堆栈；manifest.jsonl 记录于 ai/reports（本地产物）。
- 本地存档含游戏进度数据，无个人敏感信息（昵称为用户自填，本地保存）。

## 5. 依赖

- 运行时依赖 4 个（ajv/dotenv/openai）+ Electron 28.3.3 + electron-packager。**未做联网 CVE 扫描**（环境无漏洞库访问）；观察项：Electron 28 已过官方支持窗口（支持滚动 3 个版本），本地单机、无远程攻击面、不渲染不可信远程内容（CDP 仅 127.0.0.1），实际风险低——建议下版本升级 Electron（列入 P3 优化清单，不在验收轮擅自升级）。

## 6. 结论

安全审计无 P0/P1；2 项 P3 观察项（Electron 版本新鲜度、存档注入 fuzz 套件缺位）记入 BUG_LIST。
