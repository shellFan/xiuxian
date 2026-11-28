# REGRESSION_REPORT — 回归测试（FINAL QA）

- 基线 HEAD `951ac42`（含过夜入库的 V10.2 全部改动 + 职级 20 级 + 功法路线 + 经济校准）
- 命令：`tsc -p tsconfig.game.json --outDir tests/.compiled --noEmit false && node tests/run-all.cjs`

## 1. 结果

| 项 | 数值 |
|---|---|
| 编译 | EXIT=0，零类型错误 |
| 测试文件 | **188 个全部执行，EXIT=0**（V10.1 收官时 180 → +8：每日池/广告频控持久化/卡组预设/Transform/日报 AI/20 级职级/功法路线等） |
| 失败 | 0 |
| 跳过 | 0（run-all 顺序强制执行，无 skip） |
| 内容校验 | CONTENT CHECK PASSED（141 事件/30 功法/30 装备/32 配方/105 成就/42 情境/30 称号 + 跨池 ID） |

## 2. 测试域覆盖（tests/ 47 个目录）

achievements / ad / board / buff / career / config / core / craft / cultivation / daily / debug / drag / economy / effects / events / facade / gameplay / idle / kpi / loop / merge / mind / office / offline / phase2-5 / platform / profession / promotion / recruitment / release / reward / save / scene / sect / talent / tutorial / ui / v2-v5.x / v59-v64 / v68 / v101 / v102 / v10-final(契约) / v10-qa / v10-ultimate / work —— 全域覆盖。

## 3. 真实运行回归（非单测口径）

| 探针 | 构建 | 结果 |
|---|---|---|
| deep-gameplay-probe（boot/29 关/8 场卡牌/升级/招募/装备/存档一致） | 本轮 fresh web build | **全阶段 PASS** |
| equip-reco-probe（推荐装备按钮/幂等/最优判定） | 同上 | PASS |
| ad-wiring-probe（离线×2 五阶段） | 同上 | PASS |
| tutorial-check-probe（引导可跳过+持久） | 同上 | PASS |
| profession-compare-probe（4 职业差异） | 同上 | PASS |
| EXE boot + 交互（升级/装备/领任务/晋升） | **fresh EXE（HEAD 重建）** | PASS |
| shots 18 屏旅程 + mobile-sweep 5 视口 | fresh EXE / fresh H5 | PASS |
| perf-probe（FPS/堆/加载） | fresh H5 | PASS |

## 4. 与上次验收的差异

- 无未解释的失败；无跳过用例；无断言放松（本轮零测试文件改动，纯验收）。
- 历史遗留修复项在本轮全部复核 PASS（fail-closed、任务池、频控持久化、命格文案、教程可关闭等）。
