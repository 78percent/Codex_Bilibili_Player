<div align="center">

<img src="assets/app.svg" width="84" height="84" alt="Codex Bilibili Player Logo" />

# Codex Bilibili Player

**把 B 站播放器装进对话与分栏工作区。**

![Windows x64](https://img.shields.io/badge/Platform-Windows%20x64-0078D6?style=flat-square&logo=windows)
![Electron](https://img.shields.io/badge/Electron-45-47848F?style=flat-square&logo=electron&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-ee6c91?style=flat-square)](LICENSE)

[下载便携版](https://github.com/78percent/Codex_Bilibili_Player/releases) · [功能一览](#功能一览) · [快捷键](#快捷键) · [从源码运行](#从源码运行) · [相关文档](#相关文档)

</div>

---

在桌面工作区里顺手刷 B 站。播放器可以直接嵌在聊天消息流中，也可以随时切到右侧分栏继续播放；两个位置共用同一个播放会话，拖动大小、切换布局都不会中断视频。

账号、搜索、UP 主页、观看历史与音视频播放均接入真实 B 站服务；左侧对话流与开发工作区为本地演示场景，不连接 AI 模型。

## 功能一览

- **单一播放会话，双栏无缝切换**
  视频卡片支持自由缩放，也能一键移入右侧分栏或切回对话流。关闭应用后会自动记住当前视频与进度，下次打开直接续播。
- **完整的 B 站播放器体验**
  基于 `dash.js` 播放 DASH 音视频流，支持清晰度切换、五档倍速（`0.5×`–`2×`）、多 P 选集、推荐列表切集，以及外挂字幕（字号与背景开关）和实时弹幕（透明度、字号、区域、速度、密度、类型过滤与关键词屏蔽）。
- **全站搜索与多维筛选**
  支持 B 站热搜、输入联想与最近搜索记录；提供综合排序、最多播放、最新发布、最多弹幕、最多收藏五种排序，以及时长和分区筛选。
- **UP 主页与互动**
  在搜索结果或视频卡片中点击 UP 主，即可在浮层内浏览 TA 的资料、投稿、动态、合集、关注与粉丝列表，支持真实关注与动态点赞，并保留前进 / 后退浏览历史。
- **双入口观看记录**
  左下角头像菜单内嵌快捷历史卡片，随看随找；左侧功能栏的时钟图标可打开完整管理面板，支持关键词检索、日期与进度筛选，一键恢复播放。
- **安全隔离的账号登录**
  支持应用内扫码登录，或通过 B 站官方页面窗口使用密码 / 短信验证。登录态由 Electron `safeStorage` 加密保存在本地。

## 快捷键

播放器区域获得焦点后支持以下快捷操作：

| 按键 / 操作 | 功能 |
| --- | --- |
| 点击画面 / `Space` / `Enter` | 播放或暂停 |
| `←` / `→` | 后退 / 前进 5 秒 |
| `↑` / `↓` | 调整音量（单次 5%，长按连续调节） |
| 鼠标滚轮 | 在画面上滚动调节音量 |
| `M` | 静音 / 恢复声音 |
| `D` | 开启 / 关闭弹幕 |

## 下载与使用

前往 [GitHub Releases](https://github.com/78percent/Codex_Bilibili_Player/releases) 下载对应版本的 `Codex-Bilibili-Player-*-x64.exe`（Windows x64 便携版，内置完整运行环境，无需安装 Node.js 或其他依赖，首次启动会自动解压）。

1. 点击左下角 **头像** 登录 B 站（播放视频需要已绑定手机号的账号）。
2. 点击左侧功能栏的 **小电视** 图标搜索视频，点击结果即可开始播放。
3. 点击左侧 **时钟** 图标或头像菜单中的历史入口，随时找回上次看到的视频。

> **提示**：便携版 EXE 暂未做代码签名，Windows SmartScreen 首次启动可能会弹出拦截提示，核对 Release 页的 `SHA256SUMS.txt` 后选择继续运行即可。

## 从源码运行

环境要求：**Windows x64**、**Node.js 24 LTS** 与 **Git**。

```powershell
git clone https://github.com/78percent/Codex_Bilibili_Player.git
cd Codex_Bilibili_Player
npm ci
node node_modules/electron/install.js
.\Start-Development.cmd
```

`Start-Development.cmd` 会拉起 Vite 与 Electron 完整开发窗口，并使用独立的 `CodexBilibiliPlayer-Dev` 数据目录，与正式便携版互不干扰。

### 常用脚本

```powershell
npm run dev        # 仅启动前端开发服务器（用于调整界面与样式）
npm test           # 运行单元测试
npm run typecheck  # TypeScript 类型检查
npm run build      # 构建前端静态资源到 dist/

# 打包 Windows x64 便携版到 release/
$env:CSC_IDENTITY_AUTO_DISCOVERY = "false"
npm run package
```

## 目录结构

| 目录 | 说明 |
| --- | --- |
| `electron/bilibili/` | B 站服务封装：账号、搜索、UP 主页、历史记录、字幕弹幕与媒体中转 |
| `electron/` | 主进程窗口管理、单实例控制与 IPC 安全桥接 |
| `src/features/video/` | 单一播放会话、聊天卡片、右侧分栏播放器、分 P 与快捷键 |
| `src/features/video-search/` | 视频搜索浮层、热搜 / 联想、排序与分区筛选 |
| `src/features/uploader/` | UP 主页、投稿 / 动态 / 合集与会话内前进后退历史 |
| `src/features/history/`、`account/` | 观看记录管理面板、快捷卡片与登录交互 |
| `src/scenarios/`、`state/` | 本地演示对话场景与界面状态持久化 |

## 相关文档

- [架构说明](docs/architecture.md) · [Windows 兼容说明](docs/compatibility.md) · [本地数据与隐私](docs/privacy.md)
- [1.4.0 发布记录](docs/releases/1.4.0.md) · [贡献指南](CONTRIBUTING.md) · [资源来源](docs/sources.md)

---

项目自有代码采用 [MIT License](LICENSE) 开源；字体、图标与第三方依赖保留各自许可，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。  
本项目为个人学习与桌面体验探索作品，与 OpenAI、Codex 及 Bilibili 官方无关联。
