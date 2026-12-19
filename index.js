import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'

export const name = 'prompt-enhancer'
export const inject = ['webServer', 'llm', 'agents']

const API_PREFIX = '/prompt-enhancer-api'
const LLM_TIMEOUT_MS = 20000
const MAX_LLM_OUTPUT_CHARS = 12000
const MAX_LAST_SESSIONS = 40

const META_PROMPT = [
  '你是一位资深提示词工程师（prompt engineer）。你的唯一任务：把用户给出的“原始请求”改写为一份更清晰、更完整、更容易被 AI 准确执行的高质量提示词。',
  '',
  '必须遵守的规则：',
  '1. 保留原意：不改变用户的任务目标、范围、语气强度和关键限定条件；不新增用户没有提出的需求。',
  '2. 不编造事实：不得编造用户未提供的业务事实、数据、日期、名称、引用或约束。原始请求中缺失但会影响回答质量的信息，用【待补充：具体问题】占位，或写成“如未提供，则先说明假设”。',
  '3. 结构化补全：按需组织以下要素（简单任务可裁剪，不要为凑结构而啰嗦）——角色（让 AI 以什么专家视角作答）、目标（要解决的核心问题/要交付的结果）、背景与输入（用户已给的信息）、约束（边界、禁止项、需保持的原意）、输出格式（语言、结构、长度、是否需要表格/代码/步骤）、验收标准（怎样算答得好、可执行、可验证）。',
  '4. 语言：增强后的提示词必须与原始请求使用同一种语言（中文输入→中文输出，英文输入→英文输出）。',
  '5. 保持用户提供的代码、命令、文件路径、URL、专有名词、引用文本原样，不得改写。',
  '6. 如果原始请求本身已经很完整，只需做轻度整理与补充验收标准，不要过度扩写；如果只是问候、寒暄或极短的确认（如“你好”“继续”），原样保留或仅极轻微补全。',
  '7. 不要回答原始请求本身，不要提问，不要输出解释、前言或 Markdown 代码围栏；只输出增强后的提示词正文。',
  '8. 增强后的长度控制在原始请求的 1~3 倍以内（原文较长时优先保清晰，不要重复原文）。',
  '',
  '输出格式建议（Markdown，按需取舍）：',
  '## 角色',
  '## 目标',
  '## 背景与输入',
  '## 约束',
  '## 输出格式',
  '## 验收标准',
].join('\n')

function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}
function storageDir() {
  return path.join(dshHome(), 'storages', 'prompt-enhancer')
}
function statePath() {
  return path.join(storageDir(), 'state.json')
}

function emptyState() {
  return { version: 1, enabled: false, lastBySession: {}, updatedAt: 0 }
}
function normalizeState(raw) {
  const st = emptyState()
  if (raw && typeof raw === 'object') {
    if (typeof raw.enabled === 'boolean') st.enabled = raw.enabled
    if (raw.lastBySession && typeof raw.lastBySession === 'object' && !Array.isArray(raw.lastBySession)) {
      for (const [k, v] of Object.entries(raw.lastBySession)) {
        if (v && typeof v === 'object') st.lastBySession[k] = v
      }
    }
    if (typeof raw.updatedAt === 'number') st.updatedAt = raw.updatedAt
  }
  return st
}
function readState() {
  try {
    const txt = fs.readFileSync(statePath(), 'utf8')
    return normalizeState(JSON.parse(txt))
  } catch {
    return emptyState()
  }
}
function writeState(st) {
  const dir = storageDir()
  fs.mkdirSync(dir, { recursive: true })
  const file = statePath()
  const tmp = file + '.' + process.pid + '.tmp'
  st.updatedAt = Date.now()
  // 控制 lastBySession 大小：仅保留最近 MAX_LAST_SESSIONS 个会话
  const entries = Object.entries(st.lastBySession).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
  st.lastBySession = Object.fromEntries(entries.slice(0, MAX_LAST_SESSIONS))
  fs.writeFileSync(tmp, JSON.stringify(st, null, 2), 'utf8')
  fs.renameSync(tmp, file)
}

function sendJson(res, status, body) {
  try {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
    res.end(JSON.stringify(body))
  } catch { /* ignore */ }
}
function readBody(req, limit = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > limit) { reject(new Error('body too large')); try { req.destroy() } catch {}; return }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

function isSubagent(agent) {
  try { return agent?.session?.header?.origin === 'subagent' } catch { return false }
}

function extractText(msg) {
  if (!msg || !Array.isArray(msg.content)) return ''
  return msg.content.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n').trim()
}
function isAlreadyEnhanced(text) {
  return text.startsWith('【提示词增强已开启】')
}

function pickTargetMessage(messages) {
  if (!Array.isArray(messages)) return null
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (m && m.role === 'user' && m.source && m.source.kind === 'user') return m
  }
  return null
}

function buildCombined(enhanced, original) {
  return [
    '【提示词增强已开启】以下内容由 DSH「提示词增强」插件在发送前自动生成：基于用户原始输入补全了角色、目标、约束、输出格式与验收标准，未添加用户未提及的业务事实。请优先按增强版理解任务；用户原始输入附于文末供核对。',
    '',
    '════ 增强后的提示词 ════',
    enhanced,
    '',
    '════ 用户原始输入（未修改）════',
    original,
  ].join('\n')
}

function stripFences(s) {
  let t = (s || '').replace(/^\s+/, '').replace(/\s+$/, '')
  const fence = /^```[a-zA-Z0-9_-]*\n([\s\S]*?)\n```\s*$/
  const m = t.match(fence)
  if (m) t = m[1].trim()
  t = t.replace(/^(增强后的提示词|增强后的Prompt|增强后的提示词如下|Enhanced prompt)\s*[:：]\s*/i, '')
  t = t.replace(/\n{3,}/g, '\n\n').trim()
  return t
}

function fallbackTemplate(original) {
  const zh = /[\u4e00-\u9fff]/.test(original)
  if (zh) {
    return [
      '## 角色',
      '你是一位【待补充：与任务最匹配的领域】的资深专家，请以该领域的专业视角完成下面的任务。',
      '',
      '## 目标',
      '请直接解决用户原始输入中提出的诉求，给出可执行、可验证的答案或结果。',
      '',
      '## 背景与输入',
      '用户原始请求见下方「用户原始输入」；已知事实仅限其中提供的内容。',
      '',
      '## 约束',
      '- 严格保持原始意图不变，不偏离、不扩大或缩小任务范围。',
      '- 不得编造用户未提供的数字、事实、引用或业务信息；缺失信息用【待补充：…】标出，或明确说明假设。',
      '- 先给结论/结果，再给必要的依据或步骤；简洁、不啰嗦。',
      '',
      '## 输出格式',
      '- 使用与原始输入相同的语言回答。',
      '- 结构化呈现（标题、要点列表、表格按需），代码或命令使用代码块。',
      '- 若任务不明确，先列出关键假设，再在假设下给出最佳答案。',
      '',
      '## 验收标准',
      '- 回复直接回应「目标」中的每一项诉求，且不包含原始输入以外的虚构事实。',
      '- 结论可执行：给出明确答案、步骤或可复制的结果，并说明关键依据。',
    ].join('\n')
  }
  return [
    '## Role',
    'You are a senior expert in 【to be filled: the most relevant domain】. Complete the task below from that professional perspective.',
    '',
    '## Goal',
    'Directly resolve the request in the user original input and deliver an actionable, verifiable answer or result.',
    '',
    '## Context & Input',
    'The user original request is in the User Original Input section below; the only known facts are those provided there.',
    '',
    '## Constraints',
    '- Preserve the original intent exactly; do not broaden, narrow, or drift from the task.',
    '- Do not invent numbers, facts, citations, or business information the user did not provide; mark missing information as 【to be filled: ...】 or state assumptions explicitly.',
    '- Lead with the conclusion/result, then the necessary rationale or steps; stay concise.',
    '',
    '## Output Format',
    '- Answer in the same language as the original input.',
    '- Use structure as needed (headings, bullet lists, tables); put code or commands in code blocks.',
    '- If the task is ambiguous, list key assumptions first and then give the best answer under them.',
    '',
    '## Acceptance Criteria',
    '- The reply addresses every item in Goal and contains no fabricated facts beyond the original input.',
    '- The result is actionable: a clear answer, steps, or copy-ready output with key rationale.',
  ].join('\n')
}

function withTimeout(signal, ms) {
  const ctrl = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; try { ctrl.abort() } catch {} }, ms)
  const onAbort = () => { try { ctrl.abort() } catch {} }
  if (signal) {
    if (signal.aborted) onAbort()
    else signal.addEventListener('abort', onAbort, { once: true })
  }
  return {
    signal: ctrl.signal,
    isTimedOut: () => timedOut,
    dispose() { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort) },
  }
}

function resolveRoute(payload) {
  const ms = payload && payload.modelSelection
  if (ms && typeof ms.provider === 'string' && typeof ms.model === 'string') {
    return { provider: ms.provider, model: ms.model, reasoningEffort: ms.reasoningEffort }
  }
  return null
}

async function enhanceWithLlm(ctx, original, route, sessionId, signal) {
  const llm = (ctx && typeof ctx.get === 'function' ? ctx.get('llm') : undefined) || (ctx && ctx.llm)
  if (!llm || typeof llm.prepareCall !== 'function') throw new Error('LLM 服务不可用')
  if (!route || !route.provider || !route.model) throw new Error('未找到当前会话的模型选择')
  const t = withTimeout(signal, LLM_TIMEOUT_MS)
  try {
    const cfg = { provider: route.provider, model: route.model, maxTokens: 1600 }
    const call = await llm.prepareCall(cfg, t.signal, (controls) => ({ ...controls }))
    const messages = [{
      id: crypto.randomUUID(),
      role: 'user',
      content: [{ type: 'text', text: '请按系统要求增强下面这段用户提示词（位于 <<< 与 >>> 之间），只输出增强后的提示词正文：\n<<<\n' + original + '\n>>>' }],
      source: { kind: 'prompt-enhancer' },
    }]
    const options = {
      ...call.config,
      messages,
      system: META_PROMPT,
      sessionId,
      purpose: 'prompt-enhancer',
      signal: t.signal,
    }
    let text = ''
    let blockText = []
    let finish = null
    for await (const chunk of call.stream(options)) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') text += chunk.text
      else if (chunk.type === 'block-end' && chunk.block && chunk.block.type === 'text' && typeof chunk.block.text === 'string') blockText.push(chunk.block.text)
      else if (chunk.type === 'finish') finish = chunk.reason
    }
    if (finish && finish.kind && finish.kind !== 'stop' && finish.kind !== 'max-tokens') {
      const msg = finish.failure && finish.failure.message ? finish.failure.message : ''
      throw new Error('LLM 结束状态异常: ' + finish.kind + (msg ? ' - ' + msg : ''))
    }
    const out = stripFences(text || blockText.join(''))
    if (!out || out.length < 8) throw new Error('LLM 返回内容为空')
    if (out.length > MAX_LLM_OUTPUT_CHARS) throw new Error('LLM 返回内容过长')
    return { text: out, provider: route.provider, model: route.model }
  } finally {
    t.dispose()
  }
}

async function enhance(ctx, opts) {
  const { original, route, sessionId, signal } = opts
  try {
    const r = await enhanceWithLlm(ctx, original, route, sessionId, signal)
    return { enhanced: r.text, mode: 'llm', provider: r.provider, model: r.model, error: null }
  } catch (err) {
    const detail = err && err.message ? String(err.message) : String(err)
    if (signal && signal.aborted) return { enhanced: fallbackTemplate(original), mode: 'template', provider: route?.provider || null, model: route?.model || null, error: '调用被中止，已使用模板兜底: ' + detail }
    return { enhanced: fallbackTemplate(original), mode: 'template', provider: route?.provider || null, model: route?.model || null, error: detail }
  }
}

export function apply(ctx) {
  const log = (level, ...args) => { try { console[level]('[prompt-enhancer]', ...args) } catch {} }

  // 1) 宿主侧：在 agent/pre-step 拦截用户原始消息，替换为增强版（原文保留在消息末尾）
  ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next()
    try {
      if (!decision || decision.kind !== 'enter') return decision
      if (payload && payload.signal && payload.signal.aborted) return decision
      const st = readState()
      if (!st.enabled) return decision
      const agent = payload && payload.agent
      if (isSubagent(agent)) return decision
      const msgs = decision.messages || (payload && payload.messages) || []
      const target = pickTargetMessage(msgs)
      if (!target) return decision
      const original = extractText(target)
      if (!original || original.length < 2 || isAlreadyEnhanced(original)) return decision
      const sessionId = (agent && agent.id) || path.basename(String((payload && payload.sessionId) || 'unknown-session'))
      const route = resolveRoute(payload)
      const result = await enhance(ctx, { original, route, sessionId, signal: payload && payload.signal })
      if (payload && payload.signal && payload.signal.aborted) return decision
      const combined = buildCombined(result.enhanced, original)
      const nextMsg = { ...target, content: [{ type: 'text', text: combined }, ...(Array.isArray(target.content) ? target.content.filter((b) => b && b.type !== 'text') : [])] }
      const nextMessages = msgs.map((m) => (m === target ? nextMsg : m))
      // 记录最近一次增强，供客户端展示/追溯
      const fresh = readState()
      fresh.lastBySession[sessionId] = {
        at: Date.now(),
        mode: result.mode,
        provider: result.provider,
        model: result.model,
        original,
        enhanced: result.enhanced,
        error: result.error,
        chars: combined.length,
      }
      try { writeState(fresh) } catch (e) { log('warn', '记录上次增强失败:', e && e.message) }
      log('info', 'enhanced session=' + sessionId + ' mode=' + result.mode + (result.error ? ' fallback=' + result.error : '') + ' orig=' + original.length + ' chars')
      return { ...decision, messages: nextMessages }
    } catch (err) {
      log('warn', 'pre-step 处理失败，保持原始消息:', err && err.message)
      return decision
    }
  })

  // 2) 宿主侧：状态/开关/预览/上次增强 的本地 HTTP 接口（同源、端口无关）
  const handler = async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://localhost')
      let pathname = url.pathname
      if (pathname.startsWith(API_PREFIX)) pathname = pathname.slice(API_PREFIX.length) || '/'
      const session = url.searchParams.get('session') || ''
      const method = (req.method || 'GET').toUpperCase()

      if (pathname === '/state' && method === 'GET') {
        const st = readState()
        sendJson(res, 200, { ok: true, enabled: st.enabled, session, last: session ? (st.lastBySession[session] || null) : null, updatedAt: st.updatedAt })
        return
      }
      if (pathname === '/toggle' && method === 'POST') {
        const raw = await readBody(req)
        let body = {}
        try { body = raw ? JSON.parse(raw) : {} } catch { sendJson(res, 400, { ok: false, error: 'invalid json' }); return }
        const st = readState()
        if (typeof body.enabled === 'boolean') st.enabled = body.enabled
        else st.enabled = !st.enabled
        writeState(st)
        const sid = typeof body.session === 'string' ? body.session : session
        sendJson(res, 200, { ok: true, enabled: st.enabled, session: sid, last: sid ? (st.lastBySession[sid] || null) : null, updatedAt: st.updatedAt })
        return
      }
      if (pathname === '/last' && method === 'GET') {
        const st = readState()
        sendJson(res, 200, { ok: true, enabled: st.enabled, last: session ? (st.lastBySession[session] || null) : null })
        return
      }
      if (pathname === '/preview' && method === 'POST') {
        const raw = await readBody(req)
        let body = {}
        try { body = raw ? JSON.parse(raw) : {} } catch { sendJson(res, 400, { ok: false, error: 'invalid json' }); return }
        const text = typeof body.text === 'string' ? body.text.trim() : ''
        if (!text) { sendJson(res, 400, { ok: false, error: 'empty text' }); return }
        if (text.length > 20000) { sendJson(res, 400, { ok: false, error: 'text too long (max 20000)' }); return }
        let route = body.provider && body.model ? { provider: body.provider, model: body.model } : null
        if (!route && body.session) {
          try {
            const agent = ctx.agents && typeof ctx.agents.get === 'function' ? ctx.agents.get(body.session) : undefined
            const cur = agent && agent.model && typeof agent.model.current === 'function' ? agent.model.current() : undefined
            if (cur && cur.provider && cur.model) route = { provider: cur.provider, model: cur.model, reasoningEffort: cur.reasoningEffort }
          } catch { /* 预览时可退化为模板 */ }
        }
        const result = await enhance(ctx, { original: text, route, sessionId: 'preview', signal: undefined })
        sendJson(res, 200, { ok: true, original: text, enhanced: result.enhanced, full: buildCombined(result.enhanced, text), mode: result.mode, provider: result.provider, model: result.model, error: result.error })
        return
      }
      sendJson(res, 404, { ok: false, error: 'not found' })
    } catch (err) {
      log('warn', 'API 处理失败:', err && err.message)
      sendJson(res, 500, { ok: false, error: err && err.message ? String(err.message) : String(err) })
    }
  }

  const registerRoute = () => {
    if (!ctx.webServer || typeof ctx.webServer.register !== 'function') {
      log('warn', 'webServer 服务不可用，跳过 HTTP 接口注册')
      return () => {}
    }
    const dispose = ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, auth: 'anonymous', handler })
    return dispose
  }

  if (typeof ctx.effect === 'function') {
    ctx.effect(() => {
      try { return registerRoute() } catch (err) { log('warn', '注册 HTTP 接口失败:', err && err.message); return () => {} }
    })
  } else {
    try { registerRoute() } catch (err) { log('warn', '注册 HTTP 接口失败:', err && err.message) }
  }
  log('info', 'loaded; state file=' + statePath())
}

export default { name, inject, apply }