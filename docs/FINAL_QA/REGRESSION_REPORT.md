# REGRESSION_REPORT — 回归测试（QA-R2 独立终验）

## 1. 全量自动化回归（两轮）

| 轮次 | 时机 | 结果 |
|---|---|---|
| R-1 | 验收开始（HEAD 951ac42 原始源码） | **188 测试文件全过，EXIT=0**，0 失败 / 0 跳过 |
| R-2 | BUG-001 + BUG-002 修复后（save-service / cultivation-service / daily 回归测试变更） | **188 测试文件全过，EXIT=0**（含新增 `testCultivateWiresCultivate3Progress`） |

- 编译：`tsc -p tsconfig.game.json` 两轮均 EXIT=0 零类型错误。
- 内容校验：`check-v2-content.cjs` PASS（27 材料/30 功法/30 装备/32 配方/42 局势/Overtime V3/V4/V5 跨池 ID verified）。
- 静态检查：`check-web-v1-scene.cjs` PASS；`check-web-v1-build.cjs` 修复后 PASS（manifest FRESH + overlay SHA match）。

## 2. 修复回归闭环

| 修复 | 关联回归 | 结果 |
|---|---|---|
| BUG-001（Set 展开转译） | 构建门禁 F02 扫描（常驻防回归）+ 驱动 F20 预设存档往返 + daily/save 套件 | ✅ 全过 |
| BUG-002（CULTIVATE_3 接线） | 新增单测 testCultivateWiresCultivate3Progress + daily/cultivation 套件 + 驱动 F12 | ✅ 全过 |

## 3. 行为回归矩阵（真实运行时 + 逻辑驱动）

- boot-gate：H5(Chrome) 与 EXE 修复版 8/8 全过 —— 启动行为与修复前一致。
- 全系统功能驱动 25/25（含修复点 F12/F20）—— 系统间联动无回归。
- 20 轮策略矩阵 20/20 —— 经济/存档/战斗行为无回归。
- 12 视口扫描 —— UI 适配无回归。
- 移动扫描目录证据重新生成（披露见 RESPONSIVE_QA §1）。

## 4. 断言完整性声明

- 未降低任何断言标准、未删除/跳过任何测试；`tests/daily/daily-task-service.test.ts` 的变更为**新增**回归用例。
- 契约演进说明：无（本轮未修改既有测试断言）。

## 5. 结论

核心回归 **PASS**：两轮 188×2 文件全绿 + 双修复闭环 + 行为矩阵无回归。
