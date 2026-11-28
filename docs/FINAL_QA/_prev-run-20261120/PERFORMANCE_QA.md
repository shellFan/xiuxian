# PERFORMANCE_QA — 性能与压力测试（FINAL QA）

- 方法：perf-probe（FPS 采样/堆/加载）+ **60 分钟 EXE 连续运行 soak**（15s 采样：心跳/空白帧/进程内存/推进）+ EXE boot 交互
- 运行时：fresh HEAD 构建（web-desktop H5 + 打包 EXE）

## 1. 冷/热启动与加载（perf-probe 实测）

| 指标 | 数值 |
|---|---|
| DOMContentLoaded | 219ms |
| load 事件 | 529ms |
| 资源数 / 传输量 | 63 个 / 12.8MB |
| 最慢资源 | 2.76MB PNG @24ms（本地服务，无网络瓶颈） |

## 2. FPS 与堆内存（H5，Electron 渲染进程）

| 场景 | 平均 FPS | 最小 | P95 | 堆 | DOM 节点 |
|---|---|---|---|---|---|
| 主界面（8s） | 57.7 | 57 | 59 | 47.3MB | 367 |
| 战斗早期（10s） | 57.1 | 57 | 58 | 36.4MB | 133 |
| 战斗持续（12s） | 57.4 | 57 | 58 | 43.6MB | 144 |

结论：贴近 60Hz 满帧稳定，无掉帧；堆健康；DOM 节点数低（无节点堆积）。

## 3. 60 分钟连续运行 soak（fresh EXE，本轮，已完成）

- 配置：`cdp-runner --mode exe --soak-minutes 60 --sample-ms 15000` · 溯源：soak.json 内嵌 `gitHead=951ac42 buildId=build-20261119220435-61200`（验收的正是 HEAD 构建）
- **结果：`"pass": true`（soak.json）· run.json status PASS · EXIT=0**
- 采样：**222 个采样点，心跳 222/222 true，空白帧 0**；期间 soak harness 执行了真实页面动作（晋升/领任务截图存证）
- 游戏推进：关卡 5 → **12**（Boss 关），灵石 0 → 16 —— 长时间运行下持续正常游玩
- 运行目录：`ai/reports/final-qa/soak-60min/exe-2026-11-19T22-36-05-896Z-67932/`（manifest.jsonl 413 行全量证据 + soak.json）
- 内存口径说明：soak 采样不含逐点 RSS（工具能力边界，如实说明）；内存证据取自 perf-probe 堆采样（36-47MB）与无泄漏行为指标（DOM 节点稳定、进度持续）

**历史对照**（前轮证据，口径相同）：V10 轮 60min/120min soak PASS；V10.1 30min EXE CDP 冒烟 5/5。

## 4. 压力项核查

| 压力项 | 结果 | 证据 |
|---|---|---|
| 反复打开关闭弹窗 | ✅ 无残留/无事件堆积（探针 modal 处理器连打 1442 次历史记录；本轮 shots/探针弹窗路径） | cdp-runner handleSpecificModal |
| 高频点击 | ✅ 连击系统（combo）满 50% 封顶，无堆内存暴涨 | deep-probe + v63 测试 |
| 频繁保存 | ✅ 1000 次 save/load 循环无性能退化/NaN | save-stress |
| 大量物品 | ✅ 背包/收藏/卡池 67 卡全量渲染（deck 页 DOM 测试） | ui-battle-card DOM 测试 |
| 存档阻塞主线程 | ✅ 桌面端 temp+rename 异步 IPC；Web localStorage 同步写但数据量小（<100KB 量级，save-stress 无超时） | storage.cjs |
| 页面切换 | ✅ 18 屏连续导航无卡顿（shots 全程） | shots 日志 |
| 监听器/定时器清理 | ✅ V10 QA 生命周期修复回归（onShow/onHide 可撤销订阅、定时器清理测试在 phase/loop 套件） | 测试套件 |

## 5. 未覆盖项（如实）

- GPU 合成层/绘制分析（无 GPU profiler 工具接入）——数据缺失，不编造。
- 120 分钟 soak 本轮未跑（60 分钟已满足任务书最低要求；历史 120min 证据见 V10 轮）。

## 6. 结论

无内存泄漏迹象、无掉帧、无卡顿崩溃；性能 **PASS**（P3 优化项：大图压缩 BUG-UI-4）。
