import assert from 'node:assert/strict'
import test from 'node:test'
import { checkHealth, sendPromptStream } from '../src/services/aiClient'
import { readEvents, type StreamEvent } from '../src/services/stream'
import type { ChatPayload, StreamCallbacks } from '../src/types/terminal'

function fragmented(text: string) {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(byte))
      controller.close()
    },
  })
}

async function events(text: string) {
  const result: StreamEvent[] = []
  for await (const event of readEvents(fragmented(text))) result.push(event)
  return result
}

const apiUrl = 'https://example.org/api'
const payload: ChatPayload = {
  prompt: 'Analise o projeto', history: [], model: 'voxelcraft-v0.1-alpha', workspace_tree: [], attached_files: [],
}

function callbacks(log: string[]): StreamCallbacks {
  return {
    apiUrl, signal: new AbortController().signal,
    onToken: text => log.push(text),
    onConnection: ok => log.push(ok ? 'online' : 'offline'),
    onToolCall: async tool => { log.push(tool.name); return ['src/a.py'] },
    onFileEdit: async edit => { log.push(`revisar: ${edit.path}`) },
    onNotice: text => log.push(text),
    onDone: () => log.push('fim'),
  }
}

test('preserva UTF-8, espaços, CRLF, vários formatos de evento e um pacote final sem separador', async () => {
  const result = await events(
    ': ping\r\n\r\nevent: token\r\ndata: {"text":"Olá"}\r\n\r\n' +
    'data: {"type":"token","token":" 🌱"}\n\n' +
    'event: token\ndata:  primeira\ndata: segunda\n\n' +
    'data: {"type":"file_edit","data":{"path":"a.ts","new_content":""}}\n\n' +
    'data: [DONE]',
  )
  assert.deepEqual(result, [
    { type: 'token', text: 'Olá' }, { type: 'token', text: ' 🌱' },
    { type: 'token', text: ' primeira\nsegunda' },
    { type: 'file_edit', edit: { path: 'a.ts', new_content: '', explanation: '' } },
    { type: 'done' },
  ])
})

test('rejeita ferramentas de escrita e propostas inválidas', async () => {
  await assert.rejects(events('event: tool_call\ndata: {"name":"write_file"}'), /não permitida/)
  await assert.rejects(events('event: file_edit\ndata: {"path":"abc"}'), /new_content/)
})

test('envia o payload, devolve o resultado da ferramenta para a mesma API e separa proposta de gravação', async context => {
  const received: { url: string; body: unknown; method: string }[] = []
  context.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    received.push({ url, body: options.body ? JSON.parse(String(options.body)) : null, method: String(options.method) })
    if (!url.endsWith('/chat/stream')) return Response.json({ status: 'ok', model: 'voxelcraft-v0.1-alpha', trained: true, device: 'cpu', checkpoints: ['voxelcraft-v0.1-alpha'] })
    return new Response(fragmented(
      'event: token\ndata: Início\n\n' +
      'event: tool_call\nid: 42\ndata: {"name":"list_files","arguments":{}}\n\n' +
      'event: file_edit\ndata: {"path":"src/a.py","new_content":"x = 1"}\n\n' +
      'event: done\ndata: {}\n\nevent: token\ndata: ignorado\n\n',
    ))
  })
  const log: string[] = []
  const health = await checkHealth(apiUrl)
  assert.equal(health.online, true)
  assert.equal(health.status, 'ok')
  assert.equal(health.model, 'voxelcraft-v0.1-alpha')
  await sendPromptStream(payload, callbacks(log))
  assert.deepEqual(log, ['online', 'Início', 'list_files', 'revisar: src/a.py', 'fim'])
  const chatBody = received[1].body as Record<string, unknown>
  assert.equal(chatBody.prompt, payload.prompt)
  assert.equal(chatBody.model, payload.model)
  assert.deepEqual(chatBody.attached_files, {})
  assert.deepEqual(received[0], { url: `${apiUrl}/health`, method: 'GET', body: null })
  assert.equal(received[1].url, `${apiUrl}/chat/stream`)
  assert.equal(received[1].method, 'POST')
  assert.deepEqual(received[2], { url: `${apiUrl}/chat/tool-result`, method: 'POST', body: { tool_call_id: '42', name: 'list_files', result: ['src/a.py'] } })
})

test('o cancelamento do usuário não inicia a simulação', async context => {
  const controller = new AbortController()
  const log: string[] = []
  context.mock.method(globalThis, 'fetch', async () => { controller.abort(); throw new Error('Abortado') })
  await assert.rejects(sendPromptStream(payload, { ...callbacks(log), signal: controller.signal }), { name: 'AbortError' })
  assert.deepEqual(log, [])
})

test('sem conexão há aviso, streaming local e uma proposta real para um projeto aberto', async context => {
  context.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Offline') })
  const log: string[] = []
  const health = await checkHealth(apiUrl)
  assert.equal(health.online, false)
  assert.equal(health.status, 'offline')
  await sendPromptStream(payload, callbacks(log))
  assert.equal(log[0], 'offline')
  assert.match(log[1], /API Python offline/)
  assert.equal(log[2], 'list_files')
  assert.ok(log.length > 10)
  assert.deepEqual(log.slice(-2), ['revisar: MAPA_DO_PROJETO.md', 'fim'])
})
