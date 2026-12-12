import type { ChatPayload, StreamCallbacks } from '../types/terminal'
import { normalizeApiUrl } from '../utils/settings'
import { simulateOffline } from './simulator'
import { readEvents } from './stream'

function apiBase(apiUrl: string) {
  const base = normalizeApiUrl(apiUrl)
  const url = new URL(base)
  const preview = globalThis.location?.hostname.endsWith('.e2b.app')
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  // No Vite o proxy é relativo. No Pages a API configurada fica na máquina do visitante.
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
    // Só limitamos o tempo até os cabeçalhos, não a duração da geração.
    clearTimeout(deadline)
  }
}

export async function checkHealth(apiUrl: string, signal?: AbortSignal): Promise<boolean> {
  try {
    const response = await request(`${apiBase(apiUrl)}/health`, { method: 'GET', cache: 'no-store' }, 2500, signal)
    return response.ok && !response.headers.get('content-type')?.includes('text/html')
  } catch {
    return false
  }
}

function post(url: string, body: unknown, signal: AbortSignal, streaming = false) {
  return request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: streaming ? 'text/event-stream' : 'application/json',
    },
    body: JSON.stringify(body),
  }, 6000, signal)
}

export async function sendPromptStream(payload: ChatPayload, callbacks: StreamCallbacks) {
  const { signal } = callbacks
  const base = apiBase(callbacks.apiUrl)
  let response: Response
  try {
    response = await post(`${base}/chat/stream`, payload, signal, true)
  } catch {
    signal.throwIfAborted()
    return simulateOffline(payload, callbacks)
  }
  signal.throwIfAborted()
  if (response.status >= 500) return simulateOffline(payload, callbacks)
  if (!response.ok || !response.body) throw new Error(`A API recusou a conversa (HTTP ${response.status}).`)
  if (response.headers.get('content-type')?.includes('text/html')) {
    callbacks.onConnection(false)
    throw new Error('A API retornou uma página HTML em vez de eventos SSE. Confira a URL com /api.')
  }
  callbacks.onConnection(true)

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
        if (!result.ok) throw new Error(`Erro ao entregar o resultado da ferramenta (HTTP ${result.status}).`)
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
  if (!received) throw new Error('Nenhum evento SSE válido recebido. Confira a URL da API Python.')
  callbacks.onDone?.()
}
