import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Cpu, FolderOpen, PanelLeft, Server, X } from 'lucide-react'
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
  onCommand: (input: string) => void
}

function ConfigMenu({ apiUrl, model, menu, setMenu, onCommand }: HeaderProps) {
  const api = menu === 'api'
  const [value, setValue] = useState(api ? apiUrl : model)
  const submit = (text: string) => {
    if (text.trim()) onCommand(`/${menu} ${text.trim()}`)
  }
  return (
    <form className={`config-menu config-${menu}`} onSubmit={event => { event.preventDefault(); submit(value) }}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-semibold text-ink">
          {api ? <Server size={17} /> : <Cpu size={17} />}
          {api ? 'API Python' : 'Checkpoint do modelo'}
        </h2>
        <button type="button" className="icon-button" aria-label="Fechar configuração" onClick={() => setMenu(null)}><X size={16} /></button>
      </div>
      {!api && <div className="mb-4 space-y-1">
        {[...new Set([model, DEFAULT_MODEL])].map(name => (
          <button type="button" className="option-row" key={name} onClick={() => name === model ? setMenu(null) : submit(name)}>
            <span className="truncate">{name}</span>{name === model && <Check className="shrink-0 text-mint" size={15} />}
          </button>
        ))}
      </div>}
      <label htmlFor="config-value" className="mb-2 block text-xs text-muted">{api ? 'URL do servidor FastAPI' : 'Identificador do checkpoint'}</label>
      <input id="config-value" className="field" type={api ? 'url' : 'text'} autoFocus required spellCheck={false}
        value={value} onFocus={event => event.target.select()} onChange={event => setValue(event.target.value)} />
      {api && <p className="mt-3 text-xs leading-relaxed text-muted">Use uma API de confiança. Ela recebe a árvore do projeto, anexos e resultados das ferramentas de leitura.</p>}
      <div className="mt-4 flex items-center justify-between gap-3">
        <button className="text-xs text-muted hover:text-ink" type="button" onClick={() => setValue(api ? DEFAULT_API : DEFAULT_MODEL)}>Restaurar padrão</button>
        <button className="primary-button" type="submit" disabled={!value.trim()}>{api ? 'Salvar e testar' : 'Usar modelo'}</button>
      </div>
    </form>
  )
}

export default function Header(props: HeaderProps) {
  const { apiUrl, model, status, disabled, onCommand, sidebarOpen, toggleSidebar, menu, setMenu } = props
  const header = useRef<HTMLElement>(null)
  const host = new URL(apiUrl).host
  const statusLabel = status === 'online' ? `Conectada: ${host}` : status === 'checking' ? 'Testando API' : 'Offline (Modo Simulação)'

  useEffect(() => {
    if (!menu) return
    function close(event: PointerEvent) {
      if (!header.current?.contains(event.target as Node)) setMenu(null)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenu(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [menu, setMenu])

  return (
    <header className="app-header" ref={header}>
      <div className="brand" aria-label="Voxelcraft CLI">
        <img src={`${import.meta.env.BASE_URL}voxel.svg`} alt="" width="32" height="34" />
        <span>VOXELCRAFT</span><span className="cli-badge">CLI</span>
      </div>
      <span className="header-rule first-rule" />
      <div className="relative min-w-0">
        <button type="button" className={`connection connection-${status}`} title={`${statusLabel} • Configurar API`}
          aria-label={`${statusLabel}. Configurar API`} aria-expanded={menu === 'api'} disabled={disabled}
          onClick={() => setMenu(menu === 'api' ? null : 'api')}>
          <span className="status-dot" />
          <span className="truncate">{status === 'online' ? 'Conectada' : status === 'checking' ? 'Testando' : 'Offline'}<span className="connection-detail">{status === 'online' ? `: ${host}` : status === 'checking' ? ' API' : ' (Modo Simulação)'}</span></span>
        </button>
        {menu === 'api' && <ConfigMenu {...props} />}
      </div>
      <div className="header-controls">
        <div className="relative min-w-0">
          <button type="button" className="header-button model-button" aria-expanded={menu === 'model'} disabled={disabled}
            aria-label={`Selecionar modelo: ${model}`} title={`Selecionar modelo: ${model}`}
            onClick={() => setMenu(menu === 'model' ? null : 'model')}>
            <Cpu size={17} /><span className="truncate">{model}</span><ChevronDown size={15} />
          </button>
          {menu === 'model' && <ConfigMenu {...props} />}
        </div>
        <button type="button" className="header-button folder-button" title="Abrir pasta" aria-label="Abrir pasta" disabled={disabled} onClick={() => onCommand('/open')}>
          <FolderOpen size={17} /><span>Abrir pasta</span>
        </button>
        <span className="header-rule" />
        <button type="button" className={`icon-button sidebar-toggle ${sidebarOpen ? 'selected' : ''}`}
          title="Alternar explorador de arquivos" aria-label="Alternar explorador de arquivos" aria-expanded={sidebarOpen}
          aria-controls="explorer" onClick={toggleSidebar}><PanelLeft size={20} /></button>
      </div>
    </header>
  )
}
