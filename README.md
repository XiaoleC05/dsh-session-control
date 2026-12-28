# dsh-session-control

> 统一会话设置入口：在一个主面板里查看工作预设、切换当前会话的回答模式与协作方式、读取/保存新会话默认设置；输入框的回答模式胶囊继续保留。

[![repo-check](https://github.com/XiaoleC05/dsh-session-control/actions/workflows/repo-check.yml/badge.svg)](https://github.com/XiaoleC05/dsh-session-control/actions/workflows/repo-check.yml)
![状态](https://img.shields.io/badge/status-available-green)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)

[快速开始](#快速开始) · [核心功能](#核心功能) · [项目结构](#项目结构) · [本地开发与验证](#本地开发与验证) · [许可](#许可)

<!-- 可选：放 1 张核心界面截图 / 演示 GIF / 架构图 -->
<!-- ![项目预览](docs/assets/preview.png) -->

---

## 简介

dsh-session-control 是一个非官方的 DeepSeek Harness（DSH）客户端插件：把平时分散在新会话入口、输入框和 profile 配置里的会话设置，收进一个只读优先的主面板，适合在多会话、多预设工作流里快速确认与切换。兼容 DSH 0.4.0-rc.1，当前版本 0.2.8，变更日志见 [CHANGELOG.md](CHANGELOG.md)。明确边界：预设只读展示，写入预设仍由 DSH 的新会话入口负责。

## 核心功能

- **工作预设**：说明标准与研发两种用法，只读显示当前 agentPreset（列表摘要或 `agentPreset` 投影可读时），并打开研发面板（主面板 key `rd-hub`）。不写入预设。
- **回答模式**：读取/切换当前会话的讨论（`chat`，只读）与执行（`agent`，全部工具）；旧值 `plan` 归一化为 `chat`、`debug` 归一化为 `agent`。输入框菜单对齐原生 Menu；任务进行中触发器仍可点击并提示暂不能切换，保存或加载时才禁用。两处状态同步。
- **协作方式**：读取 `agentTeam` 与 `modelSelectionLock` 投影，切换根会话的单智能体/团队协作；子代理会话与已锁定引擎/模型的会话只读并展示原因。`modelSelectionLock` 未加载或无法确认时禁用协作选项并等待确认，不调用 `setEnabled`。
- **新会话默认**：通过 Harness 的 `/harness-settings` RPC `load` / `save-session-defaults` 读取默认模型与默认协作，可在可写且 revision 有效时切换默认协作；保存后仅应用到之后新建的空白根会话一次，已有的、复用的、恢复的与已绑定的会话均不改动。
- **功能开关**：`answerMode` 默认开启；面板底部可翻转并尽量写回 loader 行。

## 快速开始

### 前置条件

- DeepSeek Harness 0.4.0-rc.1（`engines.dsh: ^0.4.0-rc.1`，同时接受 0.4.0 正式版）
- Node.js >= 22（开发与本地验证）

### 安装与升级

唯一安装源是独立仓库 GitHub Releases：tag `session-control-v0.2.8`，资产 `dsh-session-control-0.2.8.tgz`。在 DSH「插件 → 添加插件」选择 Release 资产即可安装；升级按 SemVer 识别更高版本，实际替换前请备份配置。开发时也可选择本目录。

### Loader 配置

Loader 行 id 为 `session-control`，name 为 `dsh-session-control`：

```yaml
- insert:
    - id: session-control
      name: 'dsh-session-control'
      config:
        features:
          answerMode: true
        answerMode: {}
```

- `features.answerMode`：缺省开启，也接受 `"true"` / `"false"` / `"on"` / `"off"` 字符串；其它旧 features 键（含已移除的 `features.grilling`）忽略。
- `answerMode`：可选段，当前保留，不改变默认存储位置。

## 项目结构

| 路径 | 职责说明 |
|---|---|
| `index.js` / `src/features.js` | 宿主入口、功能开关路由（`/session-control/features`） |
| `src/answer-mode/` | 迁入的宿主模块（index、policy、registry、store） |
| `src/client/` | 三个 ModuleLoader 工厂（features、answer-mode、panel） |
| `client.js` | 构建产物，由 `scripts/build-client.mjs` 合并，勿手改 |
| `test/` | 宿主插件、兼容性、面板、默认设置与成品 client 的测试 |
| `locale/` | 界面文案（zh / en） |
| `docs/` | 界面说明文档（[DETAIL.md](docs/DETAIL.md)） |
| `scripts/` | 客户端构建与静态检查脚本 |
| `.github/workflows/repo-check.yml` | 仓库基线与自动验证门禁 |

## 兼容性与数据位置

- 目标基线为 DSH 0.4.0-rc.1（`engines.dsh: ^0.4.0-rc.1`），需要 Node.js >=22；此前版本曾在 DSH 0.3.0-rc.3、Node.js 22 上验证。本版通过仓库测试与静态检查，尚未在 rc.1 桌面环境中实机加载验证。客户端 `remote:agentTeams` / `remote:agentPresets` 关联服务键已按 DSH 0.4 的冒号写法迁移（属性访问仍为 `ctx.remote.agentTeams` 点号形式）。
- 回答模式路由保持 `/assist-suite/answer-mode`，响应体与错误码保持 assist-suite 语义。
- 状态目录保持 `<DSH_HOME>/storages/assist-suite/answer-modes`；文件名为 `sha256(sessionId).json`，内容为 `{ version: 1, sessionId, mode }`。旧文件中的 `plan`/`debug` 只在读取时归一化为 `chat`/`agent`，不批量改写；显式切换时才写入规范值。
- 工具 registry 的全局缓存键保持 `Symbol.for("dsh-assist-suite.answer-mode.registries.v1")`。
- 工具 guard、只读工具白名单、忙碌禁切、父子会话继承和 fail-closed 行为随 `src/answer-mode` 原样迁入。
- 旧 `dsh-assist-suite` 已从本仓库移除，不要重新启用旧包；本包不再注册任何运行时技能（`grilling` 已移除）。若历史 profile 仍有旧包或旧技能行（`grilling` / `grill-me`），升级前先移除，避免同名技能按宿主 first-wins 规则互相遮蔽。

## Host 服务

`apply()` 通过 `ctx.provide('answerMode', service)` 可选提供只读服务；宿主没有 `ctx.provide` 或没有消费者时，路由、工具 guard 与功能开关保持原有行为。

```js
const service = ctx.get('answerMode')
if (service !== undefined) {
  const mode = service.effectiveMode(agent) // 'agent' | 'chat'
}
```

- `effectiveMode(agent)` 返回当前会话的 effective answer mode（规范值 `'chat'` 或 `'agent'`），包含父子会话继承与 `features.answerMode` 开关；开关关闭时返回 `agent`。旧存储和服务边界接受的 `plan`/`debug` 在内部归一化。
- 状态损坏或继承关系不可读时抛出 `ModeStateError`（`MODE_STATE_UNAVAILABLE`），消费方必须 fail-closed。
- 服务对象冻结且只暴露 `effectiveMode`，不提供切换或写入状态的能力。harness 在外部引擎打开前与权限回调中读取它：讨论模式（`chat`）或读取失败时以 `HARNESS_ANSWER_MODE_RESTRICTED` 拒绝外部引擎请求并拒绝所有外部权限请求；执行模式（`agent`）保持原有权限预设与引擎行为；无该服务时外部引擎保持原行为。
- 本插件不再注册固定的回答模式系统提示词，也不依赖 `systemPrompt` 服务；讨论模式的只读约束完全由工具 guard、只读工具 registry 与 `tools/execute` 拦截执行。旧版本注入的提示词可能残留在已有会话的历史系统消息中，新会话不再注入；需要干净上下文时请新建会话或压缩。开关关闭时所有会话按执行模式处理。

## 本地开发与验证

```powershell
node scripts/build-client.mjs
node scripts/check-syntax.mjs
node --test "test/*.test.js"
```

修改 `src/client/` 后运行构建；成品 `client.js` 已包含合并后的模块。CI 门禁 `.github/workflows/repo-check.yml` 在 PR 与 main 上运行同一组命令。

## 限制

- 当前 preset 只读；写入预设由 DSH 的新会话入口负责。
- 没有 `remote.agentTeams` 时协作方式区只读；没有 `agentTeam` 投影时不对状态做猜测；`modelSelectionLock` 未加载或无法确认时协作方式区禁用并等待确认。
- `/harness-settings` 不存在、返回结构不符或 `revision` 无效时，新会话默认区只读并给出原因。
- 面板只显示当前主视图会话；没有 mainView 保留的会话时给出空态说明。
- 旧版本写入的固定回答模式提示词不会从历史会话记录中被批量删除；权限以当前工具 guard 为准。

## 文档与反馈

- 当前状态：可用（DSH 0.4.0-rc.1 基线，桌面实机回归随版本进行）
- 详细文档：[docs/DETAIL.md](docs/DETAIL.md) · 变更日志：[CHANGELOG.md](CHANGELOG.md)
- 问题反馈：请通过 [GitHub Issues](https://github.com/XiaoleC05/dsh-session-control/issues) 提交

## 许可

本项目采用 [MIT License](LICENSE) 开源。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
