# SAVE_DATA_SECURITY_REPORT — 存档安全与数据一致性（QA-R2 独立终验）

最高优先级专项。测试全部使用**隔离临时存档**（MemoryStorageAdapter / mkdtemp 临时目录），未触碰任何真实玩家存档。

## 1. QA-R2 独立攻击向量驱动（11/11 PASS，`tmp/qa-r2/save-security-driver.cjs`）

| # | 向量 | 结果 |
|---|---|---|
| T1 | 200 连续保存/读取循环零漂移 | ✅ salary/cult/workers/careerLevel 全等 |
| T2 | 生产档损坏（'game-save' 塞垃圾）→ **fail-closed 抛 SaveLoadError，不静默回新档** | ✅ F01 契约 |
| T3 | 损坏后 bootstrap `markFailClosed()` 写保护 → 后续 setItem 被拒、损坏字节原样保留 | ✅ |
| T3b | 桌面文件层：temp→validate(md5)→replace→backup 原子写 + 主档损坏**备份恢复** + 双损坏抛 LOAD_FAILED | ✅（隔离临时目录实测） |
| T4 | 全新玩家无档 → 默认档（careerLevel=1） | ✅ |
| T5 | 缺失字段（删 6 个字段模拟旧档）→ migrate 白名单补全 | ✅ |
| T6 | 非法字段（salary=字符串/修为=-99999/灵石溢出/职级=1e9）→ 清洗钳制 | ✅ 职级钳回 [1,20] |
| T7 | `__proto__`/constructor 原型污染注入 → **Object.prototype 无污染**、职级不被劫持 | ✅ |
| T8 | 大存档（1 万装备 + 2 万图鉴）→ 加载 4ms | ✅ |
| T9 | lastIdleSettlementId 防重 | ✅（见 F22/R09 强化版） |
| T10 | 负数资源注入（灵石/工资）→ 钳制 ≥0 | ✅ |

## 2. 项目自带存档套件（本轮全量回归内 PASS）

- `tests/save/save-service.test.ts`（v15 迁移/白名单）
- `tests/save/save-compat-e2e.test.ts`（损坏 JSON fail-closed 不覆盖原文件、字段类型错误不启动死循环、职级 999 钳回）
- `tests/save/save-regression-lock.test.ts`（wageMultiplier 持久化回归、职级越界回归）
- `tests/release/save-stress.test.ts`（**1000 循环** + SaveServiceV2 备份恢复 + 双损坏 fail-closed + NaN/Infinity 防护）
- `tests/offline/offline-exactly-once.test.ts` 等 6 文件（重复结算/边界/断点续玩）

## 3. 任务书 14 项专项对照

| 任务书测试项 | 证据 |
|---|---|
| 正常保存/读取 | T1 + F20 往返 |
| 连续保存/读取 | T1(200) + save-stress(1000) + R16(50存+10重载) |
| 退出重进 | harness J6 一致性 + 18-restart |
| 异常中断 | T2/T3（fail-closed）+ T3b（文件层备份恢复）+ R19 |
| 版本迁移 | save-service migrate（v15 链）+ save-compat-e2e |
| 缺失字段 | T5 |
| 非法字段 | T6 |
| 损坏 JSON | T2/T3/T3b |
| 嵌套数据损坏 | T7（原型污染）+ T5（嵌套对象清洗） |
| 重复结算 | T9/F22/R09 + offline-exactly-once |
| 旧版本存档兼容 | migrate 白名单 + save-compat-e2e |
| 大量数据存档 | T8 |
| 保存原子化 | T3b：temp→validate→replace→rename（桌面层）；Web 层 localStorage 单键（无事务性，由 fail-closed 兜底） |
| 半写入/旧覆盖新/并发写 | 文件层 rename 原子替换 + checksum 校验 + claimingSettlementId 重入锁（offline-reward-service） |

## 4. 本轮发现并修复的存档缺陷

**BUG-001（P1，已修复）**：`save-service.ts:555` 卡组预设排除集 `[...new Set(clean)]` 被 Cocos 转译为 `[].concat(new Set())` → 存档写入 `[{}]`（单测在 Node 环境通过、发布 bundle 才暴露——F02 门禁正是为此而设）。修复 + 重建 + 门禁 PASS + bundle 运行时证明（`{"1":["card_a","card_b","card_c"]}`）+ 回归点 F20。
**影响面澄清**：损坏域仅限 `cardDeckPresetExcludes` 字段（重载时被清洗为空数组，表现为该功能数据丢失），**不会**结构性损坏整份存档——按"重要系统数据丢失"定级 P1 而非 P0。

## 5. 结论

存档安全验收 **PASS**：fail-closed 契约、原子写+备份、防重、钳制、迁移、大档、原型污染防护全部实测通过；本轮发现的唯一存档缺陷 BUG-001 已修复并三层验证。
