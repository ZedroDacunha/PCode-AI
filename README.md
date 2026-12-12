# PCode AI

Chat de programação em português, feito com React 18, TypeScript, Vite e Tailwind CSS. Abra uma pasta, converse sobre os arquivos e revise as alterações antes de salvá-las. O projeto inclui um backend local em PyTorch + FastAPI que treina do zero na sua máquina, sem depender de APIs externas.

## Rodar localmente

Use Node.js 22.12 ou superior e npm. Na raiz do repositório:

```bash
npm install
npm run dev
```

Abra a URL indicada pelo Vite. Para experimentar sem servidor Python, clique no **?** ao lado de **Anexar arquivo** e escolha **Testar uma revisão de código**. A demonstração usa um arquivo virtual em Python e mostra uma resposta em streaming. Aprovar essa demonstração **não grava arquivos**.

## Backend local (PyTorch + FastAPI)

O backend treina um pequeno modelo de linguagem do zero na sua máquina, sem enviar dados para a nuvem. Use Python 3.11 ou superior.

### Gerar o projeto

```bash
python montar_projeto.py
```

Esse script cria a pasta `pcode-backend/` com os cinco arquivos necessários: `requirements.txt`, `tokenizer.py`, `model.py`, `train.py` e `server.py`.

### Instalar dependências

```bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r pcode-backend/requirements.txt
```

### Treinar o modelo

```bash
python pcode-backend/train.py --version voxelcraft-v0.1
```

O treino usa 800 passos por padrão em CPU (cerca de 2 minutos). O checkpoint fica em `pcode-backend/checkpoints/voxelcraft-v0.1.pt`. Para um teste rápido:

```bash
python pcode-backend/train.py --version teste-rapido --steps 10
```

### Iniciar a API

```bash
python pcode-backend/server.py
```

A API fica disponível em `http://localhost:8000`. O frontend detecta automaticamente e carrega o modelo treinado. Para expor em rede local (desenvolvimento apenas), use `PCODE_HOST=0.0.0.0 python pcode-backend/server.py`.

### Escolher outro checkpoint

No chat, clique no indicador de modelo no cabeçalho para listar os checkpoints disponíveis e trocar entre eles. O comando `/model` também funciona.

## Usar o chat

- Os três cartões iniciais preenchem o campo de mensagem. Você pode editar o pedido antes de enviar.
- Clique em **Abrir Pasta** em uma aba própria do Chrome ou Edge. Para trocar de projeto, clique no nome da pasta no cabeçalho. O botão no canto superior esquerdo mostra ou recolhe o painel de arquivos.
- Clique no arquivo para inserir sua referência na mensagem. O ícone de olho mostra o conteúdo sem anexá-lo. Você também pode pesquisar pelo botão **Anexar arquivo** ou digitando `@`.
- Clique no indicador **Online** ou **Offline** para configurar a conexão com a API e escolher o modelo. Sem a API, as respostas são simulações locais, sinalizadas no chat.
- Expanda uma leitura ou busca para ver o resultado da ação. Use **Copiar** para copiar um bloco de código.
- Na revisão, compare as linhas removidas (vermelho) e adicionadas (verde). **Aplicar alteração** confirma a escrita. **Ignorar** descarta aquela proposta sem alterar o arquivo.
- **Novo Chat** cancela a resposta em andamento e limpa a conversa, o rascunho e o histórico sem fechar a pasta.

Para testar uma gravação real com a API desligada, abra uma pasta de teste com permissão de escrita e envie uma mensagem citando um arquivo, por exemplo `Analise @src/main.py`. O simulador propõe criar um índice em Markdown. Nenhum arquivo é criado antes da sua aprovação.

## Comandos e teclas

| Comando | Ação |
| --- | --- |
| `/help` | Mostra comandos e atalhos. |
| `/open` | Abre uma pasta local com a File System Access API. |
| `/files` | Mostra a árvore de arquivos indexados. |
| `/api http://localhost:8000` | Salva a URL e testa a conexão. Sem argumento, abre a configuração. |
| `/model voxelcraft-v0.1-alpha` | Seleciona o modelo. Sem argumento, abre o seletor. |
| `/demo` | Executa a demonstração virtual independentemente da API. |
| `/clear` | Equivale a **Novo Chat**. |

- `Enter` envia, `Shift + Enter` quebra linha e `Esc` fecha sugestões ou interrompe uma resposta.
- `↑` e `↓` percorrem o histórico ou as sugestões. `Tab` completa o item selecionado.
- `/` abre o menu de comandos. `@` busca arquivos por caminho. Para nomes com espaços, use `@"src/meu arquivo.py"`.

## Acesso aos arquivos e privacidade

- O navegador exige um contexto seguro (HTTPS ou localhost) e uma interação do usuário para escolher a pasta. Em ambientes sem acesso direto ao disco, a interface oferece importação de pasta somente para leitura quando o navegador suporta `webkitdirectory`.
- A indexação ignora `node_modules`, `.git`, `dist`, `build`, `__pycache__`, `.venv`, `.next`, `.cache`, `coverage`, alguns nomes sensíveis como `.env`, extensões binárias e arquivos acima de 1 MiB. Use arquivos de texto UTF-8. Para reindexar mudanças feitas por fora, abra a pasta novamente.
- Apenas o modelo e a URL ficam no `localStorage`. O histórico e os identificadores de pasta ficam em memória. Trocar de pasta ou de API reinicia o contexto enviado ao modelo.
- **Use uma API de confiança.** O servidor recebe o prompt, o histórico, a árvore, os anexos e o resultado das ferramentas de leitura que solicitar. Os filtros de nomes não substituem uma revisão dos dados da pasta.
- Não há execução de shell nem ferramenta de escrita direta. Uma proposta `file_edit` cria uma revisão, não uma gravação. Após a aprovação, o frontend pede permissão de escrita e confere a versão do arquivo. Trocar a pasta, alterar o original ou criar o destino antes da aprovação impede a gravação daquela versão.
- O botão **Auto-aplicar** no compositor aplica propostas automaticamente quando a pasta tem permissão de escrita, a API está online, o contexto é completo e o arquivo não foi alterado desde a leitura. Ele começa desligado e só aparece quando há uma pasta com permissão de escrita. Use com cuidado em projetos importantes.

## Contrato com FastAPI

O valor padrão de `apiUrl` é `http://localhost:8000`. O servidor de desenvolvimento Vite encaminha os pedidos locais da porta 8000 por um proxy relativo em `/__voxelcraft`. A URL configurada pode conter um prefixo de rota. Não use credenciais, parâmetros ou fragmentos na URL.

### `GET /health`

Responda com HTTP 200 e JSON:

```json
{
  "status": "ok",
  "model": "voxelcraft-v0.1",
  "trained": true,
  "device": "cpu",
  "checkpoints": ["voxelcraft-v0.1"]
}
```

O teste de conexão tem limite de 3 segundos. Sem conexão no início de um turno, o chat indica o modo de simulação.

### `POST /checkpoints/load`

Troca o modelo ativo. Recebe `{"model": "voxelcraft-v0.1"}` e devolve o mesmo formato do `/health`.

### `POST /chat/stream`

O cliente envia `Content-Type: application/json` e `Accept: text/event-stream`. Exemplo de requisição:

```json
{
  "prompt": "Revise @src/main.py",
  "history": [{"role": "user", "content": "Oi"}, {"role": "assistant", "content": "Olá!"}],
  "model": "voxelcraft-v0.1",
  "workspace_tree": ["src/main.py", "src/utils.py"],
  "attached_files": {"src/main.py": "print('Olá')\n"},
  "max_new_tokens": 384,
  "temperature": 0.6,
  "top_k": 20
}
```

`history` contém até 20 mensagens anteriores. `workspace_tree` aceita uma lista de caminhos ou uma árvore aninhada. `attached_files` é um dicionário caminho→conteúdo (também aceita uma lista de `{path, content}`). Os campos `max_new_tokens`, `temperature` e `top_k` são opcionais.

O servidor responde com um fluxo SSE em UTF-8. Cada evento usa `data:` com JSON:

```text
data: {"type": "token", "content": "Vou conferir o ponto de entrada. "}

data: {"type": "file_edit", "path": "src/main.py", "new_content": "def saudar():\n    print('Olá')\n\nsaudar()\n", "explanation": "Extrair a saudação para uma função."}

data: {"type": "done"}

```

`new_content` é sempre o novo arquivo inteiro, não um patch. O modelo usa `<<<EDIT path="...">>><<<END_EDIT>>>` internamente; o servidor converte em eventos `file_edit`. O cabeçalho `X-PCode-Context: partial` indica que os anexos excederam a janela e foram truncados.

### `POST /chat/tool-result`

Recebe o resultado de uma ferramenta solicitada por `tool_call`. Exemplo:

```json
{
  "tool_call_id": "leitura-17",
  "name": "read_file",
  "result": "print('Olá')\n"
}
```

| `name` | `arguments` | `result` |
| --- | --- | --- |
| `list_files` | `{}` | Lista de caminhos relativos de arquivos. |
| `read_file` | `{"path":"src/main.py"}` | Texto do arquivo indexado. |
| `search_in_files` | `{"term":"olá"}` | Até 100 objetos com `path`, `line` (começa em 1) e `text` (até 500 caracteres). |

Se uma leitura falhar, o POST leva `error` no lugar de `result`.

## Testes, build e publicação

```bash
npm test
npm run build
npm run preview
```

O build verifica os tipos e gera `dist/`. Com `base: './'` no Vite, os assets funcionam em subcaminhos como `/PCode-AI/`.

Para publicar, selecione **Settings → Pages → Source → GitHub Actions** no repositório. O workflow `.github/workflows/deploy.yml` instala as versões do lockfile, roda os testes, compila e publica `dist/` em pushes para `main` ou por disparo manual.

O GitHub Pages não executa Python nem o proxy do Vite. Na versão publicada, `localhost` é a máquina de quem abriu o site. Permita a origem exata do frontend no CORS da API, com os métodos `GET` e `POST` e os cabeçalhos `Content-Type` e `Accept`. O navegador pode exigir autorização para acesso à rede local. Se o acesso HTTP for bloqueado, configure uma API HTTPS acessível por `/api`.

## Estrutura do repositório

```text
PCode-AI/
├── .github/
│   └── workflows/
│       └── deploy.yml
├── .gitignore
├── pcode-backend/
│   ├── model.py          # Transformer causal PyTorch
│   ├── tokenizer.py      # Tokenizador por caractere
│   ├── train.py          # Treinamento do zero
│   ├── server.py         # API FastAPI + SSE
│   ├── requirements.txt
│   ├── dataset/          # Arquivos de treino (gerados)
│   └── checkpoints/      # Modelos .pt salvos (gerados)
├── public/
│   └── pcode.svg
├── src/
│   ├── components/
│   │   ├── CommandInput.tsx
│   │   ├── DiffViewer.tsx
│   │   ├── Header.tsx
│   │   ├── MarkdownOutput.tsx
│   │   ├── Sidebar.tsx
│   │   ├── TerminalOutput.tsx
│   │   └── Welcome.tsx
│   ├── services/
│   │   ├── aiClient.ts
│   │   ├── fileSystem.ts
│   │   ├── simulator.ts
│   │   └── stream.ts
│   ├── types/
│   │   └── terminal.ts
│   ├── utils/
│   │   ├── commandParser.ts
│   │   ├── format.ts
│   │   └── settings.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── tests/
│   ├── aiClient.test.ts
│   ├── commands.test.ts
│   ├── fileSystem.test.ts
│   └── review.test.ts
├── README.md
├── arquivo.MD
├── index.html
├── montar_projeto.py     # Gera a pasta pcode-backend/
├── package-lock.json
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

`arquivo.MD` preserva o planejamento original. O contrato implementado para o PCode AI está descrito neste README e tipado em `src/types/terminal.ts`.
