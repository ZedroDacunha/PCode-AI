export type ApiStatus = 'checking' | 'online' | 'offline'
export type HeaderMenu = 'api' | 'model' | null

export type FileNode = { name: string; path: string } & (
  | { kind: 'file' }
  | { kind: 'directory'; children: FileNode[] }
)

export interface Workspace {
  id: number
  name: string
  tree: FileNode[]
  paths: string[]
  readOnly: boolean
}

export interface SearchHit {
  path: string
  line: number
  text: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

export interface ChatPayload {
  prompt: string
  history: ChatMessage[]
  model: string
  workspace_tree: FileNode[] | null
  attached_files: { path: string; content: string }[]
}

export type ToolCall =
  | { name: 'list_files'; arguments: Record<string, never> }
  | { name: 'read_file'; arguments: { path: string } }
  | { name: 'search_in_files'; arguments: { term: string } }

export type ToolResult = string | string[] | SearchHit[]

export interface FileEdit {
  path: string
  new_content: string
  explanation: string
}

export interface StreamCallbacks {
  apiUrl: string
  signal: AbortSignal
  onConnection: (online: boolean) => void
  onToken: (text: string) => void
  onToolCall: (call: ToolCall, example?: string) => Promise<ToolResult>
  onFileEdit: (edit: FileEdit, example?: string) => Promise<void>
  onNotice: (text: string) => void
  onDone?: () => void
}

export interface Review extends FileEdit {
  projectId: number | null
  original: string | null
  simulation: boolean
  status: 'pending' | 'saving' | 'applied' | 'rejected' | 'expired'
  error?: string
}

export type Output =
  | { kind: 'input' | 'answer' | 'tree'; text: string }
  | { kind: 'notice'; tone: 'success' | 'info' | 'warning' | 'error'; text: string; canImport?: boolean }
  | { kind: 'help' }
  | { kind: 'file'; path: string; content: string }
  | { kind: 'tool'; call: ToolCall; summary: string; failed: boolean }
  | { kind: 'edit'; review: Review }

export type Entry = Output & { id: number }
