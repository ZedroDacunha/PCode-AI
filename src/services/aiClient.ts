import type { ChatPayload, FileEdit, StreamCallbacks } from '../types/terminal'
import { DEFAULT_API, normalizeApiUrl, validateModel } from '../utils/settings'
import { filePaths, validateEdit } from './fileSystem'
import { simulateOffline } from './simulator'
import { readEvents } from './stream'

export interface ApiHealth {
  online: boolean
  status: 'ok' | 'offline'
  model: string | null
  trained: boolean | null
  device: string | null
  checkpoints: string[]
}

type PromptPayload = Omit<ChatPayload, 'attached_files'> & {
  attached_files: ChatPayload['attached_files'] | Record<string, string>
}

type PromptCallbacks = Partial<Omit<StreamCallbacks, 'onToken' | 'onFileEdit'>> & {
  onToken: (text: string) => void
  onFileEdit: (edit: FileEdit) => void | Promise<void>
}

function apiBase(apiUrl: string) {
  const base = normalizeApiUrl(apiUrl)
  const url = new URL(base)
  const preview = globalThis.location?.hostname.endsWith('.e2b.app')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  // O Vite encaminha a rota relativa; no Pages a API local roda na máquina do visitante.
  if ((import.meta.env?.DEV || preview) && local && url.port === '8000' && url.protocol === 'http:') {
    return `/__voxelcraft${url.pathname.replace(/\/+$/, '')}`
  }
  if (preview && local) throw new Error('A prévia aceita a API local em http://localhost:8000.')
  return base
}

async function request(url: string, options: RequestInit, timeout: number, signal?: AbortSignal) {
  const timer = new AbortController()
  const deadline = setTimeout(() => timer.abort(), timeout)
  try {
    return await fetch(url, {
      ...options,
      redirect: 'error',
      signal: signal ? AbortSignal.any([timer.signal, signal]) : timer.signal,
    })
  } finally {
    // Apenas os cabeçalhos têm prazo: o treino e a geração podem ser lentos na CPU.
    clearTimeout(deadline)
  }
}

function post(url: string, body: unknown, signal?: AbortSignal, streaming = false) {
  return request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: streaming ? 'text/event-stream' : 'application/json',
    },
    body: JSON.stringify(body),
  }, 15000, signal)
}

async function apiError(response: Response): Promise<Error> {
  const body = await response.json().catch(() => null)
  const detail = typeof body?.detail === 'string' ? body.detail : 'A API recusou a solicitação.'
  return new Error(`${detail} (HTTP ${response.status})`)
}

async function healthInfo(response: Response): Promise<ApiHealth> {
  if (!response.ok) throw await apiError(response)
  const data = await response.json()
  if (data?.status !== 'ok') throw new Error('Resposta de status inválida da API.')
  return {
    online: true, status: 'ok',
    model: typeof data.model === 'string' ? data.model : null,
    trained: typeof data.trained === 'boolean' ? data.trained : null,
    device: typeof data.device === 'string' ? data.device : null,
    checkpoints: Array.isArray(data.checkpoints) ? data.checkpoints.filter((name: unknown) => typeof name === 'string') : [],
  }
}

export async function checkHealth(apiUrl = DEFAULT_API, signal?: AbortSignal): Promise<ApiHealth> {
  try {
    const response = await request(`${apiBase(apiUrl)}/health`, { method: 'GET', cache: 'no-store' }, 3000, signal)
    return await healthInfo(response)
  } catch {
    return { online: false, status: 'offline', model: null, trained: null, device: null, checkpoints: [] }
  }
}

export async function loadCheckpoint(apiUrl: string, modelName: string, signal?: AbortSignal): Promise<ApiHealth> {
  const model = validateModel(modelName.trim())
  const response = await post(`${apiBase(apiUrl)}/checkpoints/load`, { model }, signal)
  const info = await healthInfo(response)
  if (!info.model) throw new Error('A API não confirmou qual checkpoint foi carregado.')
  return info
}

function requestedFile(payload: ChatPayload): string | undefined {
  const action = /\b(?:cri(?:e|a|ar)|ger(?:e|ar)|alter(?:e|a|ar)|edit(?:e|ar)|modifi(?:que|car)|atuali(?:ze|zar)|mud(?:e|ar)|corrija|corrigir|refatore|reescreva|adicione|melhore)\b/i.exec(payload.prompt)
  if (!action || /(?:não|nao)\s*$/i.test(payload.prompt.slice(0, action.index))) return
  const after = payload.prompt.slice(action.index + action[0].length)
  for (const match of after.matchAll(/(?:^|\s)(@)?(?:"([^"\n]+)"|['`]([^'`\n]+)['`]|([^\s'"`]+))/g)) {
    const path = (match[2] ?? match[3] ?? match[4]).replace(/[.,;:!?)\]]+$/, '').replace(/^\.\//, '')
    if (match[1] || /\.[\p{L}\d_+-]+$/u.test(path)) return path
  }
  return payload.attached_files[0]?.path
}

function simulatedContent(path: string, original: string | undefined) {
  const extension = path.split('.').at(-1)?.toLowerCase()
  if (original === undefined) {
    switch (extension) {
      case 'py': return 'def main() -> None:\n    print("Olá, PCode AI!")\n\n\nif __name__ == "__main__":\n    main()\n'
      case 'ts': case 'js': return 'export function saudar() {\n  return "Olá, PCode AI!";\n}\n'
      case 'tsx': case 'jsx': return 'export default function Exemplo() {\n  return <p>Olá, PCode AI!</p>;\n}\n'
      case 'json': return '{\n  "mensagem": "Olá, PCode AI!"\n}\n'
      case 'md': return '# Exemplo do PCode AI\n\nArquivo criado em modo offline.\n'
      default: return 'Arquivo criado pelo simulador local do PCode AI.\n'
    }
  }
  const newline = original.includes('\r\n') ? '\r\n' : '\n'
  const prefix = original && !original.endsWith('\n') ? original + newline : original
  const note = 'Alteração simulada pelo PCode AI.'
  // Não substitua o conteúdo existente por um exemplo gerado sem modelo.
  switch (extension) {
    case 'json': return original + newline
    case 'py': case 'sh': case 'yaml': case 'yml': return `${prefix}# ${note}${newline}`
    case 'html': case 'md': return `${prefix}<!-- ${note} -->${newline}`
    case 'css': return `${prefix}/* ${note} */${newline}`
    case 'txt': return `${prefix}${note}${newline}`
    default: return `${prefix}// ${note}${newline}`
  }
}

async function offline(payload: ChatPayload, callbacks: StreamCallbacks) {
  const path = requestedFile(payload)
  if (!path) return simulateOffline(payload, callbacks)
  const { signal } = callbacks
  callbacks.onConnection(false)
  callbacks.onNotice('API Python offline. Esta proposta é uma simulação local e requer aprovação manual.')
  validateEdit(path, '')
  let original = payload.attached_files.find(file => file.path === path)?.content
  if (original === undefined && filePaths(payload.workspace_tree ?? []).includes(path)) {
    const result = await callbacks.onToolCall({ name: 'read_file', arguments: { path } })
    if (typeof result !== 'string') throw new Error(`Não foi possível ler ${path}.`)
    original = result
  }
  const action = original === undefined ? 'criar' : 'alterar'
  const new_content = simulatedContent(path, original)
  validateEdit(path, new_content)
  const message = `Preparei uma proposta para ${action} \`${path}\`. Confira as diferenças antes de aplicar.`
  for (let i = 0; i < message.length; i += 6) {
    signal.throwIfAborted()
    callbacks.onToken(message.slice(i, i + 6))
    await new Promise(resolve => setTimeout(resolve, 15))
  }
  signal.throwIfAborted()
  await callbacks.onFileEdit({ path, new_content, explanation: `Simulação offline: ${action} ${path}.` })
  signal.throwIfAborted()
  callbacks.onDone?.()
}

export async function sendPromptStream(input: PromptPayload, handlers: PromptCallbacks) {
  const files = Array.isArray(input.attached_files)
    ? input.attached_files
    : Object.entries(input.attached_files).map(([path, content]) => ({ path, content }))
  const payload: ChatPayload = { ...input, attached_files: files }
  const callbacks: StreamCallbacks = {
    apiUrl: handlers.apiUrl ?? DEFAULT_API,
    signal: handlers.signal ?? new AbortController().signal,
    onToken: handlers.onToken,
    onNotice: handlers.onNotice ?? (text => handlers.onToken(`${text}\n\n`)),
    onConnection: online => handlers.onConnection?.(online),
    onFileEdit: async edit => handlers.onFileEdit(edit),
    onDone: handlers.onDone,
    onToolCall: handlers.onToolCall ?? (async call => {
      if (call.name === 'list_files') return filePaths(payload.workspace_tree ?? [])
      if (call.name === 'read_file') {
        const file = files.find(file => file.path === call.arguments.path)
        if (file) return file.content
      }
      throw new Error('Esta leitura exige acesso à pasta pelo chat.')
    }),
  }
  const { signal } = callbacks
  const base = apiBase(callbacks.apiUrl)
  signal.throwIfAborted()
  const attached_files = Object.fromEntries(files.map(({ path, content }) => [path, content]))
  let response: Response
  try {
    response = await post(`${base}/chat/stream`, { ...payload, attached_files }, signal, true)
  } catch {
    signal.throwIfAborted()
    return offline(payload, callbacks)
  }
  signal.throwIfAborted()
  const type = response.headers.get('content-type') ?? ''
  // O proxy do Vite pode responder 500 sem JSON quando a porta da API está fechada.
  if ([502, 503, 504].includes(response.status) || (response.status === 500 && !type.includes('json'))) {
    return offline(payload, callbacks)
  }
  if (!response.ok) throw await apiError(response)
  if (!response.body || type.includes('text/html')) {
    callbacks.onConnection(false)
    throw new Error('A API não retornou um fluxo SSE. Confira a URL com /api.')
  }
  callbacks.onConnection(true)
  if (response.headers.get('X-PCode-Context') === 'partial') {
    callbacks.onNotice('A pergunta ou os anexos excederam a janela do modelo. Ele recebeu trechos; revise as alterações manualmente.')
  }

  // readEvents decodifica UTF-8 incrementalmente e reúne as linhas data: de cada evento.
  let received = false
  for await (const event of readEvents(response.body)) {
    signal.throwIfAborted()
    received = true
    switch (event.type) {
      case 'token':
        callbacks.onToken(event.text)
        break
      case 'tool_call': {
        const data: Record<string, unknown> = { tool_call_id: event.id, name: event.call.name }
        try {
          data.result = await callbacks.onToolCall(event.call)
        } catch (error) {
          signal.throwIfAborted()
          data.error = error instanceof Error ? error.message : 'Falha na ferramenta.'
        }
        const result = await post(`${base}/chat/tool-result`, data, signal)
        if (!result.ok) throw await apiError(result)
        break
      }
      case 'file_edit':
        await callbacks.onFileEdit(event.edit)
        break
      case 'done':
        callbacks.onDone?.()
        return
    }
  }
  signal.throwIfAborted()
  if (!received) throw new Error('Nenhum evento SSE válido recebido. Confira a URL da API Python.')
  callbacks.onDone?.()
}
