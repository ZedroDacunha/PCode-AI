import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, CheckCircle2, CircleAlert, FileCode2, Info, LoaderCircle, TriangleAlert } from 'lucide-react'
import type { Entry } from '../types/terminal'
import { commands } from '../utils/commandParser'
import { PromptPrefix } from './CommandInput'
import DiffViewer from './DiffViewer'
import Welcome from './Welcome'

const MarkdownOutput = lazy(() => import('./MarkdownOutput'))
const notices = { info: Info, success: CheckCircle2, warning: TriangleAlert, error: CircleAlert }

interface Props {
  entries: Entry[]
  streaming: boolean
  disabled: boolean
  readOnly: boolean
  onReview: (id: number, approve: boolean) => void
  onCommand: (input: string) => void
  onImport: () => void
}

function Help({ onCommand, disabled }: Pick<Props, 'onCommand' | 'disabled'>) {
  return (
    <section className="help-content">
      <h2>Comandos disponíveis</h2>
      {commands.map(item => (
        <button key={item.name} disabled={disabled} onClick={() => onCommand(item.name)}>
          <code>{item.usage}</code><span>{item.description}</span>
        </button>
      ))}
      <h2>Atalhos</h2>
      <p><code>@arquivo</code>Incluir um arquivo no contexto</p>
      <p><code>↑ / ↓</code>Navegar no histórico ou nas sugestões</p>
      <p><code>Tab</code>Autocompletar</p>
      <p><code>Enter</code>Enviar ou selecionar sugestão</p>
      <p><code>Shift + Enter</code>Inserir nova linha</p>
      <p><code>Esc</code>Fechar menu ou interromper resposta</p>
    </section>
  )
}

function OutputItem({ entry, active, ...props }: Omit<Props, 'entries' | 'streaming'> & { entry: Entry; active: boolean }) {
  switch (entry.kind) {
    case 'input':
      return <div className="user-line"><PromptPrefix />{' '}{entry.text}</div>
    case 'answer':
      return <div className={`response-line ${active ? 'typing' : ''}`}>
        <img src={`${import.meta.env.BASE_URL}voxel.svg`} width="19" height="20" alt="Voxelcraft" />
        <Suspense fallback={<div className="whitespace-pre-wrap">{entry.text}</div>}><MarkdownOutput text={entry.text} /></Suspense>
      </div>
    case 'notice': {
      const Icon = notices[entry.tone]
      return <div className={`notice notice-${entry.tone}`}>
        <Icon size={16} /><div>{entry.text}{entry.canImport && <button onClick={props.onImport} disabled={props.disabled} className="ml-2 text-cyan underline underline-offset-4">Importar pasta para leitura</button>}</div>
      </div>
    }
    case 'help':
      return <Help onCommand={props.onCommand} disabled={props.disabled} />
    case 'tool': {
      const params = Object.values(entry.call.arguments).map(value => JSON.stringify(value)).join(', ')
      return <div className="tool-line"><span className="text-cyan">[TOOL]</span> {entry.call.name}({params}) <span aria-hidden="true">→</span> <span className={entry.failed ? 'text-danger' : 'text-muted'}>{entry.summary}</span></div>
    }
    case 'tree':
      return <pre className="tree-output">{entry.text}</pre>
    case 'file':
      return <div>
        <div className="mb-3 flex items-center gap-2 break-all font-medium text-cyan"><FileCode2 size={17} />{entry.path}</div>
        <Suspense fallback={<pre className="overflow-auto">{entry.content}</pre>}><MarkdownOutput text={entry.content} path={entry.path} /></Suspense>
      </div>
    case 'edit':
      return <DiffViewer review={entry.review} disabled={props.disabled} readOnly={props.readOnly} onReview={approve => props.onReview(entry.id, approve)} />
  }
}

export default function TerminalOutput({ entries, streaming, ...props }: Props) {
  const view = useRef<HTMLDivElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const previousLength = useRef(0)
  const [showJump, setShowJump] = useState(false)
  const last = entries.at(-1)

  function follow() {
    if (view.current) view.current.scrollTop = view.current.scrollHeight
    following.current = true
    setShowJump(false)
  }

  useLayoutEffect(() => {
    if (!entries.length) {
      following.current = true
      setShowJump(false)
      view.current!.scrollTop = 0
    } else if (following.current || entries.slice(previousLength.current).some(item => item.kind === 'input' || item.kind === 'file')) {
      follow()
    }
    previousLength.current = entries.length
  }, [entries, streaming])

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => {
      if (following.current && log.current?.childElementCount) follow()
    })
    if (log.current) observer.observe(log.current)
    return () => observer.disconnect()
  }, [Boolean(entries.length)])

  return (
    <div className="terminal-output">
      <div className="output-scroller" ref={view} onScroll={e => {
        const box = e.currentTarget
        following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 48
        setShowJump(!following.current && !!entries.length)
      }}>
        {!entries.length ? <Welcome onCommand={props.onCommand} /> : (
          <div className="conversation frame" ref={log} role="log" aria-label="Histórico do terminal" aria-live="polite" aria-busy={streaming}>
            <h1 className="sr-only">Voxelcraft CLI</h1>
            {entries.map(entry => <OutputItem key={entry.id} entry={entry} active={streaming && entry === last} {...props} />)}
            {streaming && last?.kind !== 'answer' && <div className="flex items-center gap-2 text-[13px] text-muted"><LoaderCircle size={15} className="animate-spin text-mint" />Processando…</div>}
          </div>
        )}
      </div>
      {showJump && <button className="jump-button" title="Ir para o fim" aria-label="Ir para o fim" onClick={follow}><ArrowDown size={18} /></button>}
    </div>
  )
}
