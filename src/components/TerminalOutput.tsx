import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ChevronRight, CircleAlert, FileText, FolderSearch, Info, Search } from 'lucide-react'
import type { Entry } from '../types/terminal'
import { commands } from '../utils/commandParser'
import DiffViewer from './DiffViewer'
import Welcome from './Welcome'

const MarkdownOutput = lazy(() => import('./MarkdownOutput'))

interface Props {
  entries: Entry[]
  streaming: boolean
  disabled: boolean
  readOnly: boolean
  onReview: (id: number, approve: boolean) => void
  onCommand: (input: string) => void
  onSuggest: (text: string, chooseFile: boolean) => void
}

function Help({ onCommand, disabled }: Pick<Props, 'onCommand' | 'disabled'>) {
  return (
    <section className="help-content">
      <h2>Comandos opcionais</h2>
      {commands.map(item => (
        <button type="button" key={item.name} disabled={disabled} onClick={() => onCommand(item.name)}>
          <span>{item.usage}</span>{item.description}
        </button>
      ))}
      <h2>Atalhos</h2>
      <p><span>@arquivo</span>Incluir um arquivo na mensagem</p>
      <p><span>↑ / ↓</span>Navegar pelo histórico ou pelas sugestões</p>
      <p><span>Tab</span>Completar sugestão</p>
      <p><span>Enter</span>Enviar ou selecionar sugestão</p>
      <p><span>Shift + Enter</span>Inserir nova linha</p>
      <p><span>Esc</span>Fechar menu ou interromper resposta</p>
    </section>
  )
}

function FileAction({ entry }: { entry: Extract<Entry, { kind: 'tool' }> }) {
  const { call, failed, summary } = entry
  const Icon = failed ? CircleAlert : call.name === 'read_file' ? FileText : call.name === 'list_files' ? FolderSearch : Search
  return (
    <details className={`file-action ${failed ? 'failed' : ''}`}>
      <summary>
        <Icon size={15} />
        <span>
          {call.name === 'read_file' && <>{failed ? 'Não foi possível ler' : 'Leu o arquivo'} <code>{call.arguments.path}</code></>}
          {call.name === 'list_files' && (failed ? 'Não foi possível listar os arquivos' : 'Listou os arquivos da pasta')}
          {call.name === 'search_in_files' && <>{failed ? 'Falha ao buscar' : 'Buscou por'} “{call.arguments.term}”</>}
        </span>
        <ChevronRight className="disclosure" size={14} />
      </summary>
      <p>{summary}</p>
    </details>
  )
}

function Message({ entry, active, ...props }: Omit<Props, 'entries' | 'streaming' | 'onSuggest'> & { entry: Entry; active: boolean }) {
  switch (entry.kind) {
    case 'input':
      return <div className="user-message">{entry.text}</div>
    case 'answer':
      return (
        <div className={`assistant-message ${active ? 'typing' : ''}`}>
          <img src={`${import.meta.env.BASE_URL}pcode.svg`} width="26" height="19" alt="PCode AI" />
          <Suspense fallback={<div className="whitespace-pre-wrap">{entry.text}</div>}>
            <MarkdownOutput text={entry.text} />
          </Suspense>
        </div>
      )
    case 'notice':
      return (
        <div className={`chat-notice ${entry.tone}`}>
          {entry.tone === 'error' ? <CircleAlert size={15} /> : <Info size={15} />}
          <span>{entry.text}</span>
        </div>
      )
    case 'help':
      return <Help onCommand={props.onCommand} disabled={props.disabled} />
    case 'tool':
      return <FileAction entry={entry} />
    case 'tree':
      return <pre className="file-tree">{entry.text}</pre>
    case 'file':
      return (
        <section>
          <h2 className="mb-2.5 flex items-center gap-2 break-all font-mono text-[13px] text-zinc-300"><FileText size={16} />{entry.path}</h2>
          <Suspense fallback={<pre className="overflow-auto">{entry.content}</pre>}>
            <MarkdownOutput text={entry.content} path={entry.path} />
          </Suspense>
        </section>
      )
    case 'edit':
      return <DiffViewer review={entry.review} disabled={props.disabled} readOnly={props.readOnly} onReview={approve => props.onReview(entry.id, approve)} />
  }
}

export default function TerminalOutput({ entries, streaming, onSuggest, ...props }: Props) {
  const view = useRef<HTMLDivElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const previousLength = useRef(0)
  const [showJump, setShowJump] = useState(false)
  const last = entries.at(-1)
  const empty = !entries.length

  function follow() {
    if (view.current) view.current.scrollTop = view.current.scrollHeight
    following.current = true
    setShowJump(false)
  }

  useLayoutEffect(() => {
    if (empty) {
      following.current = true
      setShowJump(false)
      view.current!.scrollTop = 0
    } else if (following.current || entries.slice(previousLength.current).some(item => item.kind === 'input' || item.kind === 'file')) {
      follow()
    }
    previousLength.current = entries.length
  }, [entries, empty, streaming])

  useLayoutEffect(() => {
    if (!log.current || !view.current) return
    const observer = new ResizeObserver(() => {
      if (following.current) follow()
    })
    observer.observe(log.current)
    observer.observe(view.current)
    return () => observer.disconnect()
  }, [empty])

  return (
    <div className="relative min-h-0 flex-1">
      <div className="chat-scroll" ref={view} onScroll={event => {
        const box = event.currentTarget
        following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 48
        setShowJump(!following.current && !empty)
      }}>
        {empty ? <Welcome onSuggest={onSuggest} disabled={props.disabled} /> : (
          <div className="conversation mx-auto w-full max-w-3xl" ref={log} role="log" aria-label="Conversa" aria-live="polite" aria-busy={streaming}>
            <h1 className="sr-only">Conversa com o PCode AI</h1>
            {entries.map(entry => <Message key={entry.id} entry={entry} active={streaming && entry === last} {...props} />)}
            {streaming && last?.kind !== 'answer' && (
              <div className="working" role="status">
                <span className="sr-only">Preparando resposta</span><span /><span /><span />
              </div>
            )}
          </div>
        )}
      </div>
      {showJump && <button type="button" className="jump-button" title="Ir para o fim" aria-label="Ir para o fim" onClick={follow}><ArrowDown size={17} /></button>}
    </div>
  )
}
