import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, CornerDownLeft, FileCode2, Folder, LoaderCircle, Square, Trash2 } from 'lucide-react'
import type { Workspace } from '../types/terminal'
import { commands, completionAt, fileReference } from '../utils/commandParser'

export function PromptPrefix() {
  return <span className="prompt-prefix"><span>voxelcraft@local</span><span className="text-ink">:</span><span className="text-cyan">~</span><span className="text-ink">$</span></span>
}

export interface InputHandle {
  attach: (path: string) => void
  remember: (command: string) => void
  focus: () => void
}

interface Props {
  workspace: Workspace | null
  streaming: boolean
  disabled: boolean
  onCommand: (text: string) => void
  onCancel: () => void
  onFolder: () => void
}

const CommandInput = forwardRef<InputHandle, Props>(function CommandInput(
  { workspace, streaming, disabled, onCommand, onCancel, onFolder }, ref,
) {
  const input = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const history = useRef<string[]>([])
  const historyIndex = useRef(-1)
  const draft = useRef('')
  const [value, setValue] = useState('')
  const [caret, setCaret] = useState(0)
  const [focused, setFocused] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [selected, setSelected] = useState(0)

  const menu = !disabled && focused && !dismissed ? completionAt(value, caret) : null
  const choices = menu?.kind === 'command'
    ? commands.filter(item => item.name.startsWith(menu.query))
    : menu?.kind === 'file'
      ? (workspace?.paths ?? []).filter(path => path.toLowerCase().includes(menu.query))
          .slice(0, 100).map(name => ({ name, description: '' }))
      : []
  const current = choices[selected] ?? choices[0]

  function update(text: string, position = text.length, hideMenu = false) {
    setValue(text)
    setSelected(0)
    setDismissed(hideMenu)
    setCaret(position)
    requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true })
      input.current?.setSelectionRange(position, position)
    })
  }

  function insert(text: string, start = input.current?.selectionStart ?? value.length) {
    const before = value.slice(0, start)
    const after = value.slice(input.current?.selectionEnd ?? caret)
    const next = `${before}${before && !/\s$/.test(before) ? ' ' : ''}${text}`
    update(next + after, next.length)
    historyIndex.current = -1
  }

  useImperativeHandle(ref, () => ({
    attach(path) {
      insert(fileReference(path) + ' ', menu?.kind === 'file' ? menu.start : undefined)
    },
    remember(command) {
      if (history.current.at(-1) !== command) history.current = [...history.current.slice(-99), command]
      historyIndex.current = -1
    },
    focus() {
      if (window.matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
    },
  }))

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus()
  }, [])

  useLayoutEffect(() => {
    const area = input.current!
    area.style.height = '0px'
    area.style.height = `${area.scrollHeight}px`
  }, [value])

  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, menu?.query])

  function submit(text: string) {
    if (disabled || !text.trim()) return
    setValue('')
    setCaret(0)
    setDismissed(true)
    historyIndex.current = -1
    onCommand(text.trim())
  }

  function choose(name: string, completeOnly = false) {
    if (menu?.kind === 'file') insert(fileReference(name) + ' ', menu.start)
    else if (completeOnly) update(name + ' ')
    else submit(name)
  }

  function navigateHistory(direction: number) {
    const past = history.current
    if (!past.length) return
    const index = historyIndex.current
    if (index === -1 && direction < 0) return
    if (index === -1) draft.current = value
    const next = Math.max(-1, Math.min(past.length - 1, index + direction))
    historyIndex.current = next
    const text = next === -1 ? draft.current : past[past.length - 1 - next]
    update(text, text.length, true)
  }

  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing || disabled) return
    const { key, shiftKey } = event
    const direction = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0
    if (menu && key === 'Escape') {
      event.preventDefault()
      setDismissed(true)
    } else if (current && direction && !shiftKey) {
      event.preventDefault()
      setSelected((selected - direction + choices.length) % choices.length)
    } else if (current && key === 'Tab' && !shiftKey) {
      event.preventDefault()
      choose(current.name, true)
    } else if (key === 'Enter' && !shiftKey) {
      event.preventDefault()
      if (menu && current && current.name.toLowerCase() !== menu.query) choose(current.name)
      else submit(value)
    } else if (direction && !shiftKey) {
      const cursor = event.currentTarget.selectionStart
      const lines = direction === 1 ? value.slice(0, cursor) : value.slice(cursor)
      if (!lines.includes('\n') || historyIndex.current !== -1) {
        event.preventDefault()
        navigateHistory(direction)
      }
    }
  }

  return (
    <div className="command-area frame">
      <div className="command-toolbar">
        <button type="button" className="truncate" onClick={onFolder} disabled={disabled} title={workspace ? 'Mostrar explorador de arquivos' : 'Abrir uma pasta local'}>
          <Folder size={16} /><span className="truncate">{workspace ? `${workspace.name}${workspace.readOnly ? ' (somente leitura)' : ''}` : 'Nenhuma pasta aberta'}</span>
        </button>
        <button type="button" className="shrink-0" disabled={disabled} onClick={() => onCommand('/clear')} aria-label="Limpar terminal" title="Limpar terminal">
          <Trash2 size={15} /><span>Limpar terminal</span>
        </button>
      </div>
      <div className="relative">
        {menu && <div className="completion-menu" onMouseDown={event => event.preventDefault()}>
          <div className="completion-title">
            <span>{menu.kind === 'command' ? 'Comandos' : 'Arquivos do projeto'}</span>
            <span className="text-muted"><kbd>Tab</kbd> Completar</span>
          </div>
          <div ref={list} id="completions" role="listbox" aria-label="Sugestões" className="max-h-[min(35dvh,288px)] overflow-auto p-1.5">
            {choices.map((choice, i) => <button type="button" key={choice.name} id={`choice-${i}`} role="option"
              aria-selected={choice === current} className="completion-option" onMouseEnter={() => setSelected(i)} onClick={() => choose(choice.name)}>
              {menu.kind === 'command'
                ? <><code>{choice.name}</code><span className="truncate text-muted">{choice.description}</span></>
                : <><FileCode2 size={16} className="text-cyan" /><span className="truncate">{choice.name}</span></>}
              {choice === current && <CornerDownLeft className="ml-auto text-mint" size={15} />}
            </button>)}
            {!choices.length && <div className="px-3 py-2 text-[13px] text-muted">
              {menu.kind === 'file' && !workspace
                ? <>Nenhuma pasta aberta. <button className="text-cyan hover:underline" onClick={() => onCommand('/open')}>Abrir pasta</button></>
                : 'Nenhum resultado.'}
            </div>}
          </div>
        </div>}
        <form className="command-line" onClick={e => { if (e.target === e.currentTarget) input.current?.focus() }} onSubmit={e => { e.preventDefault(); submit(value) }}>
          <label htmlFor="terminal-input"><PromptPrefix /></label>
          <textarea id="terminal-input" aria-label="Mensagem ou comando" ref={input} value={value} rows={1}
            placeholder={streaming ? 'Gerando resposta…' : 'Digite uma mensagem ou comando…'}
            readOnly={disabled} autoCorrect="off" autoCapitalize="off" spellCheck={false} autoComplete="off"
            aria-autocomplete="list" aria-controls={menu ? 'completions' : undefined} aria-activedescendant={current ? `choice-${selected}` : undefined}
            onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
            onSelect={e => {
              const position = e.currentTarget.selectionStart
              if (caret !== position) {
                setCaret(position)
                setSelected(0)
              }
            }}
            onChange={e => {
              setValue(e.target.value)
              setCaret(e.target.selectionStart)
              setSelected(0)
              setDismissed(false)
              historyIndex.current = -1
            }}
            onKeyDown={onKey} />
          {streaming ? <button className="send-button stop-button" key="stop" type="button" title="Interromper (Esc)" aria-label="Interromper" onClick={onCancel}>
            <Square size={15} fill="currentColor" />
          </button> : <button className="send-button" key="send" type="submit" title="Enviar (Enter)" aria-label="Enviar" disabled={disabled || !value.trim()}>
            {disabled ? <LoaderCircle size={19} className="animate-spin" /> : <ArrowUp size={21} strokeWidth={2.5} />}
          </button>}
        </form>
      </div>
      <div className="keyboard-hints">
        <div>
          <button onClick={() => update(value.startsWith('/') ? value : '/' + value, 1)} disabled={disabled}><kbd>/</kbd>Comandos</button>
          <button onClick={() => insert('@')} disabled={disabled}><kbd>@</kbd>Arquivos</button>
        </div>
        <div>
          {streaming ? <button onClick={onCancel}><kbd>Esc</kbd>Interromper</button> : <>
            <span className="history-hint"><kbd><ArrowUp size={12} /><ArrowDown size={12} /></kbd>Histórico</span>
            <span className="newline-hint"><kbd>Shift + Enter</kbd>Nova linha</span>
            <span><kbd>Enter</kbd>Enviar</span>
          </>}
        </div>
      </div>
    </div>
  )
})

export default CommandInput
