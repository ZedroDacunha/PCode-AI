import { memo, useState } from 'react'
import { Eye, FileCode2, FileText, FolderOpen, Search, X } from 'lucide-react'
import type { Workspace } from '../types/terminal'
import { quantity } from '../utils/format'

interface Props {
  workspace: Workspace | null
  open: boolean
  disabled: boolean
  onClose: () => void
  onOpen: () => void
  onView: (path: string) => void
  onAttach: (path: string) => void
}

type FilesProps = Pick<Props, 'disabled' | 'onView' | 'onAttach'> & { workspace: Workspace }

const Files = memo(function Files({ workspace, disabled, onView, onAttach }: FilesProps) {
  const [query, setQuery] = useState('')
  const filter = query.trim().toLowerCase()
  const paths = filter ? workspace.paths.filter(path => path.toLowerCase().includes(filter)) : workspace.paths
  return (
    <>
      <label className="file-search mx-4">
        <Search size={15} />
        <input type="search" value={query} aria-label="Buscar arquivos" placeholder="Buscar arquivos" onChange={e => setQuery(e.target.value)} />
      </label>
      <div className="mx-5 mb-2 mt-5 flex items-center gap-2 text-sm font-medium text-zinc-300">
        <FolderOpen size={16} /><span className="truncate font-mono text-[13px]" title={workspace.name}>{workspace.name}</span>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {paths.length ? paths.map(path => {
          const index = path.lastIndexOf('/')
          const name = path.slice(index + 1)
          const FileIcon = /\.(txt|md|rst)$/i.test(name) ? FileText : FileCode2
          return (
            <li key={path} className="file-row">
              <button type="button" className="file-pick" disabled={disabled} onClick={() => onAttach(path)}
                title={`Anexar @${path}`}>
                <span className="sr-only">Anexar </span>
                <FileIcon className="text-muted" size={16} />
                <span className="min-w-0 text-left font-mono">
                  <span className="block truncate text-[13px]">{name}</span>
                  {index !== -1 && <span className="block truncate text-[11px] text-muted">{path.slice(0, index)}</span>}
                </span>
              </button>
              <button type="button" className="icon-button file-preview" disabled={disabled} onClick={() => onView(path)}
                title={`Visualizar ${path}`} aria-label={`Visualizar ${path}`}><Eye size={16} /></button>
            </li>
          )
        }) : <li className="p-3 text-sm text-muted">Nenhum arquivo encontrado.</li>}
      </ul>
      <div className="border-t border-surface px-5 py-4 text-xs text-muted">
        {quantity(workspace.paths.length, 'arquivo')}{workspace.readOnly && ' · Somente leitura'}
      </div>
    </>
  )
})

export default function Sidebar({ workspace, open, disabled, onClose, onOpen, onView, onAttach }: Props) {
  return (
    <>
      {open && <button type="button" className="explorer-backdrop" onClick={onClose} aria-label="Fechar painel" />}
      <aside id="explorer" className={`sidebar ${open ? 'is-open' : ''}`} aria-hidden={!open} aria-label="Arquivos da pasta">
        <div className="sidebar-inner">
          <div className="flex items-center justify-between pb-4 pl-5 pr-3 pt-4">
            <h2 className="text-[15px] font-semibold">Arquivos</h2>
            <button type="button" className="icon-button" aria-label="Recolher arquivos" onClick={onClose}><X size={17} /></button>
          </div>
          {workspace ? (
            <Files key={workspace.id} workspace={workspace} disabled={disabled} onView={onView} onAttach={onAttach} />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 px-7 pb-16 text-center text-sm">
              <FolderOpen size={29} strokeWidth={1.6} className="text-muted" />
              <p className="leading-relaxed text-zinc-400">Abra uma pasta para citar arquivos na conversa.</p>
              <button type="button" className="secondary-button" onClick={onOpen} disabled={disabled}>Abrir Pasta</button>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
