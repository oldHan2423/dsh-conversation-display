// Host 端：引导模型的思考语言直接使用简体中文，不做机器翻译。
// 1) 系统提示词与每步 user 提醒要求模型用中文思考；2) 发往 deep-seek 路由的请求副本移除历史英文思考，
//    避免长会话里回放的英文 thinking 继续把模型带偏；持久化的会话历史原文不修改。
import { randomUUID } from 'node:crypto'

export const name = 'dsh-conversation-display'

export const inject = ['systemPrompt', 'llm']

export const LANGUAGE_MESSAGE_KIND = 'dsh-conversation-display:thinking-language'

const THINKING_LANGUAGE_RULE = [
  '<reasoning-language>',
  '必须使用简体中文书写全部可见思考/推理文本：从第一个字开始就用中文，并在整轮内保持中文，即使系统提示词、工具说明、工具输出或引用的代码是英文。代码、标识符、文件路径、shell 命令和未翻译的技术术语保持原文。此要求约束可见思考文本，不覆盖用户对最终回答语言的明确要求；用户使用中文时最终回答使用中文，用户明确指定其他回答语言时从其要求。',
  '</reasoning-language>',
].join('\n')

const STEP_REMINDER = [
  '<reasoning-language>',
  '继续用简体中文思考：下一段思考的第一个字就用中文，不要用英文写思考、计划或给自己下指令。代码、标识符、文件路径、命令和未翻译的技术术语可保留原文，但分析、解释和推演必须用中文。',
  '</reasoning-language>',
].join('\n')

function createReminderMessage() {
  return {
    id: randomUUID(),
    role: 'user',
    content: [{ type: 'text', text: STEP_REMINDER }],
    source: { kind: LANGUAGE_MESSAGE_KIND, form: 'notice', summary: '思考语言：简体中文' },
  }
}

// 只改动发往模型的请求副本；持久化会话日志、显示内容和签名元数据都不改写。
const INTERNAL_REQUESTS = new WeakSet()

// 语言判定前去掉 Markdown 代码：围栏（``` 或 ~~~，可未闭合）整段跳过，行内代码（任意等长反引号）替换为空格。
function stripInlineCodeForLanguage(line) {
  let out = ''
  let i = 0
  while (i < line.length) {
    if (line.charAt(i) !== '`') {
      out += line.charAt(i)
      i += 1
      continue
    }
    const start = i
    while (i < line.length && line.charAt(i) === '`') i += 1
    const run = i - start
    let scan = i
    let end = -1
    while (scan < line.length) {
      if (line.charAt(scan) !== '`') {
        scan += 1
        continue
      }
      const closeStart = scan
      while (scan < line.length && line.charAt(scan) === '`') scan += 1
      if (scan - closeStart === run) {
        end = scan
        break
      }
    }
    // 找不到等长反引号串时按普通文本保留；找到时整段替换为空格。
    if (end === -1) out += line.slice(start, i)
    else {
      out += ' '
      i = end
    }
  }
  return out
}

function stripMarkdownCodeForLanguage(text) {
  const lines = String(text || '').split('\n')
  const kept = []
  let open = null
  for (const raw of lines) {
    const line = raw.replace(/\r$/, '')
    if (open) {
      const close = /^ {0,3}(`+|~+)[ \t]*$/.exec(line)
      if (close && close[1].charAt(0) === open.ch && close[1].length >= open.len) open = null
      kept.push(' ')
      continue
    }
    const start = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (start && !(start[1].charAt(0) === '`' && line.indexOf('`', start[0].length) !== -1)) {
      open = { ch: start[1].charAt(0), len: start[1].length }
      kept.push(' ')
      continue
    }
    kept.push(stripInlineCodeForLanguage(line))
  }
  return kept.join('\n').replace(/https?:\/\/\S+/g, ' ')
}

// 判断一个推理块是否以英文为主：先去掉代码块、行内代码和 URL，再比较中文与英文字母数量。
export function isEnglishReasoningBlock(block) {
  if (!block || block.type !== 'reasoning' || typeof block.text !== 'string') return false
  const clean = stripMarkdownCodeForLanguage(block.text)
  const cjk = (clean.match(/[\u4e00-\u9fff]/g) || []).length
  const letters = (clean.match(/[A-Za-z]/g) || []).length
  const total = cjk + letters
  if (cjk === 0) return letters >= 12
  if (total < 16) return false
  return total >= 36 && letters >= 24 && cjk / total < 0.35
}

// 返回移除英文历史 reasoning 后的消息数组；没有可移除的推理块时返回 null。
// 删除 reasoning 块时同步删除 replayState.blocks 中对应项，保持内容与重放元数据的索引对齐。
export function stripEnglishReasoningFromHistory(messages) {
  if (!Array.isArray(messages)) return null
  let changed = false
  const out = []
  for (const message of messages) {
    if (!message || message.role !== 'assistant' || !Array.isArray(message.content)) {
      out.push(message)
      continue
    }
    const replay = message.source && message.source.replayState
    const content = []
    const blocks = []
    let removed = false
    for (let i = 0; i < message.content.length; i++) {
      const block = message.content[i]
      if (isEnglishReasoningBlock(block)) {
        removed = true
        continue
      }
      content.push(block)
      if (replay && Array.isArray(replay.blocks) && i < replay.blocks.length) blocks.push(replay.blocks[i])
    }
    if (!removed) {
      out.push(message)
      continue
    }
    changed = true
    // 只有英文思考、没有正文或工具调用的 assistant 消息删除；否则保留对齐后的内容与重放块。
    if (content.length === 0) continue
    const source = replay ? { ...message.source, replayState: { ...replay, blocks } } : message.source
    out.push({ ...message, content, source })
  }
  return changed ? out : null
}

export function apply(ctx) {
  var order = ctx.systemPrompt.getSectionOrder('DEPLOYMENT_PERSONA_SUFFIX') + 1
  ctx.systemPrompt.section({
    name: 'dsh-conversation-display:thinking-language',
    order: order,
    text: THINKING_LANGUAGE_RULE,
    interpolate: false,
    retirement: '此前由 dsh-conversation-display 添加的思考语言规则不再适用。',
  })
  // prepend 抢外层：在其它监听器追加完各自的消息后再接上提醒，尽量靠近消息列表末尾；其它 prepend 监听器仍可能在其后追加。
  ctx.on('agent/pre-step', async function (payload, next) {
    var decision = await next()
    if (!decision || decision.kind !== 'enter') return decision
    if (payload && payload.signal && payload.signal.aborted) return decision
    // 已被清空或没有可发送消息的决策不追加提醒，否则会把空回合/应结束的续步变成只含提醒的模型调用。
    if (decision.messages.length === 0 && (payload.step === 1 || payload.messages.length > 0)) return decision
    var reminder = createReminderMessage()
    return Object.assign({}, decision, { messages: decision.messages.concat([reminder]) })
  }, { prepend: true })
  // 仅在 deep-seek 的 pi-ai 路由、主对话/子代理的常规模型调用上启用；标题与压缩请求有 purpose，不处理。
  // 不抢 prepend：其它监听器先在原始请求上执行，内层再切换到清理后的请求副本；INTERNAL_REQUESTS 防止重入无限递归。
  ctx.on('llm/stream', function (options, next) {
    if (!options || INTERNAL_REQUESTS.has(options)) return next()
    if (options.purpose !== undefined || options.sessionId === undefined || options.provider !== 'deep-seek') return next()
    if (!Array.isArray(options.messages)) return next()
    const messages = stripEnglishReasoningFromHistory(options.messages)
    if (!messages) return next()
    const modified = { ...options, messages }
    INTERNAL_REQUESTS.add(modified)
    return ctx.llm.stream(modified)
  })
}
