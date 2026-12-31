# BH4RPN Console for Radtel RT-950 Pro

> **Unofficial community build based on [Ferrite Console](https://github.com/FerriteFW/console).**  
> 本项目为基于 [Ferrite Console](https://github.com/FerriteFW/console) 制作的 **BH4RPN 非官方社区分支**，配套 [BH4RPN Mod 固件](https://github.com/hicaoc/ferrite)，与 Ferrite 官方项目无关，也不由 Ferrite 官方提供技术支持。使用本版本遇到的问题请在本仓库 [Issues](https://github.com/hicaoc/console/issues) 反馈，请勿提交到官方仓库。

## 本分支新增特性 / What's Added in `bh4rpn`

- **8 语言控制台界面（i18n）**：内置简体中文、繁體中文、English、日本語、Deutsch、Français、Español、Русский，支持设置项中文搜索与下拉项原值保护。
- **`UPD-35` 电台语言包选择与一键切换**：自动识别电台当前已安装语言包，支持在 Firmware 页面选择目标语言包并只刷写变化的 SPI 语言扇区（无需重刷主固件）。
- **蓝牙（BLE）无线 OTA 刷机**：支持扫描过滤 RT-950 Pro 蓝牙设备、断线重连后按扇区续传固件。
- **独立签名验证与在线更新源**：内置 BH4RPN 公钥（Key ID `724DFD5969BFFC1B`），在线自动拉取 `hicaoc/ferrite` `releases` 分支签名的 `.ffw` 固件（桌面 `.exe` 与单文件网页版均支持）。

## 分支说明 / Branch Structure

| 分支 | 用途 |
| --- | --- |
| **`bh4rpn`**（默认分支） | BH4RPN 社区版开发与发布分支；**向本仓库提交 PR 请以 `bh4rpn` 为目标分支** |
| `main` | 与上游 [`FerriteFW/console`](https://github.com/FerriteFW/console) `main` 保持完全一致的纯净镜像，仅用于同步官方更新 |

## 如何参与贡献与提交 PR / Contributing & Pull Requests

### 1. 向本仓库（`hicaoc/console`）提交 PR

1. Fork 本仓库并克隆到本地。
2. 基于 **`bh4rpn`** 分支切出你的功能或修复分支：
   ```sh
   git checkout -b feat/your-change origin/bh4rpn
   ```
3. 完成修改并运行本地测试（例如 `node --test tests/unit/i18n.test.ts`、`npm run build:single`、`cargo test`）。
4. 推送分支后，在 GitHub 创建 Pull Request，确认 **base branch 为 `bh4rpn`**（请勿提交到 `main`）。

### 2. 向 Ferrite 官方仓库贡献

Ferrite 官方优先接收 Issue 而非直接 PR（详见 [CONTRIBUTING.md](CONTRIBUTING.md)）。如需向上游反馈通用修复或功能提案，请在官方仓库提 Issue，**切勿直接把 `bh4rpn` 分支提 PR 给官方**。

---

## 核心功能 / What It Does

- **安装与恢复原厂**：整机备份、固件安装与一键还原原厂。
- **固件更新与语言切换**：有线或蓝牙 BLE OTA 更新，校验 Ed25519 签名后刷写。
- **信道与分区管理**：读写编辑、变更预览、CHIRP CSV 导入导出、支持多语言信道名。
- **电台设置与实时屏幕**：按菜单编号检索全部设置项；Live View 实时投屏、按键操作与音频收听/录制（有线）。
- **APRS、卫星与配置归档**：APRS 消息与地图、FM 卫星过境数据同步、`.ferrite` 配置文件备份恢复。

控制台从不触发电台发射，也绝不写入出厂校准区。

## 开发者文档 / For Developers

编译、测试与目录结构说明见 [DEVELOPING.md](DEVELOPING.md)。

## 许可证与商标声明 / Licence & Trademarks

- 本项目遵循 [PolyForm Noncommercial 1.0.0](LICENSE.md) 协议，仅供非商业用途免费使用与修改。
- Required Notice: Copyright 2026 Alex Harvey (https://ferritefw.dev).
- "Ferrite"、"Ferrite Console" 名称与标识归 FerriteFW 官方发布版本专用（详见 [TRADEMARKS.md](https://github.com/FerriteFW/ferrite/blob/main/TRADEMARKS.md)）。本仓库为非官方社区修改版，已按商标规则独立命名并移除官方标识。
