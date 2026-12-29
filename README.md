# dsh-conversation-display · DSH「对话显示」插件

仿 Reasonix Studio 2.60.0「设置 → 对话显示」的 DSH 0.3.0-rc.3 客户端插件（宿主接口兼容 rc.2）。设置页位于 **设置 → 对话显示**（需重启 DSH 加载插件）。

版本 0.1.1 · MIT License

[![powered by dsh](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
[![作者 oldHan2423](https://img.shields.io/badge/author-oldHan2423-4D6BFE?style=flat-square&logo=github&logoColor=white)](https://github.com/oldHan2423)
[![version 0.1.1](https://img.shields.io/badge/version-0.1.1-3B82F6?style=flat-square)](https://github.com/oldHan2423/dsh-conversation-display)
[![license MIT](https://img.shields.io/badge/license-MIT-3DDC97?style=flat-square)](LICENSE)
[![dsh >=0.3.0-rc.1](https://img.shields.io/badge/dsh-%3E%3D0.3.0--rc.1-8B5CF6?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)
[![node >=22](https://img.shields.io/badge/node-%3E%3D22-5FA04E?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)

## 安装

从 npm 安装到桌面版的 `desktop` profile（Web 客户端把 `desktop` 换成实际 profile 名）：

```sh
dsh plugin --profile desktop add dsh-conversation-display
```

安装后重启 DSH 加载插件，在 **设置 → 对话显示** 中配置。

## 设置页

- 三张卡片：过程 / 文件与预览 / 提示，共 6 个功能项（「等级提示」按要求不做；任务计划 UI 使用 DSH 原生实现，不替换）。
- 额外提供「逐字输出」开关（默认开启）：回答与思考都沿用 Reasonix Studio 的 `Lh` 追赶曲线（每帧补齐剩余量的 1/5，至少 1 个字符）；流式结束后立即恢复全文。可随时关闭恢复原来的分块显示。
- 额外提供「发送消息吸顶」开关（默认开启）：向上滚动时，最近一条用户消息（含运行中的补充消息 `steering`）最多滚动到会话滚动区顶部右侧并固定，其它回复与展开内容继续在窗口内滚动；贴顶时整条消息铺不透明背景与内边距，不会与下方滚动内容重叠（带图片附件与操作行的消息同样覆盖）；只有真正吸顶后且内容超过三行时，气泡才只显示末尾三行（宽度不变），未吸顶时保持原样，短消息不折叠；吸顶开启期间禁用滚动区的浏览器滚动锚定，防止折叠改高度后浏览器改写滚动位置造成“贴顶→失顶→恢复→再贴顶”的循环；缩高导致滚动位置被夹回底部时保持折叠、不反复切换；关闭恢复原来的滚动方式与滚动锚定。
- 宿主端（Host）在系统提示词（system prompt）里追加 Reasonix Studio 的 `<reasoning-language>` 中文思考规则（静态段，继承全局提示词层的预设可见；内置 chat、minimal 的 `complete: true` persona 不包含它）。此外，宿主端通过 `agent/pre-step` 在每个模型步骤的消息末尾追加一条 user 角色的简短中文思考提醒（`source.kind` 为本插件专用，客户端隐藏，不显示在对话界面）；对于 `deep-seek` 路由的常规模型请求，还在发往模型的请求副本中移除历史里以英文为主的 `reasoning` 思考块（会话原文不变）。Desktop 主程序需重启后加载。
- 会话折叠：精简 / 标准 / 只看改动 / 详尽四个预设；思考过程、执行过程、步骤详情、长输出、压缩归档五行独立模式；「收起时预览思考开头」；「运行中 / 已完成」预览框。
- 设置保存在浏览器本地存储（localStorage）键 `dsh-conversation-display`，仅保存在本机、立即生效。
- 所有展示改写只在本插件的影子渲染器里生效，不写回 DSH 原生 Host 设置。

## 真实对话接管（客户端槽位）

- **折叠中间过程**：包裹官方 `conversation.chat.flow`；开启时把已完成轮次的过程收起并只保留最终回答，关闭时按五行模式各自的开关显示。
- **思考过程**：包裹官方 `assistant-step`，替换传给推理行的开合钩子；支持 `folded`（始终收起）/ `live`（运行中展开）/ `open`（始终展开）。手动开合只保留在当前组件实例内存中，不跨刷新。
- **步骤详情**：包裹官方 `tool-call`，替换工具卡片的开合钩子；支持 `folded` / `failed`（`isError`、`error`，或结果文本末尾带非零退出码 / 被信号终止时展开）/ `changed`（结果成功且元数据 `meta.diffs` 非空，或写/编辑/补丁类工具调用成功时展开）/ `open`；运行中的步骤始终展开。手动开合按工具调用 ID 存入 `dsh-conversation-display:tool-folds`（最多 500 条）。
- **执行过程**：`open` → 平铺；`folded` → 分组收起；`live` / `changed` → 运行中回合平铺、历史回合分组收起（DSH 原生策略没有「改动时展开」，`changed` 为近似）。
- **思考开头预览**：映射到原生 `settledReasoningPreview`；DSH 运行中的思考标题始终显示首行摘要，关闭开关只能影响已结束的思考，这是已知差异。
- **长输出（只作用于终端命令输出）**：`output: folded`（限高）时只对官方终端卡的输出区 `[data-inspect-scope] [data-terminal] [data-terminal-output]` 设置 6rem 限高并保留 `overflow-y: auto`，可在输出区内滚动看全文；`open`（完整）时设为 `max-height: none`，取消插件和原生终端的 224px 高度限制，由页面滚动。命令横幅、状态与复制按钮不受影响。文件编辑的 DiffBlock、ReadBlock、SearchBlock、CodeBlock/`bodyScroll`、ToolDetails、WebBlock、ioCard、AskQuestionCard、imageBody 与 Inspect 按钮都不再被本插件截断，沿用 DSH 原生折叠按钮或滚动区（聊天 ToolRow 传入 DiffBlock 9 行、ReadBlock 8 行、SearchBlock 8 行）。
- **压缩归档**：包裹官方 `compaction` 与 `manual-compaction` 节点渲染器；已落地的压缩在 `folded` 时渲染为内联 `<details>` 折叠块（标题「查看归档说明」+ 已替换项数与 token 数），展开后显示官方摘要入口；`open` 时直接显示官方压缩行；自动压缩进行中（`compaction-progress`）与手动压缩未落地/失败（`data.compaction == null`）始终用官方渲染。
- **文件改动**：DSH 原生把改动展示为回合尾部的「已编辑 N 个文件」卡片，不是 Reasonix 的输入框顶部「n 个文件已更改」胶囊。关闭「文件改动」后通过根元素 `data-dcd-changed-files="off"` 隐藏 `[data-changed-files]` 卡片。
- **AI 文件交付卡片**：关闭后通过根元素 `data-dcd-file-delivery="off"` 隐藏 `[data-presented-files-row]` 交付卡片行（外层状态文案与「显示全部」按钮未隐藏）。
- **Office 文档预览**：开启（默认）时完全使用 DSH 自带 Office 预览；关闭时向 `documentPreviews` 注册外部优先的实现覆盖 `doc/docx/ppt/pptx/xlsx/xls`，预览区显示「Office 文档预览已关闭」提示，重新开启后注销该实现。
- **新回答分隔线**：监听主视图会话切换与 DSH 的已读状态（`uiSession.sessionStatus.reading.state`：每条记录含 `completedTurn`、`readTurn`）。只在「进入会话后第一次在已就绪的读取基线上评估」时判断一次：若该会话已有读取记录且 `completedTurn > readTurn`，把当时的 `readTurn` 记为本次会话的边界（只存内存，不写 localStorage）；基线已就绪但没有该会话记录（新会话）时视为已评估、无未读，之后停留期间首个回合完成也不画线；读取基线尚未就绪（`ready=false`，如刷新后基线未到达、断连重连）时等待就绪后再评估一次。随后按轮次编号大于该边界，找第一个有可见回答（`text` 去空白非空、或非 `reasoning`/`tool-call` 的其它块）的未读轮次的 `assistant-step`：默认取该轮第一个可见回答；开着「折叠中间过程」时取该轮最后一个 `assistant-step`，且要求它满足官方 `latestAnswer` 条件（带 `finalNode`、有可见回答、不含 `tool-call`），否则不显示。分隔线插在该节点的 `flowItem` 内部、`rendered` 之前，`renderSlot` 始终返回同一结构（`Fragment[可选带 key 的分隔线段, 带 key 的正文 Fragment]`），切换开关或目标不会让正文节点重挂载。停留在会话内期间新完成的轮次不会画线（窗口失焦/重新聚焦也不触发）。DSH 自动确认把 `readTurn` 推进后边界仍保留到离开该会话；再次进入时已无未读轮次，不再显示。已画过线的最高已完成轮次按会话记在内存，快速来回切换、确认尚未返回时不会重复画线；读取记录被移除或断连（`ready=false`）时清空边界与该会话的已画线记录，重连同一条未读记录时重新评估。开关关闭时立即隐藏并清空当前边界（同一次访问内重新打开不会恢复已清掉的边界）。
- **逐字输出**：按座位（`groupPart`）选择要揭示的块：推理座位取最后一个 `reasoning` 块，回答座位取最后一个 `text` 块，未分组时取最后一个 `text`/`reasoning` 块。只把截断后的前缀 `blocks` 传给官方渲染器。回答正文（`text`）与思考正文（`reasoning`）都使用 Reasonix Studio 的 `Lh` 曲线：`requestAnimationFrame` 每帧向当前目标长度推进剩余量的 1/5（至少 1 个字符）；没有严格逐字模式，也没有代码块整块显示的例外。流式（`status` 离开 `running`）结束后立即恢复全文并停止动画，不再继续追赶。目标块切换、文本被替换/缩短（如重试）时重置进度重新揭示；截断不劈开代理对（emoji 由 `revealEnd` 合并）；推理块首帧即显示到第一个非空白字符（空文本增长到非空时同样处理），避免官方渲染器跳过空文本行。组件订阅 `visibilitychange` 与 `prefers-reduced-motion` 的 `change` 事件：页面隐藏或系统开启「减少动态效果（prefers-reduced-motion）」时立即显示全文并取消待执行帧，恢复后新分块继续逐字显示；关闭「逐字输出」时直接显示全文。只作用于正文回答与思考文本，不作用工具输出、用户消息或历史已结束消息。实现位于 `client.js` 的 `useSmoothReveal`（在已接管 `assistant-step` 的 `ThinkingStep` 内无条件调用）。
- **发送消息吸顶**：用根元素 `data-dcd-sticky-prompt="on"` 配合 CSS 选择最近一个带 `data-chat-flow-kind="user"` 或 `"steering"` 并且后面没有同级同类消息的 `flowItem`，设为 `position: sticky; top: 0; z-index: 8`。`installStickyPromptTail` 在滚动、窗口尺寸、DOM 或设置变化时比较该消息与 `[data-conversation-scroll]` 的顶部位置：消息真正贴到滚动区顶部（吸顶）时，给该 `flowItem` 加 `data-dcd-prompt-stuck="true"`，铺 `var(--dsw-alias-bg-base)` 背景与 `padding: 10px 0 6px`，覆盖整条消息（含附件缩略图与操作行），避免下方滚动内容透出重叠——任何贴顶消息都铺背景，与是否折叠无关。气泡内容超过三行时另加 `data-dcd-prompt-folded="true"`，把气泡的 `[data-message-bubble]` 设为 `box-sizing: content-box; max-height: calc(3 * (22px + var(--dsh-content-font-delta,0px)))`、`overflow-y: auto`，把气泡 `scrollTop` 设到底部并隐藏滚动条，只显示末尾三行；吸顶不改变气泡宽度。不超过三行的短消息或带图片附件的短文本只铺背景、不折叠气泡。折叠使内容高度变短后，若浏览器把滚动位置夹回新的底部导致消息不再贴顶，只要视图仍在底部（与 ChatView 的 24px 跟随阈值一致）就保持吸顶与折叠标记，避免“贴顶→缩高→位置夹回→失顶→恢复”的循环；用户离开底部向上滚动、消息未贴顶时才移除标记并恢复完整高度。后续内容不够长、推不到顶部时消息保持在原位置；关闭开关后该项样式不再匹配并清除吸顶与折叠标记。吸顶开启时另有一条 `html[data-dcd-sticky-prompt="on"] [data-conversation-scroll]{overflow-anchor:none}`：折叠会缩短内容高度，Chrome 的滚动锚定会自动改写滚动区 `scrollTop`（实测把刚贴顶的消息推回自然位置），消息失顶后插件解除折叠、高度恢复又触发锚定回位并再次贴顶，在非底部场景形成每帧循环；禁用锚定后由 ChatView 自己的底部跟随与分页锚点恢复管理滚动位置，贴顶折叠保持稳定，离开自然位置才恢复完整高度。只对消息节点设置 `overflow-anchor: none` 无效，浏览器仍会以同区其他节点为锚点调整滚动位置。
- **步骤等待与完成效果**：参照 Reasonix Studio 的 `activity` 工具步骤行（不是计划面板）。对 `[data-conversation-scroll]` 内带 `data-tool` 和 `data-state` 的官方工具行，在 `[data-disclosure-header] > [data-disclosure-row]` 末尾加状态伪元素：运行中（`data-state="running"` 或 `"preparing"`）是 11px 圆环，暖色边线旋转（`dcd-step-spin` 0.6s linear 无限循环）；完成（`data-state="ok"`）变成绿色 ✓，并以 `dcd-step-pop` 0.16s `cubic-bezier(.34,1.56,.64,1)` 从 0 放大到 1.25 再回正。为了让末尾勾不被行内 `overflow: hidden` 裁掉，把工具行的 TextShimmer 根元素设为 `flex: 1 1 auto; min-width: 0`，勾用 `margin-left: auto` 固定到行尾。`prefers-reduced-motion: reduce` 时关闭两段动画。仅作用于当前 DSH 默认 DisclosureRow 结构的工具行；没有 `data-disclosure-header` 的自定义工具视图（如 bash 原始样例卡）不受影响。因为用纯 CSS，历史已完成的工具行首次挂载也会显示绿色勾并播放一次 0.16s 回弹；错误/停止状态保持 DSH 原生显示，不额外加图标。思考行继续使用 DSH 原生 `TextShimmer` 等待效果，未替换为 Reasonix 的渐变文字扫光。

## 已移除的功能项

- **等级提示**：用户已确认不要；DSH 的消息反馈也没有「反馈被采纳 / 等级提升」的事件来源。设置页不再显示该项，旧版本保存的 `levelNotices` 字段在读取时被忽略。
- **收起时显示计划进度（以及自绘任务面板）**：用户要求任务 UI 使用 DSH 原生实现。插件不再向 `conversation.input.dock` 注册 `todo` 影子条目，原生 `TodoPanel` 负责显示计划标题、计数摘要和展开列表；设置页不再显示该项，旧版本保存的 `planProgress` 字段在读取时被忽略，相关的自绘样式、根元素标记和纯函数已移除。

## 暂未实现的想法

- **超长思考自动折叠**：用户提出“思考超过显示范围后自动折叠，是否就不影响性能”，随后确认先不做、保留这个想法，因此当前没有该设置。注意：只折叠（不渲染）长正文确实能减少浏览器 DOM 与排版量，但不会改变模型推理或生成速度；本次未实现。

## 已知实现差异与风险

- 影子条目依赖 `priority: -5` 与直接引用官方条目的 `children` / `store` / `inject`（内部机制，不是稳定公开 API）；已用 `ctx.slots.subscribe(slotName, sync)` 跟随官方条目出现/消失重新挂载，但 DSH 升级后仍可能失效。
- `steps: changed` 在结果元数据没有 `diffs` 时回退到写/编辑类工具名白名单，可能把「调用成功但没有实际改动」的编辑判为改动。
- 程序调用行（`run_code` 等）外层与 autoReview 拒绝的 fallback 行不受步骤模式控制。
- 设置页「文件改动」一行的说明仍是 Reasonix 的「输入框顶部显示『n 个文件已更改』」，真实改的是回合尾部改动卡片的显示/隐藏。
- 思考语言规则沿用 Reasonix Studio `agent.reasoning_language = "zh"` 的 `<reasoning-language>` 中文块主体，仅末句因 DSH 没有 `<response-language>` 通道而改写为“用户使用中文时最终回答使用中文，用户明确指定其他回答语言时从其要求”。Reasonix 把规则作为当轮临时块附加到用户消息；DSH 通过 `agent/pre-step` 瀑布在每个模型步骤的待发送消息末尾追加一条 `source.kind = "dsh-conversation-display:thinking-language"`、`form: "notice"` 的 user 角色提醒消息（用 `node:crypto` 的 `randomUUID()` 生成消息 ID，`{ prepend: true }` 注册以尽量在所有其他监听器之后追加）。该消息只在入口被认领或工具续步需要继续请求时追加；step 1 的空回合、`reject`、已取消、以及下游清空决策的消息列表不追加。每条提醒都会作为一条持久的 `user/message` 追加到会话日志并随之后每次请求重发，所以长工具链的上下文 token 会随步数近似二次增长（受 compaction 约束）；模型仍可能在中英之间漂移，提醒只是指令约束。与“用户明确要求用英文思考”冲突时提醒优先，属于产品取舍。客户端由 `conversation.chat.node` 的 `context` 影子渲染器隐藏该 `source.kind` 的上下文行，其他上下文行（`runtime-context`、`skill-catalog`、`agent-instructions`、mnemon 等）继续交给官方渲染器。插件卸载后监听器随 Cordis 生命周期移除；已写入历史的提醒仍保留在会话日志中，重启后不保证清除。
- 长会话里模型仍会用英文思考的原因之一是 DSH 的 pi-ai 适配器会把历史 assistant 的 `reasoning` 作为带有签名的 `thinking` 块回放给模型（同 provider、model 时保留）。插件新增 `llm/stream` 中间件：仅在 `deep-seek` 路由、`purpose === undefined`、有 `sessionId` 的常规请求上，把请求副本中“以英文为主”的历史 `reasoning` 块移除后再调用 `ctx.llm.stream(modified)` 发给模型。判断先剔除代码块、行内代码、URL，纯英文至少 12 个字母或总中英字符 ≥ 36、英文字母 ≥ 24 且中文字符占比 < 0.35 时视为英文；中文为主的 reasoning 保留。删除 reasoning 时同步删除 `source.replayState.blocks` 的对应项以保持内容与重放签名索引对齐，纯英文思考且没有正文/工具调用的 assistant 消息整条移除。此处理只影响模型收到的请求副本，不修改持久化会话日志、不翻译、不改写签名内容；用户消息、工具调用、工具结果、assistant 正文均保留。客户端隐藏提醒、系统提示词和每步提醒继续保留。实测在已加载主会话副本中，移除英文历史 thinking 后 API 正常返回，连续两步工具调用与新建会话的思考均为中文、标题生成正常。风险：`llm/stream` 的官方约定是监听器只读、不改写，这里通过不调用 `next()`、改用带 `WeakSet` 防重入标记的请求副本重新进入瀑布实现，属于不受支持的扩展点；会绕过 `preparedCall` 绑定、使外层监听器在重入时再次看到请求（标题监听器因原请求已先经过而不受影响；checkpoint 监听器会再次 flush），模型可见输入与持久化日志不是逐字一致；该处理只匹配 `deep-seek` provider，切换 provider 后不再生效；可能影响前缀缓存命中；若未来 DSH/pi-ai 改变签名或请求结构可能失效。`test/prompt.mjs` 覆盖了清理、对齐、中文保留、重入防护和筛选条件。 
- 逐字输出中回答与思考使用同一条 Reasonix `Lh` 曲线（`Ih = 5`，每帧推进剩余量的 1/5、至少 1 个字符）；模型一次到达很长时会在单帧内推进多个字符，流式结束时立即显示全文，因此不再有之前严格逐字版本结束后的续放过程。Reasonix 的 1000ms 合批器（pacer）在可见前台对每个 `reasoning`/`text` 事件立即交给 Lh；只有页面不可见时才会把同类事件排队、最多 1 秒后 flush，此时 Lh 因不可见本就立即全文。本插件页面隐藏或关闭逐字输出时也立即全文，恢复后新分块继续按 Lh 显示，因此没有额外实现一个可见时人为延迟 1 秒的队列，也不应把 `pacer` 描述为前台的固定 1 秒刷新。只处理选中的最后一个 `text`/`reasoning` 块，不处理同一节点里更早的块；DSH 流式 Markdown 渲染器在流式结束后会切换到最终整篇解析，可能有一次版面重排；文本被重试替换为非前缀内容时官方解析器也会重置并整篇重解析。逐字进度按 UTF-16 code unit 计数，只做了代理对边界保护（组合字符（grapheme cluster）内的变体选择符、ZWJ 连接符可能分到相邻两帧）。以 `<signature>` 包裹的推理文本要等闭合标签完整出现后官方推理行才会显示，逐字揭示期间会延迟挂载；只有空前缀保护对这类文本不起作用。
- 与 Reasonix `Lh` 的边界差异：Reasonix 的组件首次挂载若已有非空文本，`useState(e.length)` 会直接显示全文、长度变短时也会 snap 到全文；本插件为了让 DSH 流式开始或目标块首次出现时仍能逐字显示，首次挂载的非空流式文本从空（回答）或首个非空白字符（推理）开始追赶，文本被替换或缩短时重置进度重播。正常由空增长到非空、同目标继续增长的行为与 Lh 相同；历史已结束（非流式）文本首次挂载直接全文。
- 发送消息吸顶依赖官方 DOM 属性 `data-conversation-scroll`、`data-chat-flow-kind` 与浏览器的 `:has()`；在 DSH 0.3.0-rc.3 的隔离实例中验证过最新消息会随滚动吸在顶部。只有一种情况下该消息顶到窗口右侧：它是右对齐的用户气泡，吸顶后位于滚动区顶部右侧；会话初始只有欢迎页或无用户消息（如定时触发）时不生效。运行中插入的补充消息也会成为吸顶消息，原用户消息随即恢复普通滚动。气泡的末尾三行显示依赖官方 `[data-message-bubble]`、行高变量 `--dsh-content-font-delta`、`MutationObserver` 和脚本把 `scrollTop` 设到底部；它不截断原文，内容仍可通过气泡内滚动查看；如果官方气泡 DOM/行高变化可能失效。若消息包含附件或额外结构化块，整个气泡（含额外块）也受三行限高约束。贴顶背景覆盖整个 `flowItem`（包含附件缩略图与操作行）；若下方内容与吸顶消息文字叠在一起，先检查 `data-dcd-prompt-stuck` 是否生效、背景色是否被覆盖或 `flowItem` 宽度是否超出背景范围。折叠会缩短消息高度、改变会话内容总高度，ChatView 在底部跟随状态下会随列尺寸变化把滚动位置重置到底部；底部保持折叠就是为了让“缩高后被夹回的未贴顶”不再触发解除，避免吸顶状态每帧来回切换（超长消息缩高越多越明显）。在底部但消息顶部已滚过时，折叠后的三行可能停在视口顶部下方（内容不足以让它贴顶），这属于稳定状态；用户离开底部向上滚动才恢复完整高度。非底部场景的吸顶折叠依赖禁用滚动区浏览器滚动锚定（`overflow-anchor: none`），以避免高度变化时浏览器改写 `scrollTop` 导致状态循环；ChatView 自身的底部跟随和分页锚点恢复不受该属性影响。真实 DSH 界面（桌面端）截图不可用时，用无头 Chrome 加载真实插件代码加等价 DOM 布局复现验证：11 行短文本消息贴顶后 910ms 内属性翻转 2 次后稳定，气泡 88×86、宽度与未吸顶时一致（88），离开顶部恢复 262 高。
- 全部展开思考会明显增加 DOM 文本和滚动高度（隔离副本 117 个 flow 项实测：思考折叠时页面约 4464 个节点、滚动高度 2918px；全部预设展开后约 5090 个节点、滚动高度 22979px）。这不会增加模型上下文 token 或推理耗时（折叠只是显示策略，思考原文本来就在会话历史里），但很长的会话全部展开会增加浏览器布局与滚动开销；对话显示里可随时切回折叠预设或关闭「逐字输出」。
- 新回答分隔线依赖 DSH 内部字段 `uiSession.sessionStatus.reading`（标注 `@internal`）与主视图保留计数 `retainedBy.mainView`；分隔线插在助手节点的 `flowItem` 内部，会增加该节点高度、影响滚动锚点到该节点的落点；刷新页面后边界清空，若 Host 侧的 `readTurn` 尚未被确认推进，新基线到达后会重新画线。
- 新回答分隔线只在切换会话（或页面加载/读取基线就绪）时评估；窗口失焦后重新聚焦不触发。`folded=true` 且该未读轮次没有满足 `latestAnswer` 条件的最终回答时（例如末步同时含正文与工具调用）不显示分隔线。

## 开发与验证

- 纯函数与分隔线时序冒烟测试：`<node> test/smoke.cjs`（需要 Node ≥ 22 的 `node:assert/strict`；DSH 自带运行时 Node 24.22.3）。
- Host 端思考语言规则与界面样式注入测试：`<node> test/prompt.mjs`（需要 Node ≥ 22；检查 section 注册参数与完整提示词文本、每步 `agent/pre-step` 在末尾注入提醒、空回合/被清空决策/`reject`/取消不注入、`prepend` 选项、`llm/stream` 只移除 deep-seek 请求副本中的英文历史 reasoning 并保持重放块对齐、中文保留与重入防护、波浪线/未闭合围栏/双反引号行内代码的代码剥离、context 影子渲染器隐藏本插件提醒且转发其它上下文，并在最小 DOM 沙箱执行 `client.js` 验证实际注入的 `folded` / `open` 终端规则、吸顶与气泡三行规则、工具步骤等待圆环与完成回弹规则、不存在 `_bodyWrap`、终端规则不含遮罩或隐藏属性，以及根元素 `data-dcd-output` 与 `data-dcd-sticky-prompt` 的切换）。
- 逐字输出状态机测试：`<node> test/reveal.cjs`（最小 React Hooks 与 rAF 运行时，覆盖回答与思考同用 Lh 追赶曲线、代码块无例外、流式结束后立即恢复全文、关闭开关、`prefers-reduced-motion` 与页面隐藏/恢复的切换、按座位选择块、空推理文本增长、重试替换与目标块切换重置、emoji 代理对不劈开与卸载取消帧）。
- 发送消息吸顶行为测试：`<node> test/sticky.cjs`（最小 DOM 沙箱覆盖未吸顶不标记、贴顶后标记并滚到底部、离开吸顶恢复、再次吸顶重滚、底部视图缩高被夹回时保持折叠不反复切换、离开底部后恢复完整高度、不超过三行的短消息不折叠、关闭/重新开启开关）。
- 已在隔离的临时 web profile 中加载并验证设置页渲染、预设切换实时生效、对话回合折叠/展开。
- 测试命令：`npm test`（依次执行上述四套测试，需要 Node ≥ 22）。
