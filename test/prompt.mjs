// 运行：<node> test/prompt.mjs —— 校验 Host 端思考语言规则与客户端实际注入的样式。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import vm from 'node:vm'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const host = await import(pathToFileURL(path.join(root, 'index.js')).href)

assert.equal(host.name, 'dsh-conversation-display')
assert.deepEqual([...host.inject], ['systemPrompt', 'llm'])
assert.equal(typeof host.apply, 'function')

const sections = []
const orders = []
const listeners = new Map()
const listenerOptions = new Map()
const llmCalls = []
const nextStreamResult = Symbol('downstream-stream')
const modifiedStreamResult = Symbol('modified-stream')
const ctx = {
  llm: {
    stream(options) {
      llmCalls.push(options)
      return modifiedStreamResult
    },
  },
  systemPrompt: {
    getSectionOrder(name) {
      orders.push(name)
      if (name === 'DEPLOYMENT_PERSONA_SUFFIX') return 10200
      throw new Error('unexpected order name ' + name)
    },
    section(def) {
      sections.push(def)
      return () => {}
    },
  },
  on(event, listener, options) {
    listeners.set(event, listener)
    listenerOptions.set(event, options)
    return () => listeners.delete(event)
  },
}
host.apply(ctx)

assert.deepEqual(orders, ['DEPLOYMENT_PERSONA_SUFFIX'])
assert.equal(sections.length, 1)
const def = sections[0]
assert.equal(def.name, 'dsh-conversation-display:thinking-language')
assert.equal(def.order, 10201)
assert.equal(def.interpolate, false)
assert.equal(typeof def.text, 'string')
assert.equal(typeof def.retirement, 'string')
assert.ok(def.retirement.includes('dsh-conversation-display'))
// 主体沿用 Reasonix Studio 的 zh 提示词，仅末句适配 DSH 没有 <response-language> 的情况。
const BASE_RULE = [
  '<reasoning-language>',
  '必须使用简体中文书写全部可见思考/推理文本：从第一个字开始就用中文，并在整轮内保持中文，即使系统提示词、工具说明、工具输出或引用的代码是英文。代码、标识符、文件路径、shell 命令和未翻译的技术术语保持原文。此要求约束可见思考文本，不覆盖用户对最终回答语言的明确要求；用户使用中文时最终回答使用中文，用户明确指定其他回答语言时从其要求。',
  '</reasoning-language>',
].join('\n')
assert.equal(def.text, BASE_RULE)
assert.equal(BASE_RULE.includes('{{'), false, '不包含模板变量，配合 interpolate:false')

// 每个模型步骤（pre-step）都在消息末尾追加一条 user 角色的思考语言提醒，避免提醒一次后下一步又回到英文。
const preStep = listeners.get('agent/pre-step')
assert.equal(typeof preStep, 'function', '注册了 agent/pre-step 监听')
assert.equal(listenerOptions.get('agent/pre-step') && listenerOptions.get('agent/pre-step').prepend, true, 'prepend 抢外层，尽量把提醒追加到消息末尾')
const STEP_REMINDER = [
  '<reasoning-language>',
  '继续用简体中文思考：下一段思考的第一个字就用中文，不要用英文写思考、计划或给自己下指令。代码、标识符、文件路径、命令和未翻译的技术术语可保留原文，但分析、解释和推演必须用中文。',
  '</reasoning-language>',
].join('\n')
function assertReminder(message) {
  assert.equal(message.role, 'user')
  assert.equal(message.content.length, 1)
  assert.equal(message.content[0].type, 'text')
  assert.equal(message.content[0].text, STEP_REMINDER)
  assert.equal(message.source.kind, host.LANGUAGE_MESSAGE_KIND)
  assert.equal(message.source.form, 'notice')
  assert.equal(typeof message.id, 'string')
  assert.ok(message.id.length > 8)
}
const claimed = [{ id: 'u1', role: 'user', content: [{ type: 'text', text: '你好' }], source: { kind: 'user' } }]
const enterDecision = { kind: 'enter', messages: claimed }
const first = await preStep({ step: 1, turn: 1, messages: claimed }, async () => enterDecision)
assert.equal(enterDecision.messages.length, 1, '不修改原决策的消息数组')
assert.equal(first.kind, 'enter')
assert.equal(first.messages.length, 2)
assert.equal(first.messages[0], claimed[0])
assertReminder(first.messages[1])
// 工具调用后的下一步（step > 1，可能没有新的人类消息）同样追加提醒，并生成新的消息 ID。
const second = await preStep({ step: 2, turn: 1, messages: [] }, async () => ({ kind: 'enter', messages: [] }))
assert.equal(second.messages.length, 1)
assertReminder(second.messages[0])
assert.notEqual(first.messages[1].id, second.messages[0].id, '每个步骤生成独立的提醒消息')
// 已有消息的后续步骤把提醒放在末尾。
const third = await preStep({ step: 3, turn: 1, messages: [] }, async () => ({ kind: 'enter', messages: [{ id: 'ctx1', role: 'user', content: [{ type: 'text', text: 'runtime context' }], source: { kind: 'runtime-context' } }] }))
assert.equal(third.messages.length, 2)
assert.equal(third.messages[0].id, 'ctx1')
assertReminder(third.messages[1])
// 空回合（step 1 且没有任何待发送消息）不追加提醒，否则会把空回合变成一次模型调用。
const empty = { kind: 'enter', messages: [] }
assert.equal(await preStep({ step: 1, turn: 2, messages: [] }, async () => empty), empty)
// step > 1、有被认领的消息，但下游监听器把决策清空：应保持为空，不再追加提醒把回合拉成一次空请求。
const cleared = { kind: 'enter', messages: [] }
assert.equal(await preStep({ step: 2, turn: 1, messages: claimed }, async () => cleared), cleared)
assert.equal(cleared.messages.length, 0)
// reject 决策与已取消的步骤不追加。
const rejected = { kind: 'reject' }
assert.equal(await preStep({ step: 1, turn: 3, messages: claimed }, async () => rejected), rejected)
const aborted = { kind: 'enter', messages: claimed }
const controller = new AbortController()
controller.abort()
assert.equal(await preStep({ step: 2, turn: 1, messages: [], signal: controller.signal }, async () => aborted), aborted)
assert.equal(aborted.messages.length, 1)

// llm/stream：对 deep-seek 路由的常规模型请求，发往模型的副本移除历史英文 reasoning；原消息与中文 reasoning 保留。
const llmStream = listeners.get('llm/stream')
assert.equal(typeof llmStream, 'function', '注册了 llm/stream 中间件')
assert.equal(listenerOptions.get('llm/stream'), undefined, '不要 prepend 抢在外层监听器之前')
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: 'We need inspect the code and check every requirement before editing the files.' }), true)
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: '现在检查代码，确认验收条件，再决定是否修改文件。' }), false)
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: '检查 `getSnapshot` 和 `installThinkingTakeover` 以及 `data-chat-flow-kind` 的用法。' }), false)
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: '```ts\nconst userMessage = renderUserMessage()\n```' }), false)
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: '中文的推导说明写在这里。\n~~~ts\nconst userMessage = renderUserMessage()\n~~~\n最后再总结一下结论。' }), false, '波浪线围栏也按代码处理')
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: '中文的推导说明写在这里。\n```ts\nconst userMessage = renderUserMessage()\n还没有闭合的代码块也一直延伸到文末。' }), false, '未闭合围栏也按代码处理')
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: '检查 ``renderUserMessage(withSymbols)`` 和 ```getSnapshot()``` 的用法。' }), false, '双反引号行内代码也按代码处理')
assert.equal(host.isEnglishReasoningBlock({ type: 'reasoning', text: 'Let me think.' }), false)
assert.equal(host.isEnglishReasoningBlock({ type: 'text', text: 'We need inspect the code and check every requirement.' }), false)
const englishReasoning = { type: 'reasoning', text: 'We need inspect the code and check every requirement before editing the files. Let us walk through all the regressions one by one.' }
const chineseReasoning = { type: 'reasoning', text: '现在检查代码，确认验收条件，再决定是否修改文件。这样处理最稳妥。' }
const answerText = { type: 'text', text: '已处理。' }
const toolCall = { type: 'tool-call', id: 'call-1', name: 'read', arguments: '{"file_path":"a.ts"}' }
const replayBlock = type => ({ type, thinkingSignature: 'sig-' + type })
const replayResponse = stopReason => ({ kind: 'pi-ai', version: 2, api: 'anthropic-messages', provider: 'deep-seek', model: 'm', stopReason })
const oldAssistant = {
  id: 'a1', role: 'assistant', content: [englishReasoning, answerText, toolCall],
  source: { kind: 'model', provider: 'deep-seek', model: 'm', replayState: { response: replayResponse('toolUse'), blocks: [replayBlock('reasoning'), replayBlock('text'), replayBlock('tool-call')] } },
}
const chineseAssistant = {
  id: 'a2', role: 'assistant', content: [chineseReasoning, answerText],
  source: { kind: 'model', provider: 'deep-seek', model: 'm', replayState: { response: replayResponse('stop'), blocks: [replayBlock('reasoning'), replayBlock('text')] } },
}
const englishOnlyAssistant = {
  id: 'a3', role: 'assistant', content: [englishReasoning],
  source: { kind: 'model', provider: 'deep-seek', model: 'm', replayState: { response: replayResponse('stop'), blocks: [replayBlock('reasoning')] } },
}
const userMessage = { id: 'u1', role: 'user', content: [{ type: 'text', text: '继续' }], source: { kind: 'user' } }
const toolMessage = { id: 't1', role: 'tool', content: [{ type: 'text', text: 'ok' }], toolCallId: 'call-1', source: { kind: 'tool' } }
const originalMessages = [userMessage, oldAssistant, toolMessage, chineseAssistant, englishOnlyAssistant]
const requestOptions = { provider: 'deep-seek', model: 'm', sessionId: 's1', messages: originalMessages }
let nextCalls = 0
const nextSpy = () => { nextCalls += 1; return nextStreamResult }
const sanitizedResult = llmStream(requestOptions, nextSpy)
assert.equal(sanitizedResult, modifiedStreamResult, '有英文历史思考时改走清理后的请求副本')
assert.equal(nextCalls, 0, '原请求不会被交给下游重复发一次')
assert.equal(llmCalls.length, 1)
const modified = llmCalls[0]
assert.notEqual(modified, requestOptions)
assert.equal(originalMessages.length, 5, '不修改原消息数组')
assert.equal(originalMessages[1], oldAssistant)
assert.equal(oldAssistant.content.length, 3, '不修改原 assistant 消息内容')
assert.equal(oldAssistant.source.replayState.blocks.length, 3)
assert.equal(modified.provider, 'deep-seek')
assert.equal(modified.sessionId, 's1')
assert.equal(modified.messages.length, 4, '纯英文思考且无正文的 assistant 消息被移除')
assert.equal(modified.messages[0], userMessage)
assert.equal(modified.messages[1].id, 'a1')
assert.deepEqual(Array.from(modified.messages[1].content), [answerText, toolCall])
assert.deepEqual(Array.from(modified.messages[1].source.replayState.blocks), [replayBlock('text'), replayBlock('tool-call')], 'reasoning 的重放块同步移除，索引对齐')
assert.equal(modified.messages[1].source.replayState.response, oldAssistant.source.replayState.response)
assert.equal(modified.messages[2], toolMessage)
assert.equal(modified.messages[3], chineseAssistant, '以中文为主的 reasoning 保留，含原文与重放状态')
// 重入防护：清理后的请求再次经过 llm/stream 时直接交给下游，不再递归创建副本。
const passedThrough = llmStream(modified, nextSpy)
assert.equal(passedThrough, nextStreamResult)
assert.equal(nextCalls, 1)
assert.equal(llmCalls.length, 1)
// 没有英文历史思考时不替换请求。
const chineseOnly = { ...requestOptions, messages: [userMessage, chineseAssistant] }
assert.equal(llmStream(chineseOnly, nextSpy), nextStreamResult)
assert.equal(llmCalls.length, 1)
assert.equal(nextCalls, 2)
// 其它 provider、有 purpose 的标题/压缩请求、以及没有 sessionId 的一次性请求都不处理。
assert.equal(llmStream({ ...requestOptions, provider: 'other' }, nextSpy), nextStreamResult)
assert.equal(llmStream({ ...requestOptions, purpose: 'session-title' }, nextSpy), nextStreamResult)
assert.equal(llmStream({ ...requestOptions, purpose: 'compaction' }, nextSpy), nextStreamResult)
assert.equal(llmStream({ ...requestOptions, sessionId: undefined }, nextSpy), nextStreamResult)
assert.equal(llmCalls.length, 1)
assert.equal(nextCalls, 6)
assert.equal(host.stripEnglishReasoningFromHistory([userMessage, chineseAssistant]), null)
assert.equal(host.stripEnglishReasoningFromHistory(null), null)

// 在最小 DOM 沙箱里执行客户端入口，读取实际注入 <head> 的样式。
let definition
const capturedStyles = []
const rootDataset = {}
const document = {
  documentElement: { dataset: rootDataset },
  head: { appendChild(el) { capturedStyles.push(el) } },
  createElement() { return { dataset: {}, textContent: '', remove() {} } },
  addEventListener() {},
  removeEventListener() {},
  visibilityState: 'visible',
}
const localStorage = { getItem: () => null, setItem() {} }
const windowObj = {
  __ModuleLoader__: { load(d) { definition = d } },
  localStorage,
  matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} } },
  requestAnimationFrame() { return 0 },
  cancelAnimationFrame() {},
}
const sandbox = { window: windowObj, document, console, requestAnimationFrame: windowObj.requestAnimationFrame, cancelAnimationFrame: windowObj.cancelAnimationFrame }
vm.createContext(sandbox)
vm.runInContext(readFileSync(path.join(root, 'client.js'), 'utf8'), sandbox)
const ReactStub = {
  Fragment: 'Fragment',
  createElement(type, props, ...children) { return { type, props: Object.assign({}, props || {}, { children }) } },
  useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
  useRef(initial) { return { current: initial } },
  useEffect() {},
}
const app = definition.factory(name => { if (name === 'react') return ReactStub; throw new Error('unexpected module ' + name) })

const entries = {
  'conversation.chat.node': [
    { component: function Official() { return null }, options: { key: 'assistant-step', priority: 0 } },
    { component: function OfficialTool() { return null }, options: { key: 'tool-call', priority: 0 } },
    { component: function OfficialContext() { return null }, options: { key: 'context', priority: 0 } },
  ],
  'conversation.chat.flow': [], 'settings.section': [], 'conversation.input.dock': [],
}
const slots = {
  entries(name) { return (entries[name] ||= []) },
  subscribe() { return () => {} },
  register(options, component) {
    const list = (entries[options.name] ||= [])
    const entry = { component, options }
    list.push(entry)
    return () => { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1) }
  },
  inject(_name, cb) { const d = cb(); return typeof d === 'function' ? d : () => {} },
}
const disposers = []
app.apply({
  slots,
  effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
  inject(deps, cb) {
    if (Array.isArray(deps) && deps[0] === 'uiSession.sessionStatus') {
      cb({ get() { return undefined }, effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) } })
    }
  },
  get() { return undefined },
})
const style = capturedStyles.find(s => s.dataset.plugin === 'dsh-conversation-display')
assert.ok(style, '已注入插件样式')
const css = String(style.textContent)
assert.equal(css.includes('_bodyWrap'), false, '不得再按 _bodyWrap 限高整个工具展开区')
const terminalRules = css.match(/[^{}]*\[data-terminal-output\][^{}]*\{[^{}]*\}/g) || []
assert.equal(terminalRules.length, 2, '只应有 folded 与 open 两条终端输出规则')
const folded = terminalRules.find(r => r.includes('data-dcd-output="folded"'))
const open = terminalRules.find(r => r.includes('data-dcd-output="open"'))
assert.ok(folded && open, '包含限高与完整两条规则')
assert.match(folded, /\[data-inspect-scope\]\s+\[data-terminal\]\s+\[data-terminal-output\]/)
assert.match(folded, /max-height:\s*6rem/)
assert.match(folded, /overflow-y:\s*auto/)
assert.match(open, /max-height:\s*none/)
for (const rule of terminalRules) {
  assert.equal(/mask-image|mask:|overflow[^;}]*hidden|overflow[^;}]*clip/.test(rule), false, '终端输出规则不遮挡或隐藏内容: ' + rule)
}
const stickyRule = (css.match(/[^{}]*\[data-chat-flow-kind="user"\][^{}]*\{[^{}]*\}/g) || [])
  .find(r => r.includes('data-dcd-sticky-prompt') && /position:\s*sticky/.test(r))
assert.ok(stickyRule, '存在发送消息吸顶规则')
assert.match(stickyRule, /data-dcd-sticky-prompt="on"/)
assert.match(stickyRule, /data-conversation-scroll/)
assert.match(stickyRule, /data-chat-flow-kind="steering"/)
assert.match(stickyRule, /position:\s*sticky/)
assert.match(stickyRule, /top:\s*0/)
assert.match(stickyRule, /z-index:\s*8/)
assert.match(stickyRule, /:not\(:has\(~\s*:is\(\[data-chat-flow-kind="user"\],\s*\[data-chat-flow-kind="steering"\]\)\)\)/, '只让最近一条用户/补充消息吸顶')
assert.equal(stickyRule.includes('data-dcd-prompt-stuck'), false, '吸顶定位规则不依赖吸顶标记')
assert.equal(/background:|padding:/.test(stickyRule), false, '未吸顶时不改内边距与背景')
assert.equal(/overflow[^;}]*hidden|visibility:\s*hidden|display:\s*none/.test(stickyRule), false, '吸顶不隐藏内容')
const noAnchorRule = (css.match(/[^{}]*\{[^{}]*\}/g) || [])
  .find(r => r.includes('data-conversation-scroll') && /overflow-anchor:\s*none/.test(r))
assert.ok(noAnchorRule, '吸顶开启时禁用滚动区滚动锚定，避免折叠后 scrollTop 被浏览器改写导致振荡')
assert.match(noAnchorRule, /data-dcd-sticky-prompt="on"/, '仅在吸顶开启时禁用滚动锚定')
const stuckRules = (css.match(/[^{}]*\[data-chat-flow-kind="user"\][^{}]*\{[^{}]*\}/g) || [])
  .filter(r => r.includes('data-dcd-sticky-prompt="on"') && r.includes('[data-dcd-prompt-stuck="true"]'))
const stuckBackdrop = stuckRules.find(r => r.includes('background:'))
assert.ok(stuckBackdrop, '吸顶状态规则')
assert.match(stuckBackdrop, /background:\s*var\(--dsw-alias-bg-base/)
assert.match(stuckBackdrop, /padding:\s*10px 0 6px/)
assert.equal(stuckRules.length, 1, '贴顶状态只负责铺不透明背景，不因是否折叠而缺席')
assert.equal(stuckBackdrop.includes('[data-dcd-prompt-folded]'), false, '背景规则对短消息同样生效，避免与下方文字重叠')
const foldedRules = (css.match(/[^{}]*\[data-chat-flow-kind="user"\][^{}]*\{[^{}]*\}/g) || [])
  .filter(r => r.includes('data-dcd-sticky-prompt="on"') && r.includes('[data-dcd-prompt-folded="true"]'))
const stickyTailRules = foldedRules.filter(r => r.includes('[data-message-bubble]'))
assert.equal(stickyTailRules.length, 2, '包含长消息限高与隐藏滚动条两条规则')
const tailClamp = stickyTailRules.find(r => !r.includes('::-webkit-scrollbar'))
assert.ok(tailClamp, '包含用户气泡尾部三行规则')
assert.match(tailClamp, /data-conversation-scroll/)
assert.match(tailClamp, /:not\(:has\(~\s*:is\(\[data-chat-flow-kind="user"\],\s*\[data-chat-flow-kind="steering"\]\)\)\)/, '只对最近一条用户/补充消息限高')
assert.match(tailClamp, /\[data-dcd-prompt-folded="true"\]\s*\[data-message-bubble\]/, '只在折叠状态限高')
assert.match(tailClamp, /\[data-message-bubble\]\{[^}]*box-sizing:\s*content-box[^}]*max-height:\s*calc\(3\s*\*\s*\(22px \+ var\(--dsh-content-font-delta,0px\)\)\)/)
assert.match(tailClamp, /overflow-y:\s*auto/)
assert.match(tailClamp, /scrollbar-width:\s*none/)
const tailScrollbar = stickyTailRules.find(r => r.includes('::-webkit-scrollbar'))
assert.ok(tailScrollbar, '隐藏气泡滚动条')
assert.match(tailScrollbar, /display:\s*none/)
assert.ok(css.includes('@keyframes dcd-step-spin'), '步骤等待圆环动画')
assert.ok(css.includes('@keyframes dcd-step-pop'), '步骤完成勾回弹动画')
assert.match(css, /\[data-tool\]\[data-state="running"\][^{}]*\[data-disclosure-row\]::after\{[^}]*width:\s*11px[^}]*animation:\s*dcd-step-spin \.6s linear infinite/)
assert.match(css, /\[data-tool\]\[data-state="ok"\][^{}]*\[data-disclosure-row\]::after\{[^}]*animation:\s*dcd-step-pop \.16s cubic-bezier\(\.34,1\.56,\.64,1\) both/)
assert.match(css, /prefers-reduced-motion:reduce[^{}]*\{[^}]*dcd-step-spin|prefers-reduced-motion:reduce[^{}]*\{[^}]*\[data-tool\]\[data-state="running"\][^}]*animation:none/, '减少动态效果时停用步骤状态动画')
assert.equal(rootDataset.dcdOutput, 'folded', '默认 output 模式为 folded')
app.__test.setPart('output', 'open')
assert.equal(rootDataset.dcdOutput, 'open', '切到完整后根标记同步为 open')
app.__test.setPart('output', 'folded')
assert.equal(rootDataset.dcdOutput, 'folded', '切回限高后根标记同步为 folded')
assert.equal(rootDataset.dcdChangedFiles, 'on')
assert.equal(rootDataset.dcdStickyPrompt, 'on', '发送消息吸顶默认开启')
app.__test.patchState({ stickyPrompt: false })
assert.equal(rootDataset.dcdStickyPrompt, 'off', '关闭吸顶后根标记同步为 off')
app.__test.patchState({ stickyPrompt: true })
assert.equal(rootDataset.dcdStickyPrompt, 'on')
// 任务计划 UI 用 DSH 原生实现：不再向 conversation.input.dock 注册 todo 影子条目，插件样式也不含自绘计划进度／任务面板类名。
assert.deepEqual(entries['conversation.input.dock'], [], '不得替换原生任务计划面板')
assert.equal(css.includes('.dcd-todo'), false, '不注入自绘任务面板样式')
assert.equal(css.includes('.dcd-plan'), false, '不注入自绘计划进度样式')
assert.equal('dcdPlanProgress' in rootDataset, false, '根元素不再写入已移除的计划进度标记')
assert.equal(Object.prototype.hasOwnProperty.call(app.__test.DEFAULTS, 'planProgress'), false)
assert.equal(typeof app.__test.normalizeTodos, 'undefined')
assert.equal(typeof app.__test.planCounts, 'undefined')

// 宿主端每步注入的思考语言提醒消息由 context 影子渲染器隐藏，其它上下文消息仍交给官方渲染器。
const contextEntries = entries['conversation.chat.node'].filter(e => e.options.key === 'context')
const contextShadow = contextEntries.find(e => (e.options.priority || 0) === -5)
const officialContext = contextEntries.find(e => (e.options.priority || 0) === 0)
assert.ok(contextShadow && typeof contextShadow.component === 'function', '注册了 context 影子渲染器')
const hidden = contextShadow.component({ node: { key: 'c1', kind: 'context', data: { source: { kind: host.LANGUAGE_MESSAGE_KIND, form: 'notice' } } } })
assert.equal(hidden, null, '思考语言提醒上下文消息不渲染')
const otherContext = { node: { key: 'c2', kind: 'context', data: { source: { kind: 'runtime-context' } } }, t: k => k }
const shown = contextShadow.component(otherContext)
assert.ok(shown && shown.type === officialContext.component, '其它上下文消息仍由官方渲染器渲染')
assert.equal(shown.props.node, otherContext.node)
assert.equal(shown.props.t, otherContext.t)

console.log('dsh-conversation-display prompt: all assertions passed')
