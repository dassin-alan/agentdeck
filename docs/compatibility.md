# Compatibility and recovery · 兼容性与恢复

| Surface / 功能 | Supported input / 适用条件 | Check / 核对方法 |
| --- | --- | --- |
| Replay / 互动回放 | One local HTML file, JavaScript enabled / 允许脚本的本地 HTML | 80 s covered, 130 s total, 2/3 accepted / 首屏核对这三项 |
| Source build / 演示构建 | Node.js 24, Windows or Linux | `npm run demo` then `node demo/verify.cjs` |
| R14.5 host extensions / 宿主扩展 | Only the specified Windows 0.1.18 files / 仅限指定原版构建 | [Required hashes and preflight / 文件指纹与预检](windows.md) |
| Other builds, macOS, Linux host / 其他宿主 | No verified host support / 未验证 | Use the standalone replay / 仅使用独立回放 |

## Which file should I open? · 应该打开哪个文件？

Save **agentdeck-0.1.1.html** from the [release](https://github.com/dassin-alan/agentdeck/releases/tag/v0.1.1). Compare its SHA-256 with the value in SHA256SUMS using `Get-FileHash .\agentdeck-0.1.1.html` or `sha256sum agentdeck-0.1.1.html`. Open the saved file locally. No package installation or sign-in is needed.

下载 HTML 和校验清单，先比对文件指纹再用浏览器打开。若页面显示源码，检查文件是否被另存为文本。若数字为空，检查本地脚本是否被禁用。无需解除系统安全策略，可改看[演示视频](replay.mp4)。

## Did recovery run another task? · 恢复时会重新派工吗？

No. Choose **Simulate disconnect**, then **Check delivery**, then **Accept report**. The demo temporarily hides one receipt and restores it from the same synthetic record. It uses the extension’s timeline calculation. The connection loss is simulated in the viewer. No host, provider, message or remote task is involved.

选择「模拟断线」后，最后一项变为「待核对」，无法签收。点「核对送达状态」再签收。执行覆盖和累计工时不变。这是合成任务的回执演练，真实宿主的任务中心、检查点与故障恢复路径见[实现说明](architecture.md)。

## What if a check fails? · 预检失败怎么办？

Run `python agentdeck.py check $source` against a separate, unmodified copy before installing. Check both input file digests. Stop on a mismatch or an occupied destination. Do not replace a running installation. A previous isolated bundle can be disabled and restored using [the original destination](windows.md#disable-and-restore).

预检未通过时，先核对宿主版本、两个文件的完整指纹以及独立目标路径。不要在正在使用的安装目录里重试。恢复已停用的副本时沿用最初的目标路径，完成后再次校验。0.1.1 没有更改宿主适配代码。
