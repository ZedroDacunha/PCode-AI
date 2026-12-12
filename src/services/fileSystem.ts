import type { FileNode, SearchHit, Workspace } from '../types/terminal'

const ignored = new Set([
  'node_modules', '.git', 'dist', 'build', '__pycache__', '.venv', '.next', '.cache', 'coverage',
])
const binary = /\.(?:7z|a|avi|avif|bin|bmp|class|db|dll|dmg|docx?|eot|exe|flac|gif|gz|heic|ico|iso|jpe?g|lib|m4a|mkv|mov|mp[34]|o|ogg|otf|pdf|png|pptx?|pyc|rar|so|sqlite3?|tar|tiff?|ttf|wasm|wav|web[mp]|woff2?|xlsx?|xz|zip)$/i
const secret = /^(?:\.env(?:\..*)?|\.npmrc|\.netrc|id_rsa|id_ed25519|.*\.(?:pem|key|p12|pfx))$/i
const MAX_BYTES = 1024 * 1024

interface OpenProject {
  info: Workspace
  root: FileSystemDirectoryHandle | null
  imported: Map<string, File>
  directories: string[]
}

let active: OpenProject | undefined
let sequence = 0

function project() {
  if (!active) throw new Error('Abra uma pasta com /open antes de acessar arquivos.')
  return active
}

function validPart(part: string) {
  return Boolean(part) && part !== '.' && part !== '..' && !ignored.has(part.toLowerCase()) &&
    !secret.test(part) && !/[\\:"\p{Cc}\p{Cf}]/u.test(part)
}

function validPath(path: string) {
  return path.split('/').every(validPart) && !binary.test(path)
}

export function validateEdit(path: string, content: string) {
  if (!validPath(path)) throw new Error(`Caminho inválido ou protegido: ${path}`)
  if (content.includes('\0') || new Blob([content]).size > MAX_BYTES) {
    throw new Error('Apenas arquivos de texto de até 1 MiB podem ser gravados.')
  }
}

async function isText(file: File) {
  if (file.size > MAX_BYTES) return false
  const bytes = await file.slice(0, 4096).arrayBuffer()
  try {
    const sample = new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: bytes.byteLength < file.size })
    return !sample.includes('\0')
  } catch {
    return false
  }
}

async function scan(root: FileSystemDirectoryHandle, prefix: string, paths: string[], directories: string[]) {
  for await (const [name, handle] of root.entries()) {
    if (!validPart(name)) continue
    const path = prefix + name
    if (handle.kind === 'directory') {
      directories.push(path)
      await scan(handle, `${path}/`, paths, directories)
    } else if (!binary.test(name) && await isText(await handle.getFile())) {
      paths.push(path)
    }
  }
}

function buildTree(paths: string[], directories: string[]) {
  const tree: FileNode[] = []
  const branches = new Map([['', tree]])
  function branch(path: string): FileNode[] {
    const existing = branches.get(path)
    if (existing) return existing
    const split = path.lastIndexOf('/')
    const parent = branch(path.substring(0, split))
    const children: FileNode[] = []
    parent.push({ kind: 'directory', name: path.slice(split + 1), path, children })
    branches.set(path, children)
    return children
  }
  for (const path of directories) branch(path)
  for (const path of paths) {
    const split = path.lastIndexOf('/')
    branch(path.substring(0, split)).push({ kind: 'file', name: path.slice(split + 1), path })
  }
  for (const entries of branches.values()) {
    entries.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'directory' ? -1 : 1)
  }
  return tree
}

export async function openProjectDirectory(): Promise<Workspace> {
  if (typeof window.showDirectoryPicker !== 'function') {
    throw new Error('Seleção de pasta indisponível. Use Chrome ou Edge em uma aba própria, via HTTPS ou localhost.')
  }
  const root = await window.showDirectoryPicker({ mode: 'read' })
  const paths: string[] = []
  const directories: string[] = []
  await scan(root, '', paths, directories)
  const info = {
    id: ++sequence, name: root.name, readOnly: false,
    paths: paths.sort(), tree: buildTree(paths, directories),
  }
  active = { info, root, directories, imported: new Map() }
  return info
}

// Abas incorporadas e navegadores sem File System Access podem importar apenas para leitura.
export async function importProjectFiles(files: FileList): Promise<Workspace> {
  const imported = new Map<string, File>()
  const name = files[0]?.webkitRelativePath.split('/')[0]
  if (!name) throw new Error('Selecione uma pasta com arquivos para importar.')
  for (const file of files) {
    const path = file.webkitRelativePath.slice(name.length + 1)
    if (validPath(path) && await isText(file)) imported.set(path, file)
  }
  const paths = [...imported.keys()].sort()
  const info = { id: ++sequence, name, paths, tree: buildTree(paths, []), readOnly: true }
  active = { info, root: null, directories: [], imported }
  return info
}

export async function listFiles() {
  return project().info.tree
}

export function formatTree(nodes: FileNode[], prefix = ''): string {
  return nodes.map((node, index) => {
    const last = index === nodes.length - 1
    const label = `${prefix}${last ? '└── ' : '├── '}${node.name}`
    if (node.kind === 'file') return label
    const children = formatTree(node.children, prefix + (last ? '    ' : '│   '))
    return `${label}/${children ? `\n${children}` : ''}`
  }).join('\n')
}

export function filePaths(nodes: FileNode[]): string[] {
  return nodes.flatMap(node => node.kind === 'directory' ? filePaths(node.children) : [node.path])
}

async function fileHandle(root: FileSystemDirectoryHandle, path: string, create: boolean) {
  const parts = path.split('/')
  const name = parts.pop()!
  let folder = root
  for (const part of parts) folder = await folder.getDirectoryHandle(part, { create })
  return folder.getFileHandle(name, { create })
}

export async function readOriginal(path: string): Promise<string | null> {
  if (!validPath(path)) throw new Error(`Caminho inválido ou protegido: ${path}`)
  const { root, imported } = project()
  try {
    const file = root ? await (await fileHandle(root, path, false)).getFile() : imported.get(path)
    if (!file) return null
    if (file.size > MAX_BYTES) throw new Error(`Arquivo acima do limite de 1 MiB: ${path}`)
    const buffer = await file.arrayBuffer()
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buffer)
    if (text.includes('\0')) throw new Error(`Arquivo binário ignorado: ${path}`)
    return text
  } catch (error) {
    if (error instanceof DOMException && error.name === 'NotFoundError') return null
    throw error
  }
}

export async function readFile(relativePath: string) {
  if (!project().info.paths.includes(relativePath)) throw new Error(`Arquivo fora do índice: ${relativePath}`)
  const text = await readOriginal(relativePath)
  if (text === null) throw new Error(`Arquivo não encontrado: ${relativePath}`)
  return text
}

export async function searchInFiles(term: string, signal?: AbortSignal) {
  if (!term.trim()) throw new Error('Informe um termo de busca.')
  const hits: SearchHit[] = []
  const needle = term.toLowerCase()
  for (const path of project().info.paths) {
    signal?.throwIfAborted()
    const content = await readOriginal(path)
    if (content === null) continue
    const lines = content.split(/\r?\n/)
    for (const [i, text] of lines.entries()) {
      if (!text.toLowerCase().includes(needle)) continue
      hits.push({ path, line: i + 1, text: text.slice(0, 500) })
      if (hits.length === 100) return hits
    }
  }
  return hits
}

// A revisão contém o projeto e a versão que o usuário viu, inclusive null para arquivos novos.
export async function writeFile(
  relativePath: string,
  newContent: string,
  review?: { projectId: number; original: string | null },
): Promise<Workspace> {
  if (!review) throw new Error('É necessário aprovar a revisão antes de gravar.')
  validateEdit(relativePath, newContent)
  const current = project()
  const { root, info } = current
  if (info.id !== review.projectId) throw new Error('A pasta mudou. Solicite uma nova proposta.')
  if (!root) throw new Error('Esta pasta foi importada apenas para leitura.')
  if (root.requestPermission && await root.requestPermission({ mode: 'readwrite' }) !== 'granted') {
    throw new Error('Permissão de gravação negada pelo navegador.')
  }
  if (current !== active || await readOriginal(relativePath) !== review.original) {
    throw new Error('O arquivo mudou desde a revisão. Nada foi gravado. Solicite uma nova proposta.')
  }
  const handle = await fileHandle(root, relativePath, review.original === null)
  const stream = await handle.createWritable()
  try {
    await stream.write(newContent)
    await stream.close()
  } catch (error) {
    await stream.abort().catch(() => undefined)
    throw error
  }
  if (!info.paths.includes(relativePath)) {
    const paths = [...info.paths, relativePath].sort()
    current.info = { ...info, paths, tree: buildTree(paths, current.directories) }
  }
  return current.info
}
