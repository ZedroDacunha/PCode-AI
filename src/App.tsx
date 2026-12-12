import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'
import CommandInput, { type InputHandle } from './components/CommandInput'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import TerminalOutput from './components/TerminalOutput'
import { checkHealth, sendPromptStream } from './services/aiClient'
import {
  filePaths, formatTree, importProjectFiles, listFiles, openProjectDirectory, readFile,
  readOriginal, searchInFiles, validateEdit, writeFile,
} from './services/fileSystem'
import { runDemo } from './services/simulator'
import type {
  ApiStatus, ChatMessage, Entry, HeaderMenu, Output, Review, StreamCallbacks, ToolCall, ToolResult, Workspace,
} from './types/terminal'
import { parseCommand, referencedPaths } from './utils/commandParser'
import { countLines, quantity } from './utils/format'
import { loadSetting, normalizeApiUrl, saveSetting, validateModel } from './utils/settings'

type Feedback = Omit<Extract<Output, { kind: 'notice' }>, 'kind'>

function errorText(error: unknown) {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'AbortError': return 'Operação cancelada.'
      case 'SecurityError': return 'O navegador bloqueou o acesso direto. Abra o PCode AI em uma aba própria, via HTTPS ou localhost.'
      case 'NotAllowedError': return 'O navegador não concedeu permissão para acessar a pasta.'
      case 'NotFoundError': return 'Arquivo ou pasta não encontrado.'
    }
  }
  return error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
}

async function executeTool(call: ToolCall, signal: AbortSignal, sample?: string): Promise<[ToolResult, string]> {
  switch (call.name) {
    case 'list_files': {
      const paths = filePaths(await listFiles())
      return [paths, quantity(paths.length, 'arquivo')]
    }
    case 'read_file': {
      const text = sample ?? await readFile(call.arguments.path)
      const lines = countLines(text)
      return [text, lines === 1 ? '1 linha lida' : `${lines} linhas lidas`]
    }
    case 'search_in_files': {
      const hits = await searchInFiles(call.arguments.term, signal)
      return [hits, quantity(hits.length, 'ocorrência')]
    }
  }
}

export default function App() {
  const [apiUrl, setApiUrl] = useState(() => loadSetting('api'))
  const [model, setModel] = useState(() => loadSetting('model'))
  const [status, setStatus] = useState<ApiStatus>('checking')
  const [menu, setMenu] = useState<HeaderMenu>(null)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [entries, setEntries] = useState<Entry[]>([])
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [operation, setOperation] = useState<'stream' | 'folder' | 'local' | null>(null)
  const busy = operation !== null
  const canReset = !busy || operation === 'stream'
  const history = useRef<ChatMessage[]>([])
  const sequence = useRef(0)
  const input = useRef<InputHandle>(null)
  const importer = useRef<HTMLInputElement>(null)
  const stream = useRef<AbortController | null>(null)
  const health = useRef<AbortController | null>(null)

  const append = useCallback((output: Output) => {
    const id = ++sequence.current
    setEntries(previous => [...previous, { ...output, id }])
    return id
  }, [])

  const notice = useCallback((text: string, tone: Feedback['tone'] = 'info') => {
    append({ kind: 'notice', text, tone })
  }, [append])

  async function verify(url: string) {
    health.current?.abort()
    const controller = new AbortController()
    health.current = controller
    setStatus('checking')
    const online = await checkHealth(url, controller.signal)
    if (!controller.signal.aborted) setStatus(online ? 'online' : 'offline')
    return online
  }

  useEffect(() => {
    const timer = setTimeout(() => verify(apiUrl), 0)
    importer.current?.setAttribute('webkitdirectory', '')
    return () => {
      clearTimeout(timer)
      health.current?.abort()
      stream.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (!feedback || feedback.canImport) return
    const timer = setTimeout(() => setFeedback(null), 5500)
    return () => clearTimeout(timer)
  }, [feedback])

  useEffect(() => {
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || menu) return
      if (feedback) setFeedback(null)
      else if (stream.current) stream.current.abort()
      else setSidebarOpen(false)
    }
    document.addEventListener('keydown', onEscape)
    return () => document.removeEventListener('keydown', onEscape)
  }, [feedback, menu])

  const closeMobileExplorer = useCallback(() => {
    if (window.matchMedia('(max-width: 800px)').matches) setSidebarOpen(false)
  }, [])

  function newChat() {
    if (!canReset) return
    stream.current?.abort()
    stream.current = null
    history.current = []
    setEntries([])
    setOperation(null)
    setMenu(null)
    setFeedback(null)
    closeMobileExplorer()
    input.current?.reset()
  }

  async function openFolder(imported?: FileList) {
    setOperation('folder')
    setFeedback(null)
    try {
      const folder = imported ? await importProjectFiles(imported) : await openProjectDirectory()
      history.current = []
      setEntries(current => current.map(entry => entry.kind === 'edit' && entry.review.status === 'pending' && !entry.review.simulation
        ? { ...entry, review: { ...entry.review, status: 'expired' } } : entry))
      setWorkspace(folder)
      setSidebarOpen(true)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      closeMobileExplorer()
      setFeedback({ text: errorText(error), tone: 'warning', canImport: !imported })
    } finally {
      setOperation(null)
      input.current?.focus()
    }
  }

  const attachFile = useCallback((path: string) => {
    closeMobileExplorer()
    input.current?.attach(path)
  }, [closeMobileExplorer])

  const viewFile = useCallback(async (path: string) => {
    closeMobileExplorer()
    setOperation('local')
    try {
      append({ kind: 'file', path, content: await readFile(path) })
    } catch (error) {
      notice(errorText(error), 'error')
    } finally {
      setOperation(null)
      input.current?.focus()
    }
  }, [append, closeMobileExplorer, notice])

  async function chat(prompt: string, demo = false) {
    const controller = new AbortController()
    stream.current = controller
    const { signal } = controller
    setOperation('stream')
    let answerId: number | null = null
    let answer = ''
    let online = false
    const callbacks: StreamCallbacks = {
      apiUrl, signal,
      onConnection(connected) {
        health.current?.abort()
        online = connected
        setStatus(connected ? 'online' : 'offline')
      },
      onNotice(text) {
        answerId = null
        notice(text, demo ? 'info' : 'warning')
      },
      onToken(text) {
        if (!text || signal.aborted) return
        if (answerId === null && answer) answer += '\n\n'
        answer += text
        if (answerId === null) {
          answerId = append({ kind: 'answer', text })
        } else {
          const id = answerId
          setEntries(current => current.map(entry => entry.id === id && entry.kind === 'answer'
            ? { ...entry, text: entry.text + text } : entry))
        }
      },
      async onToolCall(call, sample) {
        answerId = null
        try {
          const [result, summary] = await executeTool(call, signal, sample)
          signal.throwIfAborted()
          append({ kind: 'tool', call, summary, failed: false })
          return result
        } catch (error) {
          if (!signal.aborted) append({ kind: 'tool', call, summary: errorText(error), failed: true })
          throw error
        }
      },
      async onFileEdit(edit, sample) {
        answerId = null
        validateEdit(edit.path, edit.new_content)
        const original = sample ?? (workspace ? await readOriginal(edit.path) : null)
        signal.throwIfAborted()
        if (original === edit.new_content) {
          notice(`Nenhuma diferença em ${edit.path}.`)
          return
        }
        append({ kind: 'edit', review: {
          ...edit, original, projectId: workspace?.id ?? null, simulation: sample !== undefined, status: 'pending',
        } })
      },
    }
    try {
      if (demo) {
        await runDemo(callbacks)
      } else {
        const paths = referencedPaths(prompt, workspace?.paths ?? [])
        const files = await Promise.all(paths.map(async path => ({ path, content: await readFile(path) })))
        signal.throwIfAborted()
        await sendPromptStream({
          prompt, history: history.current, model, workspace_tree: workspace?.tree ?? null, attached_files: files,
        }, callbacks)
        if (online && !signal.aborted) {
          history.current = [...history.current.slice(-18), { role: 'user', content: prompt }, { role: 'assistant', content: answer }]
        }
      }
    } catch (error) {
      if (stream.current !== controller) return
      if (signal.aborted) notice('Resposta interrompida.')
      else notice(errorText(error), 'error')
    } finally {
      if (stream.current === controller) {
        stream.current = null
        setOperation(null)
        input.current?.focus()
      }
    }
  }

  function updateReview(id: number, patch: Partial<Review>) {
    setEntries(current => current.map(entry => entry.id === id && entry.kind === 'edit'
      ? { ...entry, review: { ...entry.review, ...patch } } : entry))
  }

  async function reviewEdit(id: number, approve: boolean) {
    const item = entries.find(entry => entry.id === id)
    if (busy || item?.kind !== 'edit' || item.review.status !== 'pending') return
    const review = item.review
    if (!approve || review.simulation) {
      updateReview(id, { status: approve ? 'applied' : 'rejected', error: undefined })
      input.current?.focus()
      return
    }
    if (review.projectId === null || review.projectId !== workspace?.id || workspace.readOnly) return
    setOperation('local')
    updateReview(id, { status: 'saving', error: undefined })
    try {
      const folder = await writeFile(review.path, review.new_content, { projectId: review.projectId, original: review.original })
      setWorkspace(folder)
      updateReview(id, { status: 'applied' })
    } catch (error) {
      updateReview(id, { status: 'pending', error: errorText(error) })
    } finally {
      setOperation(null)
      input.current?.focus()
    }
  }

  async function run(text: string) {
    if (busy || !text.trim()) return
    setMenu(null)
    setFeedback(null)
    const parsed = parseCommand(text)
    if (!parsed) {
      append({ kind: 'input', text })
      return chat(text)
    }
    const { command, argument } = parsed
    if (!command) {
      notice(`Comando desconhecido: ${parsed.word}. Use /help para ver as opções.`, 'warning')
      return
    }
    const { name } = command
    if (!argument && (name === '/model' || name === '/api')) {
      setMenu(name === '/api' ? 'api' : 'model')
      return
    }
    if (argument && name !== '/model' && name !== '/api') {
      notice(`Uso: ${command.usage}`, 'warning')
      return
    }
    if (name === '/clear') return newChat()
    if (name === '/open') return openFolder()
    if (name === '/demo') return chat(text, true)
    try {
      switch (name) {
        case '/help':
          append({ kind: 'help' })
          break
        case '/files':
          if (!workspace) setFeedback({ text: 'Abra uma pasta para ver seus arquivos.', tone: 'warning' })
          else append({ kind: 'tree', text: `${workspace.name}/\n${formatTree(await listFiles()) || '(pasta vazia)'}` })
          break
        case '/api': {
          const url = normalizeApiUrl(argument)
          if (url !== apiUrl) history.current = []
          setApiUrl(url)
          const saved = saveSetting('api', url)
          setOperation('local')
          const online = await verify(url)
          const result = online ? 'API conectada.' : 'API offline. Modo de simulação ativo.'
          setFeedback({ text: saved ? result : `${result} URL salva apenas nesta sessão.`, tone: online ? 'success' : 'warning' })
          break
        }
        case '/model': {
          const model = validateModel(argument)
          setModel(model)
          const saved = saveSetting('model', model)
          setFeedback({ text: `Modelo ativo: ${model}${saved ? '' : ' (apenas nesta sessão)'}`, tone: 'success' })
          break
        }
      }
    } catch (error) {
      setFeedback({ tone: 'error', text: errorText(error) })
    } finally {
      setOperation(null)
      input.current?.focus()
    }
  }

  return (
    <div className="app-shell">
      <Header
        apiUrl={apiUrl} status={status} model={model} menu={menu} setMenu={setMenu} disabled={busy}
        canReset={canReset} onNewChat={newChat} folderName={workspace?.name} openingFolder={operation === 'folder'}
        sidebarOpen={sidebarOpen} toggleSidebar={() => { setMenu(null); setSidebarOpen(!sidebarOpen) }} onCommand={run}
      />
      <div className="relative flex min-h-0 flex-1">
        <Sidebar
          workspace={workspace} open={sidebarOpen} onClose={() => setSidebarOpen(false)} disabled={busy}
          onOpen={() => run('/open')} onView={viewFile} onAttach={attachFile}
        />
        <main className="chat-shell" aria-label="PCode AI">
          {feedback && (
            <div className="feedback popover" role="status">
              {feedback.tone === 'success' ? <CircleCheck className="text-emerald-400" size={17} /> : <CircleAlert className="text-amber-300" size={17} />}
              <div>
                {feedback.text}
                {feedback.canImport && (
                  <div className="mt-3">
                    <button type="button" className="secondary-button" disabled={busy} onClick={() => importer.current?.click()}>Importar pasta para leitura</button>
                  </div>
                )}
              </div>
              <button type="button" aria-label="Dispensar aviso" className="icon-button" onClick={() => setFeedback(null)}><X size={16} /></button>
            </div>
          )}
          <TerminalOutput
            entries={entries} streaming={operation === 'stream'} disabled={busy} readOnly={workspace?.readOnly ?? false}
            onCommand={run} onReview={reviewEdit} onSuggest={(text, chooseFile) => input.current?.suggest(text, chooseFile)}
          />
          <div className="composer-dock">
            <div className="mx-auto w-full max-w-3xl">
              <CommandInput ref={input} workspace={workspace} streaming={operation === 'stream'} disabled={busy}
                onCommand={run} onCancel={() => stream.current?.abort()} />
            </div>
          </div>
        </main>
      </div>
      <input type="file" multiple hidden ref={importer} onChange={async event => {
        const picker = event.currentTarget
        if (picker.files?.length && !busy) await openFolder(picker.files)
        picker.value = ''
      }} />
    </div>
  )
}
