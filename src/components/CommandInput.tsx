import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ArrowUp, AtSign, CircleHelp, CornerDownLeft, FileText, FolderOpen, Search, Square, X } from 'lucide-react'
import type { Workspace } from '../types/terminal'
import { commands, completionAt, fileReference, insertFileReference } from '../utils/commandParser'

export interface InputHandle {
  attach: (path: string) => void
  suggest: (text: string, chooseFile: boolean) => void
  reset: () => void
  focus: () => void
}

interface Props {
  workspace: Workspace | null
  streaming: boolean
  disabled: boolean
  onCommand: (text: string) => void
  onCancel: () => void
}

const shortcuts = [
  { command: '/open', label: 'Abrir uma pasta' },
  { command: '/clear', label: 'Começar um novo chat' },
  { command: '/demo', label: 'Testar uma revisão de código' },
]

function fitHeight(area: HTMLTextAreaElement) {
  area.style.height = '0px'
  area.style.height = `${area.scrollHeight}px`
}

const CommandInput = forwardRef<InputHandle, Props>(function CommandInput(
  { workspace, streaming, disabled, onCommand, onCancel }, ref,
) {
  const composer = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const history = useRef<string[]>([])
  const historyIndex = useRef(-1)
  const draft = useRef('')
  const [value, setValue] = useState('')
  const [caret, setCaret] = useState(0)
  const [selected, setSelected] = useState(0)
  const [dismissed, setDismissed] = useState(false)
  const [panel, setPanel] = useState<'help' | 'files' | null>(null)
  const [search, setSearch] = useState('')

  const completion = !disabled && !panel && !dismissed ? completionAt(value, caret) : null
  const fileMenu = panel === 'files' || completion?.kind === 'file'
  const query = panel === 'files' ? search.trim().toLowerCase() : completion?.query ?? ''
  const choices = fileMenu
    ? (workspace?.paths ?? []).filter(path => path.toLowerCase().includes(query)).map(name => ({ name, description: '' }))
    : completion ? commands.filter(item => item.name.startsWith(query)) : []
  const current = choices[selected] ?? choices[0]
  const listOpen = fileMenu || (completion?.kind === 'command' && Boolean(current))

  function closePanel() {
    setPanel(null)
    setDismissed(true)
    setSearch('')
    setSelected(0)
  }

  function update(text: string, position = text.length, chooseFile = false) {
    closePanel()
    setValue(text)
    setCaret(position)
    if (chooseFile) setPanel('files')
    requestAnimationFrame(() => {
      const area = input.current
      if (!area) return
      area.setSelectionRange(position, position)
      if (!chooseFile) area.focus({ preventScroll: true })
    })
  }

  function attach(path: string) {
    const start = input.current?.selectionStart ?? caret
    const next = insertFileReference(value, path, start, input.current?.selectionEnd)
    update(next.text, next.caret)
    historyIndex.current = -1
  }

  useImperativeHandle(ref, () => ({
    attach,
    suggest(text, chooseFile) {
      historyIndex.current = -1
      const suggestion = chooseFile ? `${text}: ` : text
      update(suggestion, suggestion.length, chooseFile)
    },
    reset() {
      history.current = []
      historyIndex.current = -1
      draft.current = ''
      update('')
    },
    focus() {
      if (window.matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
    },
  }))

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [])

  useEffect(() => {
    if (!panel && !listOpen) return
    function outside(event: Event) {
      if (!composer.current?.contains(event.target as Node)) closePanel()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [panel, listOpen])

  useLayoutEffect(() => {
    const area = input.current!
    let width = area.offsetWidth
    const observer = new ResizeObserver(() => {
      if (width === area.offsetWidth) return
      width = area.offsetWidth
      fitHeight(area)
    })
    observer.observe(area)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => fitHeight(input.current!), [value])

  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, query])

  function submit(text: string) {
    const message = text.trim()
    if (disabled || !message) return
    if (history.current.at(-1) !== message) history.current = [...history.current.slice(-99), message]
    historyIndex.current = -1
    closePanel()
    setValue('')
    setCaret(0)
    onCommand(message)
  }

  function choose(name: string, completeOnly = false) {
    if (fileMenu) attach(name)
    else if (completeOnly) update(name + ' ')
    else submit(name)
  }

  function navigateHistory(direction: number) {
    const past = history.current
    const index = historyIndex.current
    if (!past.length || (index === -1 && direction < 0)) return
    if (index === -1) draft.current = value
    const next = Math.max(-1, Math.min(past.length - 1, index + direction))
    historyIndex.current = next
    update(next === -1 ? draft.current : past[past.length - 1 - next])
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.shiftKey) return
    const { key } = event
    const direction = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0
    if (current && direction) {
      event.preventDefault()
      setSelected((selected - direction + choices.length) % choices.length)
    } else if (current && key === 'Tab') {
      event.preventDefault()
      choose(current.name, true)
    } else if (key === 'Enter') {
      event.preventDefault()
      const complete = completion?.kind === 'file'
        ? current && value.slice(completion.start, caret) === fileReference(current.name)
        : current?.name === query
      if (current && (panel === 'files' || !complete)) choose(current.name)
      else if (panel !== 'files') submit(value)
    } else if (direction && !panel && !completion) {
      const cursor = event.currentTarget.selectionStart ?? 0
      const lines = direction === 1 ? value.slice(0, cursor) : value.slice(cursor)
      if (!lines.includes('\n') || historyIndex.current !== -1) {
        event.preventDefault()
        navigateHistory(direction)
      }
    }
  }

  return (
    <form
      ref={composer} className="composer rounded-2xl border border-line bg-surface" aria-label="Escrever mensagem"
      onClick={event => {
        if (!(event.target as Element).closest('button, textarea, .popover')) input.current?.focus()
      }}
      onSubmit={event => { event.preventDefault(); submit(value) }}
      onKeyDown={event => {
        if (event.key === 'Escape' && (panel || listOpen)) {
          event.preventDefault()
          closePanel()
          input.current?.focus()
        }
      }}
    >
      {panel === 'help' && (
        <div id="shortcuts" className="shortcuts popover" role="dialog" aria-label="Atalhos do chat">
          <div className="mb-1 flex items-center justify-between pl-2">
            <h2 className="font-semibold">Atalhos</h2>
            <button type="button" className="icon-button" autoFocus aria-label="Fechar atalhos" onClick={() => { closePanel(); input.current?.focus() }}><X size={16} /></button>
          </div>
          {shortcuts.map(({ command, label }) => (
            <button type="button" key={command} className="shortcut" onClick={() => { closePanel(); onCommand(command) }}>
              <span>{label}</span><kbd>{command}</kbd>
            </button>
          ))}
          <p className="mt-2 border-t border-line px-2 pb-1 pt-3 text-xs text-muted">Enter envia · Shift + Enter quebra a linha</p>
        </div>
      )}
      {listOpen && (
        <div className="completion-menu popover">
          {panel === 'files' && workspace ? (
            <label className="file-search m-2">
              <Search size={16} />
              <input type="text" autoFocus aria-label="Buscar arquivo para anexar" placeholder="Buscar arquivo" value={search}
                aria-controls={current ? 'completions' : undefined} aria-activedescendant={current ? `choice-${selected}` : undefined}
                onChange={event => { setSearch(event.target.value); setSelected(0) }} onKeyDown={onKey} />
            </label>
          ) : <h2 className="px-3 pb-1 pt-2.5 text-[13px] font-medium text-muted">{fileMenu ? 'Anexar arquivo' : 'Comandos'}</h2>}
          {current ? (
            <div ref={list} id="completions" role="listbox" aria-label={fileMenu ? 'Arquivos da pasta' : 'Sugestões de comandos'} className="completion-list">
              {choices.map((choice, i) => (
                <button type="button" key={choice.name} id={`choice-${i}`} role="option" tabIndex={-1} className="completion-option"
                  aria-selected={choice === current} onMouseEnter={() => setSelected(i)} onMouseDown={e => e.preventDefault()} onClick={() => choose(choice.name)}>
                  {fileMenu ? <><FileText size={16} /><span className="truncate font-mono text-[13px]">{choice.name}</span></>
                    : <><span className="w-14 shrink-0 text-blue-300">{choice.name}</span><span className="truncate text-zinc-300">{choice.description}</span></>}
                  {choice === current && <CornerDownLeft className="ml-auto text-muted" size={14} />}
                </button>
              ))}
            </div>
          ) : (
            <div className="p-3 text-sm text-zinc-300">
              {!workspace ? <>
                <p className="mb-4">Abra uma pasta para escolher um arquivo.</p>
                <button type="button" className="secondary-button" autoFocus={panel === 'files'} onClick={() => { closePanel(); onCommand('/open') }}>
                  <FolderOpen size={16} />Abrir Pasta
                </button>
              </> : 'Nenhum arquivo encontrado.'}
            </div>
          )}
        </div>
      )}
      <textarea
        id="message-input" aria-label="Mensagem" ref={input} value={value} rows={1}
        placeholder="Digite sua mensagem ou use @ para citar um arquivo..." readOnly={disabled && !streaming}
        autoCorrect="off" autoCapitalize="sentences" spellCheck={false} autoComplete="off"
        aria-autocomplete="list" aria-controls={completion && current ? 'completions' : undefined}
        aria-activedescendant={completion && current ? `choice-${selected}` : undefined}
        onFocus={() => { if (panel) closePanel() }}
        onSelect={event => {
          const position = event.currentTarget.selectionStart
          if (caret !== position) {
            setCaret(position)
            setSelected(0)
          }
        }}
        onChange={event => {
          setValue(event.target.value)
          setCaret(event.target.selectionStart)
          setSelected(0)
          setDismissed(false)
          setPanel(null)
          historyIndex.current = -1
        }}
        onKeyDown={onKey}
      />
      <div className="composer-tools">
        <button type="button" className="attach-button" disabled={disabled} aria-label="Anexar arquivo" aria-expanded={fileMenu}
          onClick={() => { closePanel(); if (!fileMenu) setPanel('files') }}>
          <AtSign size={16} />Anexar arquivo
        </button>
        <button type="button" className="icon-button help-button" aria-expanded={panel === 'help'} aria-label="Atalhos"
          aria-haspopup="dialog" aria-controls={panel === 'help' ? 'shortcuts' : undefined} title="Atalhos" disabled={disabled}
          onClick={() => { closePanel(); if (panel !== 'help') setPanel('help') }}>
          <CircleHelp size={18} />
        </button>
        {streaming ? (
          <button className="send-button stop-button" key="stop" type="button" title="Interromper (Esc)" aria-label="Interromper" onClick={onCancel}>
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button className="send-button" key="send" type="submit" title="Enviar" aria-label="Enviar" disabled={disabled || !value.trim()}>
            <ArrowUp size={21} strokeWidth={2.25} />
          </button>
        )}
      </div>
    </form>
  )
})

export default CommandInput
