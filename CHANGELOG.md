# 变更日志

## 0.2.8 — 2026-12-29

- 统一 client 三处界面的视觉与交互状态（#13，PR #14）：共享 Tooltip 改为浏览器顶层渲染（manual popover），滚动/缩放跟随定位、点击外部收回并接入 `aria-describedby`；回答模式浮动控件按原生菜单几何自适应上下展开（含 frame 顶部避让）并支持键盘焦点；features store 区分「读取/保存」失败来源；面板改用 scoped CSS 与共享 switch/radio/loading/retry 原语；`client.js` 由构建脚本重建。
- 引入 project-template 治理基线（#15，PR #16）：新增 `repo-check` CI 门禁（Node 22 + pnpm，运行 build / syntax check / 测试）、`AGENTS.md`、PR 描述模板；README 对齐模板骨架并补充 repo-check / 状态 / 许可 / dsh 徽章；`.gitignore` 合并模板条目。
- GitHub About 补齐 topics（`dsh-plugin`、`deepseek-harness`、`session-control`、`answer-mode`、`agent-teams`）；README 安装示例与当前版本同步 0.2.8，manifest 测试断言版本 0.2.8。

## 0.2.7 — 2026-12-28

- 对齐 DSH 0.4.0-rc.1：`engines.dsh` 由 `^0.3.0-rc.5` 改为 `^0.4.0-rc.1`（接受 `0.4.0-rc.1`、`0.4.0` 及 `0.4.x`，拒绝 `0.5.0`）；包版本按独立序列由 `0.2.6` 升至 `0.2.7`。
- `@deepseek-ai/schemastery` 由 `~3.19.0` 升至 `~3.21.0`（对齐运行时自带版本），并由 pnpm 重新解析 `pnpm-lock.yaml`（`@deepseek-ai/cosmokit` 1.9.0 → 1.11.0，`@standard-schema/spec` 1.1.0 不变）；未新增 `pnpm-workspace.yaml`。
- 客户端注入键按 DSH 0.4 的冒号关联服务键迁移为 `remote:agentTeams` / `remote:agentPresets`（#7，属性访问与文案保持点号），`client.js` 由构建脚本重建。
- README 兼容基线、当前版本、安装示例（`session-control-v0.2.7` / `dsh-session-control-0.2.7.tgz`）与 engines 说明同步；manifest 测试断言版本 0.2.7、`engines.dsh` 为 `^0.4.0-rc.1`、schemastery 为 `~3.21.0`。

## 0.2.6 — 2026-12-26

- 纠正误对齐 DSH 0.4.0-alpha.2 的改动：工作树恢复到 DSH 0.3.0-rc.5 基线的 rc.5 原实现，版本由误用的 0.4.0-alpha.2 回到独立包序列的 0.2.6，`engines.dsh` 改为 `^0.3.0-rc.5`；`@deepseek-ai/schemastery` 回到 `~3.19.0` 并同步 `pnpm-lock.yaml`，移除 alpha.2 新增的 `pnpm-workspace.yaml`。
- 客户端注入键与构建产物沿用 rc.5 的 `remote.agentTeams` / `remote.agentPresets` 点号写法，`client.js` 与 `src/client/panel.js` 回到 rc.5 实现，不再包含 alpha.1 的冒号键迁移。
- README 兼容版本、当前版本与安装示例同步为 0.2.6 / DSH 0.3.0-rc.5；升级说明只说明更新器按 SemVer 会识别该版本，实际替换与旧版本保留以目标宿主实机结果为准。manifest 测试断言版本 0.2.6、`engines.dsh` 为 `^0.3.0-rc.5`、schemastery 为 `~3.19.0`。

## 0.2.5 — 2026-12-18

- 合并运行时拷问技能：删除 72 字的重定向入口 `grill-me`，只保留一个 `grilling`（modelInvocable 与 userInvocable 均为 true），并将“拷问我 / grill me / 压测这个方案”触发语并入它的 description 和 whenToUse；原 `grilling` 提示词正文不变。
- 功能说明与面板只提 `grilling`；关闭拷问开关会移除这一个技能；相关测试同步为单技能注册与恢复。

## 0.2.4 — 2026-12-18

- 回答模式菜单对齐 DSH 原生 Menu：4px 内边距、16px 圆角、发丝描边加 prominent 阴影、`--dsw-menu-surface-fill` 半透明表面与 40px backdrop blur；选项行最小高 34px、6px/8px 间距、12px 圆角，标签 13/20、说明 12/16 caption 字阶，选中改为 14px 原生轮廓勾（不再着色加粗）。
- 任务进行中「执行」触发器不再设为 disabled 或变灰：保留正常配色、可点击与 `aria-disabled`，点击显示 4 秒的 Tooltip 风格提示「正在回答，暂时不能切换模式。」并且不打开菜单；宿主拒绝切换的其他原因同样点击提示。仅保存中与加载/错误态仍禁用。
- 「讨论」「执行」说明精简为「只读，不改文件」「可使用全部工具」；主面板 `modeIntro` 同步缩短，服务端 `MODES` 与客户端默认目录保持一致。
- 新增菜单 CSS 回归断言、进行中点击提示与宿主拒绝提示的客户端测试。

## 0.2.3 — 2026-12-18

- 修复回答模式样式注入：已存在 `style[data-plugin-css="session-control-answer-mode"]` 时更新其 textContent，插件重载后新按钮/Tooltip 样式立即生效。

## 0.2.2 — 2026-12-18

- 回答模式「执行」触发器对齐 DSH 原生权限触发器：13px/20px、500 字重、4px 间距、无边框、原生 sm 圆角与 hover/focus 模型，图标升至 16px。
- 回答模式菜单的「讨论」「执行」选项改用共享原生样式 Tooltip，不再显示浏览器方形 title；会话芯片的完整 sessionId 也改用同款 Tooltip。

## 0.2.1 — 2026-12-18

- 回答模式胶囊的 Tooltip 源码归位到 src/client/tooltip.js，build-client 与测试改从本仓库读取。提示框样式对齐 DSH 原生 Tooltip：transform 定位、data-align/data-side、z-index 100、主题 token 不再带硬编码兜底。重新生成 client.js。

## 0.2.0 — 2026-12-17

- 回答模式合并为讨论（`chat`，只读）与执行（`agent`，全工具）：存储、API、服务与客户端边界将旧 `plan` 归一化为 `chat`、`debug` 归一化为 `agent`；未显式写入时旧状态文件不变。
- 删除固定回答模式系统提示词及 `promptReady` / `systemPrompt` 依赖，保留工具 guard、只读工具 registry、`tools/execute` 拦截与 PTC release；同步客户端构建、文案、文档与测试。
- 面板把缺失、格式异常或尚未加载的 `modelSelectionLock` 当作未知：禁用两项协作选项并显示等待/无法确认原因，只有明确未锁定值才允许操作；新会话默认文案改为仅影响之后新建的空白根会话。

## 0.1.3 — 2026-12-17

- 主面板中禁用的回答模式选项改用默认指针（不再使用 `not-allowed`），保留原生 `disabled`、按钮与开关的既有语义。
- 回答模式输入框胶囊接入自有共享 Tooltip 基础，替换原生 `title` 并保留 `aria-label`。

## 0.1.2 — 2026-12-17

- 将 `answerMode` 作为冻结的只读 Host 服务提供给消费方；外部引擎在 Chat/Plan 或回答模式状态不可读时 fail-closed，不启动也不复用旧会话，拒绝权限请求并丢弃旧会话，Agent/Debug 保持原有行为。

## 0.1.1 — 2026-12-17

- 回答模式在忙碌结束与功能开关变化后刷新，禁用时通过可悬停说明展示原因。
- 主面板模式刷新并读取 `modelSelectionLock`，锁定会话的协作方式只读；side、rewind 与历史 fork 不再被当作子代理。
- 新会话默认设置在面板挂载时重新读取，保存后覆盖当前存活的空白根会话。
