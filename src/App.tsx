import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, X, Zap } from 'lucide-react'
import CommandInput, { type InputHandle } from './components/CommandInput'
import Header from './components/Header'
import Sidebar from './components/Sidebar'
import TerminalOutput from './components/TerminalOutput'
import { checkHealth, loadCheckpoint, sendPromptStream, type ApiHealth } from './services/aiClient'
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
import { DEFAULT_MODEL, loadSetting, normalizeApiUrl, saveSetting, validateModel } from './utils/settings'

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
  const [model, setModel] = useState(() => {
    const saved = loadSetting('model')
    return saved === DEFAULT_MODEL ? 'voxelcraft-v0.1' : saved
  })
  const [status, setStatus] = useState<ApiStatus>('checking')
  const [menu, setMenu] = useState<HeaderMenu>(null)
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [entries, setEntries] = useState<Entry[]>([])
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [operation, setOperation] = useState<'stream' | 'folder' | 'local' | null>(null)
  const [autoApply, setAutoApply] = useState(false)
  const [writing, setWriting] = useState(false)
  const busy = operation !== null || writing
  const canReset = !writing && (!operation || operation === 'stream')
  const authorizedFolder = useRef<number | null>(null)
  const apiInfo = useRef<ApiHealth | null>(null)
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

  function authorizeAutoApply(enabled: boolean) {
    // O callback do stream consulta esta referência também após uma revogação durante a geração.
    authorizedFolder.current = enabled && workspace && !workspace.readOnly ? workspace.id : null
    setAutoApply(authorizedFolder.current !== null)
  }

  function toggleAutoApply() {
    if (!workspace || workspace.readOnly) return
    authorizeAutoApply(!autoApply)
    setFeedback(autoApply
      ? { text: 'Auto-aplicar desligado. Revise cada alteração antes de gravar.', tone: 'info' }
      : { text: `A API poderá criar e sobrescrever arquivos em ${workspace.name} sem revisão nesta conversa.`, tone: 'warning' })
  }

  function syncApi(info: ApiHealth) {
    apiInfo.current = info
    setStatus(info.online ? 'online' : 'offline')
    if (info.model) setModel(info.model)
  }

  async function verify(url: string) {
    health.current?.abort()
    const controller = new AbortController()
    health.current = controller
    setStatus('checking')
    const info = await checkHealth(url, controller.signal)
    if (!controller.signal.aborted) syncApi(info)
    return info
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
    authorizeAutoApply(false)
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
      authorizeAutoApply(false)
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
    let fullContext = true
    const seenFiles = new Map<string, string>()
    const callbacks: StreamCallbacks = {
      apiUrl, signal,
      onConnection(connected) {
        health.current?.abort()
        online = connected
        if (!connected) authorizeAutoApply(false)
        setStatus(connected ? 'online' : 'offline')
      },
      onNotice(text) {
        fullContext = false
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
          if (call.name === 'read_file' && typeof result === 'string') seenFiles.set(call.arguments.path, result)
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
        const indexed = workspace?.paths.includes(edit.path)
        const original = sample ?? (indexed ? await readFile(edit.path) : workspace ? await readOriginal(edit.path) : null)
        signal.throwIfAborted()
        if (original === edit.new_content) {
          notice(`Nenhuma diferença em ${edit.path}.`)
          return
        }
        const changed = seenFiles.has(edit.path) && seenFiles.get(edit.path) !== original
        const unseen = original !== null && !seenFiles.has(edit.path)
        const automatic = online && !demo && sample === undefined && fullContext && workspace &&
          !workspace.readOnly && authorizedFolder.current === workspace.id
        const review: Review = {
          ...edit, original, projectId: workspace?.id ?? null, simulation: sample !== undefined, status: 'pending',
        }
        if (changed) review.error = 'O arquivo mudou durante a resposta. Revise a versão atual antes de aplicar.'
        else if (automatic && unseen) review.error = 'A IA não leu este arquivo. Revise a substituição antes de aplicar.'
        const id = append({ kind: 'edit', review })
        if (automatic && !review.error && await saveReview(id, review)) {
          seenFiles.set(edit.path, edit.new_content)
        }
      },
    }
    try {
      if (demo) {
        await runDemo(callbacks)
      } else {
        const paths = referencedPaths(prompt, workspace?.paths ?? [])
        const files = await Promise.all(paths.map(async path => ({ path, content: await readFile(path) })))
        signal.throwIfAborted()
        for (const file of files) seenFiles.set(file.path, file.content)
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

  async function saveReview(id: number, review: Review): Promise<boolean> {
    if (review.simulation || review.projectId === null || review.projectId !== workspace?.id || workspace.readOnly) return false
    setWriting(true)
    updateReview(id, { status: 'saving', error: undefined })
    try {
      const folder = await writeFile(review.path, review.new_content, { projectId: review.projectId, original: review.original })
      setWorkspace(folder)
      updateReview(id, { status: 'applied' })
      notice(`✅ Alteração aplicada em ${review.path}`, 'success')
      return true
    } catch (error) {
      authorizeAutoApply(false)
      const permission = error instanceof DOMException && ['SecurityError', 'NotAllowedError'].includes(error.name)
      updateReview(id, { status: 'pending', error: permission
        ? 'O navegador exige permissão de escrita. Clique em Aplicar alteração para autorizar.'
        : errorText(error) })
      return false
    } finally {
      setWriting(false)
    }
  }

  async function reviewEdit(id: number, approve: boolean) {
    const item = entries.find(entry => entry.id === id)
    if (busy || item?.kind !== 'edit' || item.review.status !== 'pending') return
    if (!approve || item.review.simulation) {
      updateReview(id, { status: approve ? 'applied' : 'rejected', error: undefined })
    } else {
      await saveReview(id, item.review)
    }
    input.current?.focus()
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
          authorizeAutoApply(false)
          setApiUrl(url)
          const saved = saveSetting('api', url)
          setOperation('local')
          const info = await verify(url)
          const result = !info.online ? 'API offline. Modo de simulação ativo.'
            : info.trained === false ? 'API conectada. Nenhum checkpoint treinado foi carregado.'
            : `API conectada${info.model ? `: ${info.model}` : ''}.`
          setFeedback({ text: saved ? result : `${result} URL salva apenas nesta sessão.`, tone: info.online ? 'success' : 'warning' })
          break
        }
        case '/model': {
          const requested = validateModel(argument)
          authorizeAutoApply(false)
          let selected = requested
          if (status === 'online' && !(apiInfo.current?.online && !apiInfo.current.model)) {
            setOperation('local')
            const info = await loadCheckpoint(apiUrl, requested)
            syncApi(info)
            selected = info.model ?? requested
          }
          if (selected !== model) history.current = []
          setModel(selected)
          const saved = saveSetting('model', selected)
          const label = status === 'online' ? 'Modelo ativo' : 'Modelo selecionado para a próxima conexão'
          setFeedback({ text: `${label}: ${selected}${saved ? '' : ' (apenas nesta sessão)'}`, tone: 'success' })
          break
        }
      }
    } catch (error) {
      const available = name === '/model' ? apiInfo.current?.checkpoints : null
      const hint = available?.length ? ` Disponíveis: ${available.join(', ')}.` : ''
      setFeedback({ tone: 'error', text: errorText(error) + hint })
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
            <div className="relative mx-auto w-full max-w-3xl">
              <CommandInput ref={input} workspace={workspace} streaming={operation === 'stream'} disabled={busy}
                onCommand={run} onCancel={() => stream.current?.abort()} />
              {workspace && !workspace.readOnly && (
                <button
                  type="button" role="switch" aria-label="Auto-aplicar" aria-checked={autoApply}
                  title="Auto-aplicar as edições da API nesta pasta, sem revisão prévia"
                  className={`absolute bottom-[13px] right-[54px] flex h-8 items-center gap-1.5 rounded-lg px-1.5 text-xs font-medium hover:bg-white/[.07] sm:bottom-4 sm:right-[60px] ${autoApply ? 'text-emerald-300' : 'text-muted'}`}
                  disabled={busy && !autoApply} onClick={toggleAutoApply}
                >
                  <Zap size={14} className="min-[380px]:hidden" />
                  <span className="max-[379px]:sr-only">Auto-aplicar</span>
                  <span className={`flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${autoApply ? 'bg-emerald-500' : 'bg-zinc-600'}`}>
                    <span className={`h-3 w-3 rounded-full bg-white transition-transform ${autoApply ? 'translate-x-3' : ''}`} />
                  </span>
                </button>
              )}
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
