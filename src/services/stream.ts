import type { FileEdit, ToolCall } from '../types/terminal'

export type StreamEvent =
  | { type: 'token'; text: string }
  | { type: 'tool_call'; id: string; call: ToolCall }
  | { type: 'file_edit'; edit: FileEdit }
  | { type: 'done' }

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {}
}

function parseTool(event: Record<string, unknown>): ToolCall {
  const name = event.name ?? event.tool
  const raw = event.arguments ?? event.args
  const args = record(typeof raw === 'string' ? JSON.parse(raw) : raw)
  switch (name) {
    case 'list_files': return { name, arguments: {} }
    case 'read_file':
      if (typeof args.path === 'string') return { name, arguments: { path: args.path } }
      break
    case 'search_in_files':
      if (typeof args.term === 'string') return { name, arguments: { term: args.term } }
      break
  }
  throw new Error('Ferramenta não permitida ou argumentos inválidos.')
}

function parseFrame(frame: string): StreamEvent | null {
  const data: string[] = []
  let event = ''
  let id = ''
  for (const line of frame.split(/\r\n|\r|\n/)) {
    const split = line.indexOf(':')
    const key = split === -1 ? line : line.slice(0, split)
    const value = split === -1 ? '' : line.slice(split + 1).replace(/^ /, '')
    if (key === 'data') data.push(value)
    if (key === 'event') event = value
    if (key === 'id') id = value
  }
  const raw = data.join('\n')
  if (event === 'done' || raw === '[DONE]') return { type: 'done' }
  if (!data.length) return null
  let decoded: unknown = raw
  try {
    decoded = JSON.parse(raw)
  } catch {
    // O campo data de um evento token também pode ser texto puro.
  }
  const envelope = record(decoded)
  const type = event && event !== 'message' ? event : envelope.type
  const body = { ...envelope, ...record(envelope.data) }
  switch (type) {
    case 'token': {
      const text = body.text ?? body.token ?? body.delta ?? body.content ?? body.data
      return { type, text: typeof text === 'string' ? text : typeof decoded === 'string' ? decoded : raw }
    }
    case 'tool_call':
      return { type, id: String(body.tool_call_id ?? body.id ?? id), call: parseTool(body) }
    case 'file_edit': {
      const { path, new_content, explanation } = body
      if (typeof path !== 'string' || typeof new_content !== 'string') {
        throw new Error('A proposta recebida não contém path e new_content válidos.')
      }
      return { type, edit: { path, new_content, explanation: String(explanation ?? '') } }
    }
    case 'done': return { type }
    case 'error': throw new Error(String(body.message ?? raw))
    default: return null
  }
}

// Um pacote de rede pode cortar um caractere UTF-8, uma quebra de linha ou um evento inteiro.
export async function* readEvents(stream: ReadableStream<Uint8Array>): AsyncGenerator<StreamEvent> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += decoder.decode(value, { stream: !done })
      if (done) buffer += '\n\n'
      let boundary: RegExpExecArray | null
      while ((boundary = /\r?\n\r?\n|\r\r/.exec(buffer))) {
        const event = parseFrame(buffer.slice(0, boundary.index))
        buffer = buffer.slice(boundary.index + boundary[0].length)
        if (!event) continue
        yield event
        if (event.type === 'done') return
      }
      if (done) return
    }
  } finally {
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
