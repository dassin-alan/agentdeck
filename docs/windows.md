# Windows setup / Windows 安装与恢复

AgentDeck is an independent, unofficial extension suite. T3 Tools, Inc. does not maintain or endorse it. Use a trusted, unmodified **Windows 0.1.18** distribution. No downloads, in-place patches or automatic updates are part of setup.

**只适配以下原版文件。** 已经修改过的安装、其他版本及只有同名文件的目录都会被拒绝。请保留现有应用和资料。如果没有匹配的原版，直接体验[离线演示](../README.zh-CN.md)。

| Input | SHA-256 |
| --- | --- |
| `resources/server.asar` | `3697f07bf1ca9a472b25a7cb06ad0aece6e52272be7f0273555dcb5a0b5fd3ef` |
| `T3 Code (Beta).exe` | `9ddc9f4131ede8045868d3e3741e9d4039fbe894c7219f7ea5468bd6e1f03233` |

Keep the executable with its original DLLs and resources. The [native file manifest](../manager/base.json) identifies required files under `resources/server.asar.unpacked`. Keep the distribution, output and any profile outside the checkout. The host itself remains under its original terms.

## Build a separate bundle

Use PowerShell from this repository with Python 3.13 and Node.js 24 on PATH. Replace the two example paths. The output parent must exist. The destination and its `.profile` and `.disabled` siblings must be unused. Stop after any nonzero exit code.

修改前两行示例路径。原版只读，目标放在应用目录和源码目录之外。目标的父目录须存在。任何一条命令报错就停下核对，避免使用已有目录。

```powershell
$stock = 'D:\Apps\Stock-0.1.18'
$out = 'D:\Lab\AgentDeck-01'
$source = Join-Path $stock 'resources\server.asar'
$electron = Join-Path $stock 'T3 Code (Beta).exe'
python agentdeck.py check $source
python agentdeck.py install $source $out
```

## Verify the bundle

```powershell
python agentdeck.py verify $out
npm.cmd ci --ignore-scripts
python tools/test_host.py $out
python agentdeck.py smoke $out --electron $electron
```

The host suite runs 33 groups against a disposable copy of extracted modules with synthetic inputs. The smoke test starts the supplied executable in Node mode, with a temporary home and browser opening disabled. It checks the index, five client assets and two unauthenticated requests, then stops its own server. The expected server archive digest is `f99ad6e324750a57b2c859d0914818f7c4963f184759a0a7a78f298b5a601355`.

这四步分别校验本地文件、准备测试依赖、运行 33 组扩展测试、在临时资料目录启动服务并验证网页和访问限制。冒烟测试不登录，不打开浏览器。

## Start and stop

```powershell
python agentdeck.py serve $out --electron $electron
```

The command runs in the foreground, binds only to 127.0.0.1 and prints its port. The default command does not open a browser or print a pairing secret. For interactive use, stop it with Ctrl+C, then run the command below **only if you want the host to open the default browser**. Use a dedicated test environment if browser state must be separate. Keep any pairing links private.

```powershell
python agentdeck.py serve $out --electron $electron --open-browser
```

默认只启动回环服务。可选的 `--open-browser` 会请求宿主打开默认浏览器，可能使用该浏览器的现有会话。请勿共享配对链接。资料保存在目标旁的 `.profile` 目录。此功能没有隔离整个操作系统，使用真实账号前请阅读[安全边界](../SECURITY.md)。按 Ctrl+C 后等待退出，再移动目录。

## Disable and restore

```powershell
python agentdeck.py uninstall $out
python agentdeck.py restore $out
python agentdeck.py verify $out
```

Use the original destination for both operations. Uninstall parks the verified folder at `$out.disabled`. Restore moves it back. Neither command deletes files or rewrites the original app. Run restore only when you want the bundle back. A changed bundle, occupied destination or active launcher will block the move.

卸载把校验通过的目录改名为 `.disabled`，恢复时仍传原来的目标名。独立资料目录保留。需要全新环境时，请换一个全新的目标名。
