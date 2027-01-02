# AgentDeck

[运行 15 组故障实验与六仓库本地流程](docs/lab.md)。离线面板支持逐事件回放与调度策略对比。

[在线体验](https://dassin-alan.github.io/agentdeck/#zh) · [下载单文件 HTML](https://github.com/dassin-alan/agentdeck/releases/download/v0.1.1/agentdeck-0.1.1.html) · [兼容性与常见问题](docs/compatibility.md) · [构建与校验](https://github.com/dassin-alan/agentdeck/actions/workflows/verify.yml)

[English](README.md) · [10 秒演示](docs/replay.mp4) · [Windows 安装与恢复](docs/windows.md) · [实现说明](docs/architecture.md)

**适用于 T3 Code 的非官方扩展。** 本项目独立维护，与 T3 Tools, Inc. 无隶属、背书或维护关系。

主任务结束后，子任务报告可能仍在等待签收。AgentDeck 把执行时段、送达和签收放在同一条时间线上。仓库保留 R14.5 的任务分组、额度、恢复和检查点等功能源码。

![离线演示，130 秒累计工作覆盖 80 秒，另有一份报告待签收](docs/timeline.zh-CN.png)

*图中是合成任务的独立演示页，调用扩展的时间线计算代码。安装后的工作台使用原有中文界面。*

## 执行完毕和签收之间发生了什么？

使用 Python 3.10+ 运行 `python -B runtime/replay.py ../ledger-demo`，选择尚不存在的输出目录。打开其中的 index.html，拖动事件滑块。第 4 个时刻租约过期，第 5 个时刻开始重试。报告送达后，依赖任务仍需等待签收。第 11 个时刻还有一份报告待确认。

[运行机制与边界](docs/runtime.md) · [调度源码](runtime/ledger.py)。这是使用 SQLite 和模拟执行端的离线实验，不连接真实账户，也不改动正在运行的 T3 Code。

## 先体验时间线

在仓库根目录使用 Node.js 24 执行

```sh
node demo/build.cjs
```

直接打开生成的 `dist/index.html`，点右上角的 **中文**。不需要安装依赖、连接服务器或登录账号。

1. 将测试开始时间调到 60 秒。审查用时 60 秒，测试用时 40 秒，写报告用时 30 秒，顺序执行共 130 秒。
2. 把开始时间调回 10 秒。此时有 50 秒重叠，执行覆盖变为 80 秒，累计工时仍为 130 秒。
3. 点击「签收报告」。签收数从 2/3 变为 3/3，执行用时保持不变。

4. 撤销签收，模拟断线并核对送达记录。待签收的报告会重新出现，不会重复执行任务。可下载上方 HTML 直接体验，无需 Node.js。

这些时长是演示输入，不能用于评价模型速度。

## 本地构建

**0.1.1 只适配一个特定的 Windows 版 T3 Code 0.1.18 原始构建。** 需要自行提供原版文件和配套的 Electron 程序。请先读[兼容条件和操作步骤](docs/windows.md)。其他版本仍可使用上面的离线演示。

安装器只在新目录生成独立服务。仓库不附带宿主程序、真实账号配置、历史备份或会话数据。启动器把子进程的资料目录与现有应用分开，只监听本机回环地址。为避免继承登录环境，部分外部提供商工具可能不可用。

| 功能 | 扩展 ID | 用途 |
| --- | --- | --- |
| 任务中心 | `tasks`、`work`、`done` | 复盘运行过程，筛选进行中任务，整理已完成任务 |
| 用量 | `quota`、`refresh`、`stats` | 查看额度、刷新状态和用量估算 |
| 执行 | `router`、`recovery`、`worker` | 选择可用账号，处理任务中断，防止重复派工 |
| 偏好 | `prism`、`agy` | 调节推理档位，同步支持的设置 |
| 项目历史 | `checkpoint` | 查看项目检查点 |

## 验证

准备 Python 3.13、Node.js 24 和 npm。在 Git 工作区根目录执行

```sh
npm ci --ignore-scripts
python -m unittest discover -s tests -v
npm test
npm run demo
node demo/verify.cjs
python tools/check_public.py
```

[自动检查](.github/workflows/verify.yml)在 Windows 和 Linux 使用临时文件、合成任务、真实 Node 子进程和内存 DOM。[宿主验证](docs/windows.md#verify-the-bundle)另需匹配的原版文件。以上检查不证明真实账号切换、计费、模型执行或桌面交互已经验收。

[安全说明](SECURITY.md) · [版本记录](CHANGELOG.md) · [MIT 许可](LICENSE) · [上游声明](THIRD_PARTY_NOTICES.md)

## 回放故障

运行 `python -m runtime.process ../fault-lab`，打开生成的 index.html，可逐步查看十五种故障、依赖等待、执行区间与签收状态。支持导入本地分析流程的一份 events.json。忙碌比例按已出现的执行端计算，最长路径累计尝试耗时。导入只预览记录，不能代替产物核验。
