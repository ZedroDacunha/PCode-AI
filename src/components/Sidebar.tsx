import { useState } from 'react'
import { AtSign, ChevronRight, FileCode2, FileText, Folder, FolderOpen, FolderTree, Search, X } from 'lucide-react'
import type { FileNode, Workspace } from '../types/terminal'
import { quantity } from '../utils/format'

interface Actions {
  onView: (path: string) => void
  onAttach: (path: string) => void
  disabled: boolean
}

interface SidebarProps extends Actions {
  workspace: Workspace | null
  onClose: () => void
  onOpen: () => void
}

function TreeRow({ node, depth, actions }: { node: FileNode; depth: number; actions: Actions }) {
  const [expanded, setExpanded] = useState(depth === 0)
  const style = { paddingLeft: `${depth * 15 + 10}px` }
  if (node.kind === 'directory') {
    return (
      <li>
        <button className="tree-row w-full" style={style} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <ChevronRight className={`text-muted ${expanded ? 'rotate-90' : ''}`} size={14} />
          {expanded ? <FolderOpen size={16} className="text-cyan" /> : <Folder size={16} className="text-cyan" />}
          <span className="truncate">{node.name}</span>
        </button>
        {expanded && <ul>{node.children.map(child => <TreeRow key={child.path} actions={actions} node={child} depth={depth + 1} />)}</ul>}
      </li>
    )
  }
  return (
    <li className="tree-row" style={style}>
      <button className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-5 text-left" title={`Ver ${node.path}`} disabled={actions.disabled} onClick={() => actions.onView(node.path)}>
        {/\.(txt|md|rst)$/i.test(node.name) ? <FileText size={15} /> : <FileCode2 size={15} />}
        <span className="truncate">{node.name}</span>
      </button>
      <button className="icon-button attach-file" disabled={actions.disabled} title={`Anexar @${node.path}`} aria-label={`Anexar @${node.path}`} onClick={() => actions.onAttach(node.path)}>
        <AtSign size={15} />
      </button>
    </li>
  )
}

export default function Sidebar({ workspace, onOpen, onClose, ...actions }: SidebarProps) {
  const [query, setQuery] = useState('')
  const matches: FileNode[] = query && workspace
    ? workspace.paths.filter(path => path.toLowerCase().includes(query.toLowerCase())).map(path => ({ kind: 'file', name: path, path }))
    : workspace?.tree ?? []
  return (
    <>
      <button className="explorer-backdrop" onClick={onClose} aria-label="Fechar painel" />
      <aside id="explorer" className="explorer" aria-label="Explorador de arquivos">
        <div className="flex items-center justify-between px-5 py-4">
          <span className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Explorador</span>
          <button className="icon-button" title="Fechar explorador" aria-label="Fechar explorador" onClick={onClose}><X size={17} /></button>
        </div>
        {workspace ? <>
          <div className="mx-4 flex items-center gap-2 rounded-md border border-line bg-canvas px-3 focus-within:border-terminal">
            <Search size={15} className="text-muted" />
            <input className="w-full bg-transparent py-2 text-xs outline-none" aria-label="Filtrar arquivos" placeholder="Filtrar arquivos" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <div className="flex items-center gap-2 px-5 pb-2 pt-5 text-[13px] font-semibold">
            <FolderTree size={16} className="text-mint" /><span className="truncate">{workspace.name}</span>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-5">
            {matches.length ? matches.map(node => <TreeRow key={node.path} node={node} actions={actions} depth={0} />)
              : <li className="p-3 text-xs leading-5 text-muted">Nenhum arquivo encontrado.</li>}
          </ul>
          <p className="border-t border-line p-4 text-xs text-muted">{quantity(workspace.paths.length, 'arquivo')}{workspace.readOnly && ' • Somente leitura'}</p>
        </> : <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-12 text-center text-sm">
          <FolderOpen size={32} className="text-muted" />
          <p className="leading-relaxed text-muted">Abra uma pasta local para explorar e anexar arquivos.</p>
          <button className="secondary-button" disabled={actions.disabled} onClick={onOpen}>Abrir pasta</button>
        </div>}
      </aside>
    </>
  )
}
