# Planejamento do Projeto: AI Code Terminal (Estilo Claude Code / Codex Web)

## 1. Visão Geral

Aplicação web *client-side* (100% estática, hospedável no GitHub Pages) que emula a experiência de um agente de programação em linha de comando (CLI), semelhante ao Claude Code e OpenAI Codex CLI. A aplicação permite conversar com modelos de IA, ler diretórios locais do usuário, analisar código e propor edições com visualização de *diff* e aprovação manual.

## 2. Stack Tecnológica

- **Core:** React 18 + TypeScript + Vite
- **Estilização:** Tailwind CSS (tema escuro estilo terminal/CMD)
- **Ícones:** Lucide React
- **Renderização de Código/Texto:** `react-markdown`, `rehype-highlight` (destaque de sintaxe) e biblioteca `diff` (comparação de alterações linha a linha)
- **Acesso a Arquivos Locais:** File System Access API nativa do navegador (`window.showDirectoryPicker`)
- **Hospedagem:** GitHub Pages (via GitHub Actions)

## 3. Arquitetura de Pastas (React + Vite)

```text
ai-code-terminal/
├── .github/
│   └── workflows/
│       └── deploy.yml           # Pipeline de build e deploy automático no GitHub Pages
├── public/
├── src/
│   ├── components/
│   │   ├── TerminalOutput.tsx   # Histórico de logs, respostas em streaming e blocos de código
│   │   ├── TerminalInput.tsx    # Linha de comando ativa, histórico (setas ↑/↓) e autocomplete
│   │   ├── DiffViewer.tsx       # Exibição visual de alterações (+ verde / - vermelho) com botões [Aceitar/Rejeitar]
│   │   └── StatusBar.tsx        # Barra inferior (modelo ativo, pasta aberta, tokens/status)
│   ├── services/
│   │   ├── llmService.ts        # Cliente HTTP com suporte a Streaming (SSE) e Tool Calling
│   │   └── fileSystemService.ts # Wrapper para ler/escrever arquivos locais via File System API
│   ├── types/
│   │   └── terminal.ts          # Tipagens de mensagens, comandos e ferramentas do agente
│   ├── utils/
│   │   └── commandParser.ts     # Interpretador de comandos slash (/help, /open, /config, /clear)
│   ├── App.tsx                  # Orquestrador principal de estado e loop do agente
│   └── main.tsx
├── package.json
├── tailwind.config.js
└── vite.config.ts               # Configuração com base: '/nome-do-repo/'
```

## 4. Funcionalidades Principais (Módulos)

### A. Interface de Linha de Comando (CLI Web)

- Visual minimalista monocromático/escuro com fonte monoespaçada (`JetBrains Mono` ou `Fira Code`).
- Suporte a comandos internos:
  - `/help` — Lista todos os comandos disponíveis.
  - `/config` — Abre fluxo interativo no terminal para salvar API Key e escolher provedor/modelo no `localStorage`.
  - `/open` — Abre o seletor de pastas do sistema operacional para dar contexto à IA.
  - `/files` — Exibe a árvore de arquivos carregada no momento.
  - `/clear` — Limpa o histórico visual do terminal.

### B. Motor de IA e Streaming (`llmService.ts`)

- Arquitetura *Bring Your Own Key* (BYOK): chaves armazenadas exclusivamente no `localStorage` do navegador do usuário.
- Respostas em tempo real (*streaming* caractere por caractere).
- *System Prompt* especializado em engenharia de software (focado em respostas objetivas, análise de contexto e código limpo).

### C. Modo Agente & Manipulação de Arquivos (`fileSystemService.ts`)

- Leitura recursiva de pastas locais ignorando automaticamente diretórios pesados (`node_modules`, `.git`, `dist`, `.next`).
- **Ferramentas (Function Calling) expostas à IA:**
  1. `list_directory`: Consulta a estrutura de pastas do projeto aberto.
  2. `read_file`: Lê o conteúdo de um arquivo específico para análise.
  3. `propose_edit`: Envia uma proposta de alteração de código para aprovação do usuário.
- **Trava de Segurança:** Nenhuma alteração é gravada diretamente no disco sem antes exibir o `DiffViewer` e receber confirmação explícita do usuário.

## 5. Roadmap de Desenvolvimento (Para o Prompt do Arena AI)

1. **Fase 1:** Setup do projeto Vite + React + TypeScript + Tailwind e construção da UI base do terminal (Input, Output, StatusBar e comandos `/help` e `/clear`).
2. **Fase 2:** Integração com API de IA via `fetch` + Streaming e comando `/config` com persistência em `localStorage`.
3. **Fase 3:** Implementação da `File System Access API` (`/open` e `/files`) e envio da árvore de arquivos no contexto.
4. **Fase 4:** Implementação do loop de Agente (*Tool Calling*) + componente `DiffViewer` para aprovação de edições no disco.
5. **Fase 5:** Configuração do `vite.config.ts` e workflow do GitHub Actions para deploy no GitHub Pages.
