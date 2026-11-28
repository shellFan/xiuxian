# SAVE_DATA_SECURITY_REPORT — 存档安全与数据一致性（FINAL QA，最高优先级）

- 基线 HEAD `951ac42` · 所有破坏性测试均通过**测试内临时 MemoryStorageAdapter / 临时存档**进行，未触碰任何真实玩家存档
- 证据类型：自动化测试（188 文件全量 PASS 中的存档子集）+ 真实运行探针 + 代码核查

## 1. 自动化测试证据（本次全量回归内，全部 PASS）

| 测试 | 覆盖 | 结果 |
|---|---|---|
| `tests/release/save-stress.test.ts`（7/7） | 1000 次 save/load 循环一致性；主档损坏→备份恢复；**主+备份双损坏→fail-closed 抛 SaveLoadError + markFailClosed 写保护**；全新玩家（无键）→默认档；旧版本迁移；NaN/Infinity 消毒 | PASS |
| `tests/save/save-service.test.ts` | SaveService 主链（迁移/损坏拒绝/字段消毒） | PASS |
| `tests/facade/game-facade.test.ts`、`tests/phase4/*` | facade 级存档契约 | PASS |
| `tests/work/work-service.test.ts` | **save 失败事务回滚**：quota 异常后 player 状态逐字段回滚到 committed 快照，durable 层不变 | PASS |
| `tests/idle/*` + `tests/ad/*` | 离线结算幂等 / 广告频控历史持久化（损坏 JSON/非法条目丢弃） | PASS |

## 2. 代码核查（本次逐项）

| 检查点 | 结论 | 证据 |
|---|---|---|
| 保存原子化 | **桌面端：temp 写入 → md5 回读校验 → 备份旧档 → rename 原子替换**（storage.cjs Step1-4）；V2 逻辑层另有 写后回读 verify | desktop/storage.cjs:50-69、save-service-v2.ts |
| 半写入 | rename 原子替换语义下不存在半写入终态；写失败时 temp 被清理、原档不动 | 同上 |
| 旧数据覆盖新数据 | F01 fail-closed：损坏档拒绝加载 → markFailClosed 锁死全部写路径（close flush 也不可能碰坏档） | save-service.ts:43、save-service-v2.ts load() |
| 并发写入 | 单进程单写者模型（renderer 经 IPC `storage:save` 串行化）；Web 端 localStorage 单键 setItem | preload.cjs、storage-adapter.ts |
| lastIdleSettlementId 防重 | 结算前先写 settled 标记（§261），claim 按 settlementId 幂等；探针 W4 实测重复领取被拒 | v2 离线链 + ad-wiring-probe W3/W4 |
| 结算成功但存档未完成 | 结算先 markSettled 再入账，save 失败走 restorePlayer 回滚并抛错（不吞异常） | v2-settlement / work-service catch 路径 |
| 存档损坏后直接覆盖 | **禁止**：fail-closed + 写保护（本版新增契约，旧 fail-open 已修复入库 abca805） | save-service-v2.ts |
| 版本迁移 | migrate() 白名单重建（非法字段丢弃、缺失字段默认、saveVersion 上限校验）；新增字段（卡组预设/日报）已入白名单 | save-service.ts:109+ |
| 嵌套数据损坏 | workers 非法数据整档拒绝重置默认（GameContext 构造安全网）；dailyTasks/preset 记录级消毒 | game-context.ts:268-275、sanitizeDeckPresetExcludesRecord |
| 大量数据存档 | 1000 循环压力测试 + 90 天日报历史截断 + 24h/200 条广告频控历史上限 | save-stress / v2-settlement / rewarded-ad-service |

## 3. 真实运行证据

- deep-gameplay-probe **J6-save-consistency PASS**（HEAD 新构建）：31 关/59 灵石/2 队员保存→重载→完全一致。
- ad-wiring-probe W3/W4（上会话 + 本轮复核）：双倍领取→重复拒绝；取消→不发放→简报重建→普通领取。
- EXE boot（本报告同批）：升级/装备/领任务四类真实操作后状态文件与存档一致（run.json PASS）。

## 4. 残余风险（如实）

1. localStorage（Web/H5）原子性依赖浏览器实现，无法像桌面端一样做 rename 原子替换——H5 端以 V2 verify + fail-closed 兜底（浏览器崩溃窗口期理论上有半写风险，概率极低，与 V10 QA 结论一致）。
2. 存档注入类测试（手工改档攻击面）由 migrate 白名单覆盖（非白名单字段丢弃、越界值重置），未做专门的 fuzz 套件——已列入 SECURITY_QA 观察项。

## 5. 结论

存档安全关键测试 **100% PASS**：无 P0/P1 存档问题。
