export const commands = [
  { name: '/help', usage: '/help', description: 'Ver todos os comandos e atalhos' },
  { name: '/open', usage: '/open', description: 'Abrir uma pasta local' },
  { name: '/files', usage: '/files', description: 'Exibir a árvore de arquivos' },
  { name: '/api', usage: '/api <url>', description: 'Configurar e testar a API Python' },
  { name: '/model', usage: '/model <nome>', description: 'Escolher o modelo' },
  { name: '/demo', usage: '/demo', description: 'Executar uma demonstração local' },
  { name: '/clear', usage: '/clear', description: 'Começar um novo chat' },
] as const

export type Command = typeof commands[number]['name']

export function parseCommand(value: string) {
  const input = value.trim()
  if (!input.startsWith('/')) return null
  const [word] = input.split(/\s+/, 1)
  const command = commands.find(({ name }) => name === word.toLowerCase())
  return { command, word, argument: input.slice(word.length).trim() }
}

export function completionAt(value: string, caret: number) {
  const before = value.slice(0, caret)
  if (/^\/[\w-]*$/.test(before)) {
    return { kind: 'command' as const, query: before.toLowerCase(), start: 0 }
  }
  const match = /(?:^|\s)(@(?:"([^"\n]*)|([^\s"]*)))$/.exec(before)
  if (!match) return null
  return {
    kind: 'file' as const,
    query: (match[2] ?? match[3]).toLowerCase(),
    start: caret - match[1].length,
  }
}

export function fileReference(path: string) {
  return /\s/.test(path) ? `@"${path}"` : `@${path}`
}

export function insertFileReference(text: string, path: string, start: number, end = start) {
  const mention = completionAt(text, start)
  const before = text.slice(0, mention?.kind === 'file' ? mention.start : start)
  const after = text.slice(end)
  const space = before && !/\s$/.test(before) ? ' ' : ''
  const prefix = before + space + fileReference(path)
  const suffix = /^\s/.test(after) ? after : ` ${after}`
  return { text: prefix + suffix, caret: prefix.length + 1 }
}

export function referencedPaths(prompt: string, paths: string[]) {
  const available = new Set(paths)
  const result = new Set<string>()
  for (const match of prompt.matchAll(/(?:^|\s)@(?:"([^"\n]+)"|([^\s"]+))/g)) {
    const raw = match[1] ?? match[2]
    const path = available.has(raw) ? raw : raw.replace(/[.,;:!?)\]]+$/, '')
    if (available.has(path)) result.add(path)
  }
  return [...result]
}
