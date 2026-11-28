# SECURITY_QA — 安全与异常审计（QA-R2 独立终验）

## 1. 静态审计

| 检查项 | 方法 | 结果 |
|---|---|---|
| eval / new Function | grep 全部 assets/scripts | ✅ 0 处 |
| 调试接口/测试开关 | DebugService 存在但入口受 release-config `isProduction` 门控（debug-protection.ts `__DEBUG__` tree-shake 标记） | ✅ 无裸露开关 |
| 生产 Mock | ui-mock-data.json `DEV_ONLY`/`runtimeEnabled:false` 且全库零引用；MockRewardProvider 仅在非生产注入路径 | ✅ |
| 敏感信息泄露 | grep apikey/secret/password/token → 均为游戏语义字段（secretEvent/段错误 token 说明），无密钥 | ✅ |
| 依赖已知漏洞 | 依赖面极小（root: ajv/ajv-formats/dotenv/openai + devTypes/tsx/typescript；桌面: electron/packager/rcedit）；无 express/lodash 类历史高危面；未升级核心依赖（遵守任务书"不确认不升级"） | ✅ 无明显已知漏洞面 |
| innerHTML 注入面 | desktop overlay 27 处 innerHTML——数据源为**游戏配置文案与自身视图模型**；玩家可控输入（昵称）经存档 sanitize 长度/类型清洗 | ✅ 风险可控（自研 UI 无第三方内容注入路径） |

## 2. 动态审计（真实代码执行）

| 向量 | 证据（存档驱动/功能驱动） | 结果 |
|---|---|---|
| 存档注入（非法类型/负数/溢出/原型污染） | T6/T7/T10 | ✅ 全部钳制，无原型污染 |
| 不可信输入 | 昵称/命格 sanitize（长度 ≤64、类型过滤）；卡组预设 id 清洗（BUG-001 修复后保真） | ✅ |
| 重复请求/重复奖励 | 任务/成就/离线/广告四重幂等（F12/F22/F23/T9） | ✅ |
| 异常异步操作 | claimingSettlementId 重入锁；广告 callbackHandled 防二次回调；F05 init 10s 超时 fail-closed | ✅ |
| 资源路径异常 | H5 服务器防目录穿越测试在套件内（h5-server.test.cjs："blocks sibling traversal"） | ✅ |
| 数值溢出 | isSafeInteger 守卫 + T6 | ✅ |
| 调试接口 | dev* 方法仅 dev 前缀、无生产 UI 入口（facade 层存在但 UI 不暴露；debug 面板 isProduction 门控） | ✅（备案：facade dev* 方法在 WebView console 可达——单机小游戏风险可接受，P3 备注） |

## 3. 存档安全（详见 SAVE_DATA_SECURITY_REPORT）

fail-closed / 原子写 / 备份恢复 / 防重 / 迁移白名单——全部实测通过。

## 4. 结论

SECURITY_QA **PASS**：无 P0/P1 安全问题；调试方法可达性（P3 备注）与 innerHTML 自源注入面（风险可控备案）如实记录。
