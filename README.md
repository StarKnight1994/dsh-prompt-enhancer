# DSH「提示词增强」插件（dsh-prompt-enhancer）

为 DeepSeek Harness Desktop 开发的通行提示词增强方案：在会话输入框右下角、模型图标旁加一个「✨」图标按钮（灰色 = 关闭，彩色 = 开启），开启后用户发送的原始提示词会先经过一次轻量 LLM 改写（结构化 meta-prompt，补全角色/目标/背景/约束/输出格式/验收标准），失败时自动退化为确定性模板；原始输入始终保留在消息末尾，不改原意、不编造业务事实。

## 组成与安装

- 源码目录任意，例如 `~/dsh-plugins/dsh-prompt-enhancer`，通过 link 方式链接进 profile（默认 `desktop`），不是拷贝。
- 插件包结构：`package.json`（`dsh.bundle.patch` 指向 `cordis.patch.yml`；`dsh.client` 声明 web 平台并注入会话 UI 包）、`cordis.patch.yml`（insert id `prompt-enhancer`）、`index.js`（宿主侧）、`client.js`（Web 客户端 UI）。
- 安装/重装：`plugin_manager({action:'install_bundle', target:'<仓库绝对路径>'})`，或在 profile 的 `package.json` / `bundles` 中加入 link 依赖与条目。
- 修改宿主 `index.js` 后可通过在 profile 的 `cordis.patch.yml` 末尾追加注释触发 HMR（约数秒生效）；客户端改动刷新页面生效。
- 用 `plugin_manager list_bundles` 确认 `enabled` / `installed` 为 true。
- `backups/`、`shots/` 是本地验证产物，不入库（见 `.gitignore`）。

## 按钮位置与用法

- 位置：会话输入框（composer）右下角工具组，模型触发器左侧；28×28 图标按钮 `data-testid="prompt-enhancer-toggle"`。
- 状态表达：**关闭 = 灰色**（`filter: grayscale(1) brightness(.72); opacity .55`，无底色）；**开启 = 彩色 ✨**（`filter: none; opacity: 1`，淡蓝主色底 `color-mix(primary 10%)`）。`aria-label` 为「提示词增强：已开启/已关闭」。
- 左键单击图标：切换全局开关，立即生效并持久化（写入 `<DSH_HOME>/storages/prompt-enhancer/state.json` 的 `enabled`，跨会话、跨页面刷新、跨端口重启都保持）。
  - 选全局而非按会话：一次开关覆盖所有会话，避免新会话默认忘记开启；状态存宿主侧（不依赖 localStorage 的 origin/端口）。
- 右键单击图标：打开「提示词增强 · 追溯与预览」弹窗。
- 开启时：在输入框发送消息 → 宿主 `agent/pre-step` 钩子把用户消息文本替换为「增强后的提示词 + 用户原始输入（未修改）」；助手实际看到的是增强版，界面上该条用户消息也会显示增强版与原文。
- 关闭时：完全跳过增强，消息原样发送，行为与未安装插件一致。
- 追溯/预览弹窗：
  - 显示模式徽标（`LLM 改写 · provider / model` 或 `确定性模板兜底`）、发送时间、实际发送字符数；
  - 可在「增强后的提示词 / 用户原始输入」两个标签间切换，并复制增强后文本；
  - 支持「试写预览」：输入一段文字点「预览增强效果」，调用当前会话所选模型即时预览（不发送、不写入会话），失败自动模板兜底。
- 默认状态：**关闭（default off）**，避免在用户未确认时改变既有会话的发送行为；需要时点一下按钮即可开启。

## 增强逻辑（是否用 LLM / 用什么模型 / 兜底）

### 选型理由
1. **LLM 改写 + 结构化 meta-prompt 为主路径**：用同一个模型做一次轻量「提示词重写」，把模糊需求补全为结构化 prompt（角色/目标/背景与输入/约束/输出格式/验收标准），比固定模板更贴合语境、更少生硬扩写。
2. **确定性结构化模板为兜底**：LLM 不可用/超时/返回异常时不能让发送失败，用确定性模板保证「开启必有增强」，且零外部依赖。
3. **不引入外部 API key**：复用 DSH 已有 LLM 通道（`ctx.llm.prepareCall`），模型取当前会话的模型选择（`payload.modelSelection` / 当前 agent 的 `model.current()`）。

### LLM 路径
- 触发点：宿主插件 `agent/pre-step` 钩子（`index.js`），仅处理 `role === 'user' && source.kind === 'user'` 的最后一条用户消息；跳过 subagent 会话与已带 `【提示词增强已开启】` 标记的消息，避免递归/重复增强。
- meta-prompt（`index.js` 顶部 `META_PROMPT`）硬约束：保留原意、不新增用户未提出的需求；不得编造用户未提供的业务事实/数据/日期/名称/引用，缺失信息用 `【待补充：…】` 占位；保持原语言；代码/命令/路径/URL/专有名词原样保留；简单任务不过度扩写；只输出增强后的提示词正文。
- 调用参数：`maxTokens: 1600`，超时 20s，系统提示为 `META_PROMPT`，用户内容放在 `<<<` 与 `>>>` 之间；过滤掉 Markdown 代码围栏与常见前缀；输出长度 8–12000 字符，超限/为空/结束状态异常即抛错走兜底。
- 模型路由：pre-step 用 `payload.modelSelection`，预览用 `ctx.agents.get(sessionId).model.current()`（插件 `inject` 已声明 `agents` 服务）；未找到模型路由时同样走兜底。
- 失败兜底：任何异常（无 provider、网络/超时、返回异常等）都由 `enhance()` 捕获并调用 `fallbackTemplate(original)`，模式记为 `template` 并把错误信息保存在 `error` 字段供追溯。

### 确定性模板兜底
- 中文输入输出中文结构化模板，非中文输入输出英文模板；固定包含：角色、目标、背景与输入、约束（保持原意/不编造/先结论后依据）、输出格式、验收标准。
- 模板不包含任何具体业务事实，缺失处统一用 `【待补充：…】` 占位。

### 最终发给模型的消息格式
```
【提示词增强已开启】以下内容由 DSH「提示词增强」插件在发送前自动生成：…请优先按增强版理解任务；用户原始输入附于文末供核对。

════ 增强后的提示词 ════
<增强后的结构化提示词>

════ 用户原始输入（未修改）════
<用户原始输入，逐字保留>
```
- 原始输入同时完整保存在 `state.json` 的 `lastBySession[sessionId]`（最多保留最近 40 个会话），供 UI 追溯。

## 宿主 HTTP 接口（插件自带，同源，端口无关）
前缀：`/prompt-enhancer-api`；默认 `auth: 'anonymous'`，仅监听本机 DSH web 端口，只读写插件自己的状态和调用当前用户模型，不暴露凭证。
- `GET /state?session=<id>` → `{ok, enabled, session, last, updatedAt}`
- `POST /toggle` body `{enabled?: boolean, session?: string}` → 切换/设置全局开关并返回最新状态
- `GET /last?session=<id>` → 该会话最近一次增强记录
- `POST /preview` body `{text, session?, provider?, model?}` → 只做增强预览，不发送、不写会话

## 手工验收清单

1. 输入框右下角出现 ✨ 图标（默认灰色 = 关闭）。
2. 关闭态发送：用户消息为原文、无增强；`state.json` 中 `enabled=false` 且 `lastBySession` 为空。
3. 开启态发送：用户消息变为「增强后的提示词 + 用户原始输入」，`state.json` 记录 `mode=llm` 与 provider/model，原意保留、未新增事实。
4. 右键图标打开追溯弹窗：模式徽标、增强后/原文标签、复制、试写预览均可用。
5. 预览走 LLM 成功时显示 `LLM 改写 · provider / model`。
6. 用不存在的 provider/model 调 `/preview`：返回 `mode=template`，输出完整中文模板。
7. 刷新页面后开关与上次增强记录仍在；默认状态为关闭。
8. `plugin_manager list_bundles` 显示 `enabled:true, installed:true`。

## 已知限制与注意

- 增强发生在 `agent/pre-step`：只增强“用户直接输入”的提示词；工具结果、内部续写、subagent 会话不会被增强。
- 开关是全局的（不是按会话独立）：开启后所有会话的用户输入都会增强；对确定性/自动化任务若不想改写，请先关闭开关。
- 增强会额外消耗一次模型调用（通常 2–3 秒）；LLM 超时 20 秒后自动走模板兜底，不会阻塞发送失败。
- 增强后的长度指令为原文 1–3 倍，但没有硬性截断到 3 倍（硬上限 12000 字符）；极端情况下以 LLM 实际输出为准（超过 12000 字符会回退模板）。
- `lastBySession` 最多保留 40 个会话，超出按最近使用淘汰；只有一个宿主进程写状态文件，未做多进程并发锁。
- 客户端按钮依赖插件 HTTP 接口（anonymous，仅本机端口）；若其他设备通过远程访问打开 GUI，仍会请求其连接的同一个宿主端口，因此同样可用。
- 本插件仅用 Web 客户端槽位 `conversation.input.right`（`conversation` UI 包），未改 DSH 源码，未引入外部 API key 或新依赖。
- 入口为纯图标，没有文字提示「已开启/已关闭」，状态依靠颜色 + hover title + `aria-label` 区分；若浏览器禁用了右键菜单事件，可用弹窗的预览功能代替追溯。

## 回滚

1. 在 DSH 中调用 `plugin_manager({action:'set_bundle', target:'dsh-prompt-enhancer', enabled:false})` 或 `remove_bundle`（配套 `dsh-composer-tweaks` 同理）；
2. 或从 profile 备份恢复 `package.json`、`cordis.patch.yml`、`pnpm-lock.yaml`（恢复后重启/热重载 DSH）；
3. 状态文件 `<DSH_HOME>/storages/prompt-enhancer/state.json` 可直接删除，插件会按默认关闭重建。
