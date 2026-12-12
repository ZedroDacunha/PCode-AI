import type { ChatPayload, StreamCallbacks } from '../types/terminal'
import { countLines, quantity } from '../utils/format'
import { filePaths } from './fileSystem'

async function typeText(text: string, callbacks: StreamCallbacks) {
  const chars = Array.from(text)
  for (let i = 0; i < chars.length; i += 3) {
    callbacks.signal.throwIfAborted()
    callbacks.onToken(chars.slice(i, i + 3).join(''))
    await new Promise(resolve => setTimeout(resolve, 22))
  }
  callbacks.signal.throwIfAborted()
}

export async function runDemo(callbacks: StreamCallbacks) {
  const path = 'src/saudacao.py'
  const example = 'def saudar(nome):\n    return "Olá, " + nome + "!"\n'
  callbacks.onNotice('Demonstração local • Arquivo virtual, sem alterações no seu disco.')
  await typeText(`Vou revisar a função \`saudar\` em \`${path}\`.`, callbacks)
  await callbacks.onToolCall({ name: 'read_file', arguments: { path } }, example)
  await typeText(
    `\`\`\`python\n${example}\`\`\`\n\n` +
    'Um nome vazio produz “Olá, !”. Vou remover os espaços extras, usar “mundo” como padrão e adicionar anotações de tipo.',
    callbacks,
  )
  await callbacks.onFileEdit({
    path,
    explanation: 'Tratar nomes vazios e simplificar a interpolação da saudação.',
    new_content: 'def saudar(nome: str) -> str:\n    nome = nome.strip() or "mundo"\n    return f"Olá, {nome}!"\n',
  }, example)
  callbacks.onDone?.()
}

export async function simulateOffline(payload: ChatPayload, callbacks: StreamCallbacks) {
  callbacks.onConnection(false)
  callbacks.onNotice('API Python offline. Esta resposta é uma simulação local.')
  if (payload.workspace_tree === null) {
    const wantsCode = /\b(código|python|função|exemplo|script|teste)\b/i.test(payload.prompt)
    const example = wantsCode
      ? 'Aqui está um exemplo de função Python com um teste simples:\n\n```python\ndef dobro(n: int) -> int:\n    return n * 2\n\nassert dobro(21) == 42\n```\n\n'
      : 'Posso explorar seus arquivos e montar uma proposta de documentação mesmo sem o modelo conectado.\n\n'
    await typeText(example + 'Para trabalhar com seu projeto, clique em **Abrir Pasta** e anexe um arquivo. Para conectar o modelo, clique em **Offline** no topo do chat.', callbacks)
  } else {
    await callbacks.onToolCall({ name: 'list_files', arguments: {} })
    const paths = filePaths(payload.workspace_tree)
    const target = payload.attached_files[0]?.path ?? paths.find(path => payload.prompt.includes(path)) ??
      paths.find(path => /\.(py|tsx?|jsx?|rs|go|java)$/i.test(path)) ?? paths[0]
    let detail = ''
    if (target) {
      const content = await callbacks.onToolCall({ name: 'read_file', arguments: { path: target } })
      const lines = typeof content === 'string' ? countLines(content) : 0
      detail = `O arquivo \`${target}\` tem ${quantity(lines, 'linha')}. `
    }
    let path = 'MAPA_DO_PROJETO.md'
    for (let i = 2; paths.includes(path); i++) path = `MAPA_DO_PROJETO_${i}.md`
    const files = paths.slice(0, 100).map(name => `- \`${name}\``).join('\n')
    await typeText(`${detail}Encontrei ${quantity(paths.length, 'arquivo')} de texto. Sem o modelo, posso gerar um mapa local do projeto. Revise a proposta antes de gravar.`, callbacks)
    await callbacks.onFileEdit({
      path,
      explanation: 'Criar um índice local com até 100 caminhos, sem modificar os arquivos existentes.',
      new_content: `# Mapa do projeto\n\n${detail}Total de arquivos de texto: ${paths.length}.\n${files ? `\n${files}\n` : ''}`,
    })
  }
  callbacks.onDone?.()
}
