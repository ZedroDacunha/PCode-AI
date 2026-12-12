import { useEffect, useRef, useState } from 'react'
import { ChevronDown, FolderOpen, LoaderCircle, PanelLeft, Plus, X } from 'lucide-react'
import type { ApiStatus, HeaderMenu } from '../types/terminal'
import { DEFAULT_API, DEFAULT_MODEL } from '../utils/settings'

interface HeaderProps {
  status: ApiStatus
  apiUrl: string
  model: string
  menu: HeaderMenu
  setMenu: (menu: HeaderMenu) => void
  sidebarOpen: boolean
  toggleSidebar: () => void
  disabled: boolean
  canReset: boolean
  folderName?: string
  openingFolder: boolean
  onNewChat: () => void
  onCommand: (input: string) => void
}

function ConfigMenu({ apiUrl, model, menu, setMenu, onCommand }: HeaderProps) {
  const api = menu === 'api'
  const [value, setValue] = useState(api ? apiUrl : model)
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        if (value.trim()) onCommand(`/${menu} ${value.trim()}`)
      }}
    >
      <div className="mb-4 flex items-center gap-1.5">
        <button type="button" aria-pressed={api} className="config-tab" onClick={() => setMenu('api')}>Conexão</button>
        <button type="button" aria-pressed={!api} className="config-tab" onClick={() => setMenu('model')}>Modelo</button>
        <button type="button" className="icon-button ml-auto" aria-label="Fechar configurações" onClick={() => setMenu(null)}><X size={16} /></button>
      </div>
      <label htmlFor="config-value" className="mb-2 block text-sm font-medium">{api ? 'Endereço da API' : 'Nome do modelo'}</label>
      <input id="config-value" className="field" type={api ? 'url' : 'text'} autoFocus required spellCheck={false}
        value={value} onFocus={event => event.target.select()} onChange={event => setValue(event.target.value)} />
      <p className="mt-2.5 text-xs leading-relaxed text-muted">
        {api ? 'Use uma API de confiança. Ela recebe a estrutura da pasta, os anexos e os resultados das leituras.'
          : 'Use o identificador de um modelo disponível no seu servidor.'}
      </p>
      <div className="mt-5 flex items-center justify-between gap-2">
        <button className="text-[13px] text-zinc-300 hover:text-white" type="button" onClick={() => setValue(api ? DEFAULT_API : DEFAULT_MODEL)}>Restaurar padrão</button>
        <button className="primary-button" type="submit" disabled={!value.trim()}>{api ? 'Salvar e testar' : 'Usar modelo'}</button>
      </div>
    </form>
  )
}

export default function Header(props: HeaderProps) {
  const { model, status, disabled, canReset, onNewChat, folderName, openingFolder, onCommand, sidebarOpen, toggleSidebar, menu, setMenu } = props
  const settings = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const shortName = model.match(/\bv\d+(?:\.\d+)+/i)?.[0] ?? model
  const statusLabel = status === 'online' ? 'Online' : status === 'checking' ? 'Conectando' : 'Offline'
  const folderLabel = folderName ? `Trocar pasta: ${folderName}` : 'Abrir Pasta'

  useEffect(() => {
    if (!menu) return
    function close(event: Event) {
      if (!settings.current?.contains(event.target as Node)) setMenu(null)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenu(null)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
      document.removeEventListener('keydown', escape)
    }
  }, [menu, setMenu])

  return (
    <header className="app-header grid h-14 shrink-0 items-center border-b border-surface bg-panel">
      <div className="header-left flex items-center">
        <button
          type="button" className="icon-button sidebar-toggle" title={sidebarOpen ? 'Recolher arquivos' : 'Mostrar arquivos'}
          aria-label="Alternar barra de arquivos" aria-expanded={sidebarOpen} aria-controls="explorer" onClick={toggleSidebar}
        >
          <PanelLeft size={19} />
        </button>
        <span className="header-divider" />
        <button type="button" className="new-chat" disabled={!canReset} title="Novo Chat" aria-label="Novo Chat" onClick={onNewChat}>
          <Plus size={17} strokeWidth={2.1} /><span>Novo Chat</span>
        </button>
      </div>
      <div className="header-center" ref={settings}>
        <span className="brand">PCode AI</span>
        <button
          type="button" ref={trigger} className={`status-pill ${status}`} title={`${model} · ${statusLabel} — Configurar conexão e modelo`}
          aria-expanded={Boolean(menu)} aria-haspopup="dialog" aria-controls={menu ? 'config-menu' : undefined}
          disabled={disabled} onClick={() => setMenu(menu ? null : 'api')}
        >
          <span className="status-dot" />
          {status === 'online' && <span className="model-name truncate">{shortName} </span>}
          {statusLabel}<ChevronDown size={13} />
          <span className="sr-only">. Configurar conexão e modelo</span>
        </button>
        {menu && (
          <div id="config-menu" role="dialog" aria-label="Configurações do PCode AI" className="config-menu popover">
            <ConfigMenu key={menu} {...props} />
          </div>
        )}
      </div>
      <button
        type="button" className="folder-button" disabled={disabled} aria-busy={openingFolder} aria-label={folderLabel} title={folderLabel}
        onClick={() => onCommand('/open')}
      >
        {openingFolder ? <LoaderCircle size={17} className="animate-spin" /> : <FolderOpen size={17} />}
        <span className={folderName ? 'truncate font-mono' : ''}>{folderName || 'Abrir Pasta'}</span>
      </button>
    </header>
  )
}
