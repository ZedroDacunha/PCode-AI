"""Gera um dataset sintético com mais de 450 blocos únicos para o treino do voxelcraft-v0.2."""

import argparse
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATASET_DIR = ROOT / "dataset"

END = "<|end|>"


def bloco(texto: str) -> str:
    return texto.strip() + "\n" + END + "\n"


def qa(pergunta: str, resposta: str) -> str:
    return bloco(f"### Pergunta: {pergunta}\n### Resposta: {resposta}")


def edit(pergunta: str, explicacao: str, path: str, codigo: str, arquivo: str | None = None) -> str:
    ctx = f"### Arquivo: {path}\n{arquivo}\n\n" if arquivo else ""
    corpo = (
        f"{ctx}### Pergunta: {pergunta}\n### Resposta: {explicacao}\n"
        f'<<<EDIT path="{path}">>>\n{codigo}\n<<<END_EDIT>>>'
    )
    return bloco(corpo)


# ============================================================================
# Categoria 1 — Python: funções matemáticas e conversões
# ============================================================================

def _py_math() -> list[str]:
    b = []
    ops = [
        ("somar", "+", "a + b"), ("subtrair", "-", "a - b"),
        ("multiplicar", "*", "a * b"), ("dividir", "/", "a / b"),
        ("resto", "%", "a % b"), ("potencia", "**", "a ** b"),
        ("divisao_inteira", "//", "a // b"),
    ]
    for nome, op, expr in ops:
        b.append(qa(f"Função para {nome.replace('_', ' ')} dois números",
                     f"```python\ndef {nome}(a, b):\n    return {expr}\n```"))
        b.append(qa(f"Como {nome.replace('_', ' ')} em Python?",
                     f"Use o operador `{op}`:\n```python\ndef {nome}(a, b):\n    return {expr}\n```"))

    funcs = [
        ("absoluto", "a", "abs(a)", "float"),
        ("arredondar", "a, casas=2", "round(a, casas)", "float"),
        ("maximo", "a, b", "max(a, b)", "int | float"),
        ("minimo", "a, b", "min(a, b)", "int | float"),
        ("raiz_quadrada", "n", "n ** 0.5", "float"),
        ("quadrado", "n", "n ** 2", "int | float"),
        ("cubo", "n", "n ** 3", "int | float"),
        ("modulo", "n", "abs(n)", "int | float"),
    ]
    for nome, params, expr, ret in funcs:
        b.append(qa(f"Função {nome.replace('_', ' ')} em Python",
                     f"```python\ndef {nome}({params}) -> {ret}:\n    return {expr}\n```"))

    conversions = [
        ("celsius_para_fahrenheit", "c", "c * 9 / 5 + 32", "Celsius para Fahrenheit"),
        ("fahrenheit_para_celsius", "f", "(f - 32) * 5 / 9", "Fahrenheit para Celsius"),
        ("km_para_milhas", "km", "km * 0.621371", "quilômetros para milhas"),
        ("milhas_para_km", "mi", "mi / 0.621371", "milhas para quilômetros"),
        ("metros_para_pes", "m", "m * 3.28084", "metros para pés"),
        ("pes_para_metros", "ft", "ft / 3.28084", "pés para metros"),
        ("kg_para_libras", "kg", "kg * 2.20462", "quilogramas para libras"),
        ("libras_para_kg", "lb", "lb / 2.20462", "libras para quilogramas"),
        ("litros_para_galoes", "l", "l * 0.264172", "litros para galões"),
        ("graus_para_radianos", "g", "g * 3.14159265 / 180", "graus para radianos"),
    ]
    for nome, param, expr, desc in conversions:
        b.append(qa(f"Converter {desc}",
                     f"```python\ndef {nome}({param}: float) -> float:\n    return {expr}\n```"))

    b.append(qa("Calcular a média de uma lista",
                 "```python\ndef media(nums: list[float]) -> float:\n    if not nums:\n        return 0.0\n    return sum(nums) / len(nums)\n```"))
    b.append(qa("Função fatorial",
                 "```python\ndef fatorial(n: int) -> int:\n    r = 1\n    for i in range(2, n + 1):\n        r *= i\n    return r\n```"))
    b.append(qa("Função Fibonacci",
                 "```python\ndef fibonacci(n: int) -> int:\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n```"))
    b.append(qa("Verificar se número é primo",
                 "```python\ndef eh_primo(n: int) -> bool:\n    if n < 2:\n        return False\n    for i in range(2, int(n**0.5)+1):\n        if n % i == 0:\n            return False\n    return True\n```"))
    b.append(qa("Área de um círculo",
                 "```python\nimport math\ndef area_circulo(r: float) -> float:\n    return math.pi * r ** 2\n```"))
    b.append(qa("Perímetro de um retângulo",
                 "```python\ndef perimetro(l: float, a: float) -> float:\n    return 2 * (l + a)\n```"))
    b.append(qa("Calcular IMC",
                 "```python\ndef imc(peso: float, altura: float) -> float:\n    return peso / altura ** 2\n```"))
    b.append(qa("MDC de dois números",
                 "```python\ndef mdc(a: int, b: int) -> int:\n    while b:\n        a, b = b, a % b\n    return a\n```"))
    b.append(qa("MMC de dois números",
                 "```python\ndef mmc(a: int, b: int) -> int:\n    def mdc(x, y):\n        while y:\n            x, y = y, x % y\n        return x\n    return abs(a * b) // mdc(a, b)\n```"))
    b.append(qa("Soma dos dígitos de um número",
                 "```python\ndef soma_digitos(n: int) -> int:\n    return sum(int(d) for d in str(abs(n)))\n```"))
    return b


# ============================================================================
# Categoria 2 — Python: validações e strings
# ============================================================================

def _py_strings() -> list[str]:
    b = []
    b.append(qa("Verificar se é par", "```python\ndef eh_par(n: int) -> bool:\n    return n % 2 == 0\n```"))
    b.append(qa("Verificar se é ímpar", "```python\ndef eh_impar(n: int) -> bool:\n    return n % 2 != 0\n```"))
    b.append(qa("Verificar palíndromo", "```python\ndef eh_palindromo(s: str) -> bool:\n    s = s.lower().replace(' ','')\n    return s == s[::-1]\n```"))
    b.append(qa("Ano bissexto", "```python\ndef eh_bissexto(ano: int) -> bool:\n    return ano % 4 == 0 and (ano % 100 != 0 or ano % 400 == 0)\n```"))
    b.append(qa("É positivo?", "```python\ndef eh_positivo(n: float) -> bool:\n    return n > 0\n```"))
    b.append(qa("É negativo?", "```python\ndef eh_negativo(n: float) -> bool:\n    return n < 0\n```"))
    b.append(qa("Só dígitos?", "```python\ndef so_digitos(s: str) -> bool:\n    return s.isdigit()\n```"))
    b.append(qa("Só letras?", "```python\ndef so_letras(s: str) -> bool:\n    return s.isalpha()\n```"))
    b.append(qa("É alfanumérico?", "```python\ndef eh_alfanumerico(s: str) -> bool:\n    return s.isalnum()\n```"))
    b.append(qa("Email válido simples", "```python\ndef email_valido(e: str) -> bool:\n    return '@' in e and '.' in e.split('@')[-1]\n```"))
    b.append(qa("Lista vazia?", "```python\ndef lista_vazia(l: list) -> bool:\n    return len(l) == 0\n```"))
    b.append(qa("No intervalo?", "```python\ndef no_intervalo(n, min, max) -> bool:\n    return min <= n <= max\n```"))
    b.append(qa("Contar vogais", "```python\ndef contar_vogais(s: str) -> int:\n    return sum(1 for c in s.lower() if c in 'aeiou')\n```"))
    b.append(qa("Inverter string", "```python\ndef inverter(s: str) -> str:\n    return s[::-1]\n```"))
    b.append(qa("Capitalizar palavras", "```python\ndef capitalizar(s: str) -> str:\n    return s.title()\n```"))
    b.append(qa("Remover espaços extras", "```python\ndef limpar(s: str) -> str:\n    return ' '.join(s.split())\n```"))
    b.append(qa("Truncar string", "```python\ndef truncar(s: str, n: int) -> str:\n    return s[:n] + '...' if len(s) > n else s\n```"))
    b.append(qa("Slug de uma string", "```python\ndef slug(s: str) -> str:\n    return s.lower().strip().replace(' ', '-')\n```"))
    b.append(qa("Contar palavras", "```python\ndef contar_palavras(s: str) -> int:\n    return len(s.split())\n```"))
    b.append(qa("Primeira palavra", "```python\ndef primeira_palavra(s: str) -> str:\n    return s.split()[0] if s.split() else ''\n```"))
    b.append(qa("Última palavra", "```python\ndef ultima_palavra(s: str) -> str:\n    parts = s.split()\n    return parts[-1] if parts else ''\n```"))
    b.append(qa("Repetir string N vezes", "```python\ndef repetir(s: str, n: int) -> str:\n    return s * n\n```"))
    b.append(qa("Converter para maiúsculas", "```python\ndef para_maiusculas(s: str) -> str:\n    return s.upper()\n```"))
    b.append(qa("Converter para minúsculas", "```python\ndef para_minusculas(s: str) -> str:\n    return s.lower()\n```"))
    b.append(qa("Verificar se começa com prefixo", "```python\ndef comeca_com(s: str, prefixo: str) -> bool:\n    return s.startswith(prefixo)\n```"))
    b.append(qa("Verificar se termina com sufixo", "```python\ndef termina_com(s: str, sufixo: str) -> bool:\n    return s.endswith(sufixo)\n```"))
    return b


# ============================================================================
# Categoria 3 — Python: listas e dicionários
# ============================================================================

def _py_listas() -> list[str]:
    b = []
    b.append(qa("Filtrar pares", "```python\ndef filtrar_pares(l: list[int]) -> list[int]:\n    return [n for n in l if n % 2 == 0]\n```"))
    b.append(qa("Filtrar ímpares", "```python\ndef filtrar_impares(l: list[int]) -> list[int]:\n    return [n for n in l if n % 2 != 0]\n```"))
    b.append(qa("Filtrar positivos", "```python\ndef filtrar_positivos(l: list[float]) -> list[float]:\n    return [n for n in l if n > 0]\n```"))
    b.append(qa("Ordenar crescente", "```python\ndef ordenar(l: list) -> list:\n    return sorted(l)\n```"))
    b.append(qa("Ordenar decrescente", "```python\ndef ordenar_dec(l: list) -> list:\n    return sorted(l, reverse=True)\n```"))
    b.append(qa("Remover duplicatas", "```python\ndef sem_duplicatas(l: list) -> list:\n    return list(dict.fromkeys(l))\n```"))
    b.append(qa("Maior elemento", "```python\ndef maior(l: list) -> int:\n    return max(l)\n```"))
    b.append(qa("Menor elemento", "```python\ndef menor(l: list) -> int:\n    return min(l)\n```"))
    b.append(qa("Somar elementos", "```python\ndef somar_lista(l: list[float]) -> float:\n    return sum(l)\n```"))
    b.append(qa("Contar ocorrências", "```python\ndef contar(l: list, e) -> int:\n    return l.count(e)\n```"))
    b.append(qa("Achatamento de listas", "```python\ndef achatar(ll: list[list]) -> list:\n    return [x for sub in ll for x in sub]\n```"))
    b.append(qa("Último elemento", "```python\ndef ultimo(l: list):\n    return l[-1] if l else None\n```"))
    b.append(qa("Primeiros N elementos", "```python\ndef primeiros(l: list, n: int) -> list:\n    return l[:n]\n```"))
    b.append(qa("Chunk de lista", "```python\ndef chunk(l: list, size: int) -> list[list]:\n    return [l[i:i+size] for i in range(0, len(l), size)]\n```"))
    b.append(qa("Zip de duas listas", "```python\ndef zipar(a: list, b: list) -> list[tuple]:\n    return list(zip(a, b))\n```"))
    b.append(qa("Mesclar dicionários", "```python\ndef mesclar(d1: dict, d2: dict) -> dict:\n    return {**d1, **d2}\n```"))
    b.append(qa("Inverter dict", "```python\ndef inverter_dict(d: dict) -> dict:\n    return {v: k for k, v in d.items()}\n```"))
    b.append(qa("Chaves de um dicionário", "```python\ndef chaves(d: dict) -> list:\n    return list(d.keys())\n```"))
    b.append(qa("Valores de um dicionário", "```python\ndef valores(d: dict) -> list:\n    return list(d.values())\n```"))
    b.append(qa("Frequência de palavras", "```python\ndef frequencia(texto: str) -> dict[str, int]:\n    f = {}\n    for p in texto.lower().split():\n        f[p] = f.get(p, 0) + 1\n    return f\n```"))
    b.append(qa("Dict a partir de duas listas", "```python\ndef zipar_dict(chaves: list, valores: list) -> dict:\n    return dict(zip(chaves, valores))\n```"))
    b.append(qa("Filtrar dict por valor", "```python\ndef filtrar_dict(d: dict, fn) -> dict:\n    return {k: v for k, v in d.items() if fn(v)}\n```"))
    return b


# ============================================================================
# Categoria 4 — Python: JSON, regex, erros, classes
# ============================================================================

def _py_advanced() -> list[str]:
    b = []
    b.append(qa("Ler arquivo JSON",
                 "```python\nimport json\ndef ler_json(c: str) -> dict:\n    with open(c, 'r', encoding='utf-8') as f:\n        return json.load(f)\n```"))
    b.append(qa("Salvar JSON",
                 "```python\nimport json\ndef salvar_json(d: dict, c: str) -> None:\n    with open(c, 'w', encoding='utf-8') as f:\n        json.dump(d, f, ensure_ascii=False, indent=2)\n```"))
    b.append(qa("Extrair emails com regex",
                 "```python\nimport re\ndef extrair_emails(t: str) -> list[str]:\n    return re.findall(r'[\\w.+-]+@[\\w-]+\\.[\\w.]+', t)\n```"))
    b.append(qa("Validar data com regex",
                 "```python\nimport re\ndef data_valida(d: str) -> bool:\n    return bool(re.match(r'^\\d{2}/\\d{2}/\\d{4}$', d))\n```"))
    b.append(qa("Validar telefone com regex",
                 "```python\nimport re\ndef tel_valido(t: str) -> bool:\n    return bool(re.match(r'^\\(\\d{2}\\) \\d{4,5}-\\d{4}$', t))\n```"))
    b.append(qa("Substituir padrão com regex",
                 "```python\nimport re\ndef substituir(texto, padrao, novo) -> str:\n    return re.sub(padrao, novo, texto)\n```"))
    b.append(qa("Parse de JSON string",
                 "```python\nimport json\ndef parse_json(s: str) -> dict | None:\n    try:\n        return json.loads(s)\n    except json.JSONDecodeError:\n        return None\n```"))
    b.append(qa("Try/except ao abrir arquivo",
                 "```python\ndef ler(c: str) -> str:\n    try:\n        with open(c, 'r', encoding='utf-8') as f:\n            return f.read()\n    except FileNotFoundError:\n        return ''\n```"))
    b.append(qa("Divisão segura",
                 "```python\ndef div_segura(a, b) -> float | None:\n    try:\n        return a / b\n    except ZeroDivisionError:\n        return None\n```"))
    b.append(qa("Conversão segura para int",
                 "```python\ndef para_int(v: str) -> int | None:\n    try:\n        return int(v)\n    except ValueError:\n        return None\n```"))
    b.append(qa("Classe Retângulo",
                 "```python\nclass Retangulo:\n    def __init__(self, largura, altura):\n        self.largura = largura\n        self.altura = altura\n\n    def area(self):\n        return self.largura * self.altura\n\n    def perimetro(self):\n        return 2 * (self.largura + self.altura)\n```"))
    b.append(qa("Classe Pilha",
                 "```python\nclass Pilha:\n    def __init__(self):\n        self._dados = []\n\n    def push(self, item):\n        self._dados.append(item)\n\n    def pop(self):\n        if not self._dados:\n            raise IndexError('Pilha vazia')\n        return self._dados.pop()\n\n    def vazia(self):\n        return len(self._dados) == 0\n```"))
    b.append(qa("Classe Fila",
                 "```python\nfrom collections import deque\n\nclass Fila:\n    def __init__(self):\n        self._d = deque()\n\n    def enfileirar(self, item):\n        self._d.append(item)\n\n    def desenfileirar(self):\n        return self._d.popleft()\n\n    def vazia(self):\n        return len(self._d) == 0\n```"))
    b.append(qa("Decorator de tempo",
                 "```python\nimport time\n\ndef medir(fn):\n    def wrapper(*a, **kw):\n        i = time.perf_counter()\n        r = fn(*a, **kw)\n        print(f'{fn.__name__}: {time.perf_counter()-i:.4f}s')\n        return r\n    return wrapper\n```"))
    b.append(qa("Context manager com __enter__ e __exit__",
                 "```python\nclass Timer:\n    def __enter__(self):\n        import time\n        self.start = time.perf_counter()\n        return self\n\n    def __exit__(self, *args):\n        import time\n        self.elapsed = time.perf_counter() - self.start\n```"))
    b.append(qa("Gerador de números pares",
                 "```python\ndef pares(limite: int):\n    n = 0\n    while n < limite:\n        yield n\n        n += 2\n```"))
    b.append(qa("Ler arquivo CSV",
                 "```python\nimport csv\ndef ler_csv(c: str) -> list[dict]:\n    with open(c, 'r', encoding='utf-8') as f:\n        return list(csv.DictReader(f))\n```"))
    return b


# ============================================================================
# Categoria 5 — JavaScript e TypeScript
# ============================================================================

def _js_ts() -> list[str]:
    b = []
    # JS básico
    b.append(qa("Função soma em JS", "```javascript\nfunction somar(a, b) {\n  return a + b;\n}\n```"))
    b.append(qa("Arrow function dobro", "```javascript\nconst dobrar = (n) => n * 2;\n```"))
    b.append(qa("Arrow function quadrado", "```javascript\nconst quadrado = (n) => n * n;\n```"))
    b.append(qa("Filter array", "```javascript\nconst pares = (arr) => arr.filter(n => n % 2 === 0);\n```"))
    b.append(qa("Map array", "```javascript\nconst dobrarTodos = (arr) => arr.map(n => n * 2);\n```"))
    b.append(qa("Reduce somar", "```javascript\nconst soma = (arr) => arr.reduce((a, n) => a + n, 0);\n```"))
    b.append(qa("Find em array", "```javascript\nconst encontrar = (arr, id) => arr.find(item => item.id === id);\n```"))
    b.append(qa("Some em array", "```javascript\nconst temPar = (arr) => arr.some(n => n % 2 === 0);\n```"))
    b.append(qa("Every em array", "```javascript\nconst todosPositivos = (arr) => arr.every(n => n > 0);\n```"))
    b.append(qa("Includes em array", "```javascript\nconst contem = (arr, item) => arr.includes(item);\n```"))
    b.append(qa("Flat de array", "```javascript\nconst achatar = (arr) => arr.flat(Infinity);\n```"))
    b.append(qa("Sort numérico", "```javascript\nconst ordenar = (arr) => [...arr].sort((a, b) => a - b);\n```"))
    b.append(qa("Unique values", "```javascript\nconst unicos = (arr) => [...new Set(arr)];\n```"))
    b.append(qa("Object.keys", "```javascript\nconst chaves = (obj) => Object.keys(obj);\n```"))
    b.append(qa("Object.values", "```javascript\nconst valores = (obj) => Object.values(obj);\n```"))
    b.append(qa("Object.entries", "```javascript\nconst entradas = (obj) => Object.entries(obj);\n```"))
    b.append(qa("Destructuring objeto", "```javascript\nconst { nome, idade } = usuario;\n```"))
    b.append(qa("Spread operator", "```javascript\nconst copia = [...original, 4, 5];\n```"))
    b.append(qa("Template literals", "```javascript\nconst msg = `Olá, ${nome}! Você tem ${idade} anos.`;\n```"))
    b.append(qa("Ternary operator", "```javascript\nconst status = idade >= 18 ? 'adulto' : 'menor';\n```"))
    b.append(qa("Optional chaining", "```javascript\nconst cidade = usuario?.endereco?.cidade;\n```"))
    b.append(qa("Nullish coalescing", "```javascript\nconst nome = usuario.nome ?? 'Anônimo';\n```"))

    # Async
    b.append(qa("Fetch GET com async/await",
                 "```javascript\nasync function buscar(url) {\n  const res = await fetch(url);\n  if (!res.ok) throw new Error('Erro');\n  return await res.json();\n}\n```"))
    b.append(qa("Fetch POST",
                 "```javascript\nasync function enviar(url, dados) {\n  const res = await fetch(url, {\n    method: 'POST',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify(dados),\n  });\n  return await res.json();\n}\n```"))
    b.append(qa("Fetch com try/catch",
                 "```javascript\nasync function carregar(url) {\n  try {\n    const res = await fetch(url);\n    return await res.json();\n  } catch (err) {\n    console.error('Falha:', err.message);\n    return null;\n  }\n}\n```"))
    b.append(qa("Fetch PUT",
                 "```javascript\nasync function atualizar(url, dados) {\n  const res = await fetch(url, {\n    method: 'PUT',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify(dados),\n  });\n  return await res.json();\n}\n```"))
    b.append(qa("Fetch DELETE",
                 "```javascript\nasync function deletar(url) {\n  const res = await fetch(url, { method: 'DELETE' });\n  return res.ok;\n}\n```"))

    # localStorage
    b.append(qa("Salvar no localStorage",
                 "```javascript\nfunction salvar(chave, valor) {\n  localStorage.setItem(chave, JSON.stringify(valor));\n}\n```"))
    b.append(qa("Ler do localStorage",
                 "```javascript\nfunction carregar(chave) {\n  const d = localStorage.getItem(chave);\n  return d ? JSON.parse(d) : null;\n}\n```"))
    b.append(qa("Remover do localStorage",
                 "```javascript\nfunction remover(chave) {\n  localStorage.removeItem(chave);\n}\n```"))

    # TypeScript
    b.append(qa("Interface TypeScript",
                 "```typescript\ninterface Usuario {\n  id: number;\n  nome: string;\n  email: string;\n  ativo: boolean;\n}\n```"))
    b.append(qa("Interface genérica",
                 "```typescript\ninterface ApiResponse<T> {\n  data: T;\n  status: number;\n  message: string;\n}\n```"))
    b.append(qa("Type alias",
                 "```typescript\ntype Status = 'ativo' | 'inativo' | 'pendente';\n```"))
    b.append(qa("Enum TypeScript",
                 "```typescript\nenum Cor {\n  Vermelho = 'vermelho',\n  Verde = 'verde',\n  Azul = 'azul',\n}\n```"))
    b.append(qa("Função genérica TS",
                 "```typescript\nfunction primeiro<T>(lista: T[]): T | undefined {\n  return lista[0];\n}\n```"))
    b.append(qa("Função async tipada",
                 "```typescript\nasync function buscarUser(id: number): Promise<Usuario> {\n  const res = await fetch(`/api/users/${id}`);\n  return await res.json();\n}\n```"))
    b.append(qa("Classe TypeScript",
                 "```typescript\nclass Produto {\n  constructor(\n    public nome: string,\n    public preco: number,\n  ) {}\n\n  get precoFormatado(): string {\n    return `R$ ${this.preco.toFixed(2)}`;\n  }\n}\n```"))
    b.append(qa("Type guard",
                 "```typescript\nfunction isString(value: unknown): value is string {\n  return typeof value === 'string';\n}\n```"))
    return b


# ============================================================================
# Categoria 6 — React
# ============================================================================

def _react() -> list[str]:
    b = []
    b.append(qa("Componente simples",
                 "```tsx\nexport default function Ola({ nome }: { nome: string }) {\n  return <p>Olá, {nome}!</p>;\n}\n```"))
    b.append(qa("useState",
                 "```tsx\nimport { useState } from 'react';\n\nexport default function Contador() {\n  const [n, setN] = useState(0);\n  return <button onClick={() => setN(n+1)}>Cliques: {n}</button>;\n}\n```"))
    b.append(qa("useEffect",
                 "```tsx\nimport { useEffect } from 'react';\n\nexport default function Titulo({ texto }: { texto: string }) {\n  useEffect(() => {\n    document.title = texto;\n  }, [texto]);\n  return null;\n}\n```"))
    b.append(qa("Lista com map",
                 "```tsx\nexport default function Lista({ itens }: { itens: string[] }) {\n  return (\n    <ul>\n      {itens.map((item, i) => <li key={i}>{item}</li>)}\n    </ul>\n  );\n}\n```"))
    b.append(qa("Formulário",
                 "```tsx\nimport { useState } from 'react';\n\nexport default function Form() {\n  const [v, setV] = useState('');\n  return (\n    <form onSubmit={e => { e.preventDefault(); alert(v); }}>\n      <input value={v} onChange={e => setV(e.target.value)} />\n      <button type=\"submit\">Enviar</button>\n    </form>\n  );\n}\n```"))
    b.append(qa("useRef",
                 "```tsx\nimport { useRef } from 'react';\n\nexport default function Input() {\n  const ref = useRef<HTMLInputElement>(null);\n  const focar = () => ref.current?.focus();\n  return (\n    <>\n      <input ref={ref} />\n      <button onClick={focar}>Focar</button>\n    </>\n  );\n}\n```"))
    b.append(qa("useMemo",
                 "```tsx\nimport { useMemo } from 'react';\n\nexport default function Caros({ itens }: { itens: number[] }) {\n  const soma = useMemo(() => itens.reduce((a, b) => a + b, 0), [itens]);\n  return <p>Total: {soma}</p>;\n}\n```"))
    b.append(qa("useCallback",
                 "```tsx\nimport { useCallback, useState } from 'react';\n\nexport default function Toggle() {\n  const [on, setOn] = useState(false);\n  const alternar = useCallback(() => setOn(v => !v), []);\n  return <button onClick={alternar}>{on ? 'ON' : 'OFF'}</button>;\n}\n```"))
    b.append(qa("Context API",
                 "```tsx\nimport { createContext, useContext, useState } from 'react';\n\nconst Ctx = createContext('');\n\nexport function Provider({ children }: { children: React.ReactNode }) {\n  const [tema, setTema] = useState('claro');\n  return <Ctx.Provider value={tema}>{children}</Ctx.Provider>;\n}\n\nexport const useTema = () => useContext(Ctx);\n```"))
    b.append(qa("Componente com children",
                 "```tsx\nexport default function Card({ titulo, children }: { titulo: string; children: React.ReactNode }) {\n  return (\n    <div className=\"card\">\n      <h2>{titulo}</h2>\n      {children}\n    </div>\n  );\n}\n```"))
    b.append(qa("Conditional rendering",
                 "```tsx\nexport default function Status({ online }: { online: boolean }) {\n  return online ? <span>🟢 Online</span> : <span>🔴 Offline</span>;\n}\n```"))
    b.append(qa("Loading state",
                 "```tsx\nimport { useState, useEffect } from 'react';\n\nexport default function Dados() {\n  const [data, setData] = useState(null);\n  const [loading, setLoading] = useState(true);\n  useEffect(() => {\n    fetch('/api/data').then(r => r.json()).then(d => { setData(d); setLoading(false); });\n  }, []);\n  if (loading) return <p>Carregando...</p>;\n  return <pre>{JSON.stringify(data, null, 2)}</pre>;\n}\n```"))
    return b


# ============================================================================
# Categoria 7 — Protocolo Agent: criação de arquivos
# ============================================================================

def _agent_create() -> list[str]:
    b = []
    b.append(edit("Crie um main.py", "Aqui está o ponto de entrada.",
                   "main.py", 'def main():\n    print("Olá, mundo!")\n\n\nif __name__ == "__main__":\n    main()\n'))
    b.append(edit("Crie uma calculadora em Python", "Calculadora com 4 operações.",
                   "calculadora.py",
                   "def somar(a, b):\n    return a + b\n\ndef subtrair(a, b):\n    return a - b\n\ndef multiplicar(a, b):\n    return a * b\n\ndef dividir(a, b):\n    if b == 0:\n        raise ValueError('Divisão por zero')\n    return a / b\n"))
    b.append(edit("Crie um utils.js", "Funções utilitárias comuns.",
                   "utils.js",
                   "export function capitalize(s) {\n  return s.charAt(0).toUpperCase() + s.slice(1);\n}\n\nexport function debounce(fn, ms) {\n  let t;\n  return (...a) => {\n    clearTimeout(t);\n    t = setTimeout(() => fn(...a), ms);\n  };\n}\n"))
    b.append(edit("Crie um config.json", "Configuração inicial.",
                   "config.json",
                   '{\n  "nome": "projeto",\n  "versao": "1.0.0",\n  "debug": false,\n  "porta": 8080\n}\n'))
    b.append(edit("Crie um README.md", "README básico.",
                   "README.md",
                   "# Projeto\n\n## Instalação\n\n```bash\npip install -r requirements.txt\n```\n\n## Uso\n\n```bash\npython main.py\n```\n"))
    b.append(edit("Crie um app.ts com Express", "Servidor Express básico.",
                   "app.ts",
                   "import express from 'express';\nconst app = express();\napp.use(express.json());\n\napp.get('/api/ola', (req, res) => {\n  res.json({ mensagem: 'Olá!' });\n});\n\napp.listen(3000);\n"))
    b.append(edit("Crie um componente Button", "Componente Button.",
                   "src/Button.tsx",
                   "interface Props {\n  texto: string;\n  onClick: () => void;\n}\n\nexport default function Button({ texto, onClick }: Props) {\n  return <button onClick={onClick}>{texto}</button>;\n}\n"))
    b.append(edit("Crie um leitor de CSV", "Leitor CSV.",
                   "ler_csv.py",
                   "import csv\ndef ler_csv(c: str) -> list[dict]:\n    with open(c, 'r', encoding='utf-8') as f:\n        return list(csv.DictReader(f))\n"))
    b.append(edit("Crie um arquivo .env", "Variáveis de ambiente.",
                   ".env", "DB_URL=postgresql://localhost/db\nSECRET=changeme\nDEBUG=true\nPORT=8080\n"))
    b.append(edit("Crie uma validação de CPF", "Validador CPF.",
                   "cpf.py",
                   "def validar_cpf(cpf: str) -> bool:\n    cpf = ''.join(filter(str.isdigit, cpf))\n    if len(cpf) != 11:\n        return False\n    return True\n"))
    b.append(edit("Crie um teste unitário", "Teste com unittest.",
                   "tests/test_soma.py",
                   "import unittest\n\ndef somar(a, b):\n    return a + b\n\nclass TestSoma(unittest.TestCase):\n    def test_basic(self):\n        self.assertEqual(somar(2, 3), 5)\n\nif __name__ == '__main__':\n    unittest.main()\n"))
    b.append(edit("Crie um hook useDebounce", "Hook de debounce.",
                   "src/hooks/useDebounce.ts",
                   "import { useState, useEffect } from 'react';\n\nexport function useDebounce<T>(valor: T, delay: number): T {\n  const [d, setD] = useState(valor);\n  useEffect(() => {\n    const t = setTimeout(() => setD(valor), delay);\n    return () => clearTimeout(t);\n  }, [valor, delay]);\n  return d;\n}\n"))
    b.append(edit("Crie uma função de download", "Download de arquivo.",
                   "download.py",
                   "import urllib.request\nfrom pathlib import Path\n\ndef baixar(url: str, destino: str) -> Path:\n    p = Path(destino)\n    p.parent.mkdir(parents=True, exist_ok=True)\n    urllib.request.urlretrieve(url, p)\n    return p\n"))
    b.append(edit("Crie um decorator de cache", "Cache simples de resultados.",
                   "cache.py",
                   "def cache(fn):\n    memo = {}\n    def wrapper(*args):\n        if args not in memo:\n            memo[args] = fn(*args)\n        return memo[args]\n    return wrapper\n"))
    b.append(edit("Crie uma classe Conta", "Classe conta bancária.",
                   "conta.py",
                   "class Conta:\n    def __init__(self, titular, saldo=0):\n        self.titular = titular\n        self.saldo = saldo\n\n    def depositar(self, valor):\n        self.saldo += valor\n\n    def sacar(self, valor):\n        if valor > self.saldo:\n            raise ValueError('Saldo insuficiente')\n        self.saldo -= valor\n"))
    b.append(edit("Crie um servidor HTTP simples", "Servidor com http.server.",
                   "servidor.py",
                   "from http.server import HTTPServer, SimpleHTTPRequestHandler\n\ndef iniciar(porta=8000):\n    servidor = HTTPServer(('0.0.0.0', porta), SimpleHTTPRequestHandler)\n    print(f'Servidor na porta {porta}')\n    servidor.serve_forever()\n"))
    b.append(edit("Crie um middleware Express", "Middleware de log.",
                   "middleware/log.js",
                   "function log(req, res, next) {\n  console.log(`${req.method} ${req.url}`);\n  next();\n}\n\nmodule.exports = log;\n"))
    b.append(edit("Crie um script de backup", "Backup de diretório.",
                   "backup.py",
                   "import shutil\nfrom datetime import datetime\nfrom pathlib import Path\n\ndef backup(origem: str, destino: str) -> Path:\n    ts = datetime.now().strftime('%Y%m%d_%H%M%S')\n    alvo = Path(destino) / f'backup_{ts}'\n    shutil.copytree(origem, alvo)\n    return alvo\n"))
    b.append(edit("Crie um tsconfig.json", "Configuração TypeScript.",
                   "tsconfig.json",
                   '{\n  "compilerOptions": {\n    "target": "ES2022",\n    "module": "NodeNext",\n    "strict": true,\n    "outDir": "dist"\n  },\n  "include": ["src"]\n}\n'))
    b.append(edit("Crie um package.json", "Package.json básico.",
                   "package.json",
                   '{\n  "name": "meu-projeto",\n  "version": "1.0.0",\n  "scripts": {\n    "dev": "node index.js",\n    "test": "jest"\n  }\n}\n'))
    return b


# ============================================================================
# Categoria 8 — Protocolo Agent: edição com contexto
# ============================================================================

def _agent_edit() -> list[str]:
    b = []
    b.append(edit("Corrija a soma em @math.py", "Estava subtraindo, corrigi.",
                   "math.py", "def somar(a, b):\n    return a + b\n",
                   "def somar(a, b):\n    return a - b\n"))
    b.append(edit("Adicione tipos em @api.ts", "Adicionei tipos.",
                   "api.ts", "export async function buscar(url: string): Promise<any> {\n  const res = await fetch(url);\n  return res.json();\n}\n",
                   "export async function buscar(url) {\n  const res = await fetch(url);\n  return res.json();\n}\n"))
    b.append(edit("Mude a saudação em @app.py", "Troquei Oi por Olá.",
                   "app.py", 'print("Olá")\n', 'print("Oi")\n'))
    b.append(edit("Adicione timeout em @fetch.js", "Adicionei AbortController.",
                   "fetch.js",
                   "async function buscar(url, timeout = 5000) {\n  const c = new AbortController();\n  const id = setTimeout(() => c.abort(), timeout);\n  try {\n    const res = await fetch(url, { signal: c.signal });\n    return await res.json();\n  } finally {\n    clearTimeout(id);\n  }\n}\n",
                   "async function buscar(url) {\n  const res = await fetch(url);\n  return await res.json();\n}\n"))
    b.append(edit("Renomeie x para resultado em @calc.py", "Variável mais descritiva.",
                   "calc.py", "def calcular(a, b):\n    resultado = a * b + a\n    return resultado\n",
                   "def calcular(a, b):\n    x = a * b + a\n    return x\n"))
    b.append(edit("Adicione docstring em @utils.py", "Documentação adicionada.",
                   "utils.py",
                   "def validar(e: str) -> bool:\n    \"\"\"Verifica se o e-mail é válido.\"\"\"\n    return '@' in e and '.' in e.split('@')[-1]\n",
                   "def validar(e):\n    return '@' in e and '.' in e.split('@')[-1]\n"))
    b.append(edit("Converta Card para TypeScript", "Adicionei interface.",
                   "src/Card.tsx",
                   "interface Props {\n  titulo: string;\n  children: React.ReactNode;\n}\n\nexport default function Card({ titulo, children }: Props) {\n  return <div><h2>{titulo}</h2>{children}</div>;\n}\n",
                   "export default function Card({ titulo, children }) {\n  return <div><h2>{titulo}</h2>{children}</div>;\n}\n"))
    b.append(edit("Adicione validação de senha em @auth.py", "Mínimo 8 caracteres, maiúscula e dígito.",
                   "auth.py",
                   "def validar_senha(s: str) -> bool:\n    if len(s) < 8:\n        return False\n    if not any(c.isupper() for c in s):\n        return False\n    if not any(c.isdigit() for c in s):\n        return False\n    return True\n",
                   "def validar_senha(s):\n    return len(s) >= 8\n"))
    b.append(edit("Remova o console.log em @debug.js", "Removido.",
                   "debug.js",
                   "function processar(dados) {\n  return dados.map(d => d.valor * 2);\n}\n",
                   "function processar(dados) {\n  console.log('debug:', dados);\n  return dados.map(d => d.valor * 2);\n}\n"))
    b.append(edit("Otimize a busca em @buscar.py", "Set é O(1).",
                   "buscar.py",
                   "def contem(lista, alvo):\n    return alvo in set(lista)\n",
                   "def contem(lista, alvo):\n    for item in lista:\n        if item == alvo:\n            return True\n    return False\n"))
    b.append(edit("Troque let por const em @config.js", "Const para imutáveis.",
                   "config.js",
                   "const PI = 3.14;\nconst NOME = 'App';\n\nfunction area(r) {\n  return PI * r ** 2;\n}\n",
                   "let PI = 3.14;\nlet NOME = 'App';\n\nfunction area(r) {\n  return PI * r ** 2;\n}\n"))
    b.append(edit("Adicione try/except em @ler.py", "Tratamento de erros.",
                   "ler.py",
                   "def ler_arquivo(caminho: str) -> str:\n    try:\n        with open(caminho, 'r') as f:\n            return f.read()\n    except FileNotFoundError:\n        return ''\n",
                   "def ler_arquivo(caminho):\n    with open(caminho, 'r') as f:\n        return f.read()\n"))
    b.append(edit("Adicione return type em @soma.ts", "Tipo de retorno explícito.",
                   "soma.ts",
                   "export function soma(a: number, b: number): number {\n  return a + b;\n}\n",
                   "export function soma(a: number, b: number) {\n  return a + b;\n}\n"))
    b.append(edit("Adicione default value em @config.py", "Valores padrão.",
                   "config.py",
                   "def conectar(host: str = 'localhost', porta: int = 5432) -> None:\n    print(f'Conectando a {host}:{porta}')\n",
                   "def conectar(host, porta):\n    print(f'Conectando a {host}:{porta}')\n"))
    b.append(edit("Simplifique o if em @status.py", "Operador ternário.",
                   "status.py",
                   "def status(ativo: bool) -> str:\n    return 'ativo' if ativo else 'inativo'\n",
                   "def status(ativo):\n    if ativo:\n        return 'ativo'\n    else:\n        return 'inativo'\n"))
    return b


# ============================================================================
# Categoria 9 — Q&A textuais e variações
# ============================================================================

def _qa_texto() -> list[str]:
    b = []
    perguntas = [
        ("O que é uma lista?", "Uma lista é uma coleção ordenada e mutável. Use `[1, 2, 3]` para criar."),
        ("Diferença entre let e const", "`let` permite reatribuição, `const` não. Ambos têm escopo de bloco."),
        ("O que é async/await?", "`async` torna a função assíncrona, `await` espera uma Promise resolver."),
        ("O que é um dicionário?", "Dicionário armazena pares chave-valor: `{'nome': 'Ana', 'idade': 30}`."),
        ("Como inverter uma lista?", "Use `lista[::-1]` para cópia invertida ou `lista.reverse()` no lugar."),
        ("O que é TypeScript?", "Superset do JavaScript com tipagem estática opcional."),
        ("O que são hooks?", "Funções que permitem usar estado e efeitos em componentes funcionais do React."),
        ("O que é useEffect?", "Hook para efeitos colaterais. Executa após renderização."),
        ("O que é spread operator?", "O `...` expande iteráveis. `[...a, ...b]` mescla arrays."),
        ("O que é destructuring?", "Extrai valores de objetos ou arrays: `const { nome } = obj;`"),
        ("O que é git?", "Sistema de controle de versão distribuído para rastrear mudanças no código."),
        ("O que é FastAPI?", "Framework Python para APIs REST com validação automática e documentação."),
        ("O que é PyTorch?", "Biblioteca de machine learning com tensores e diferenciação automática."),
        ("O que é CORS?", "Cross-Origin Resource Sharing. Controla quais origens podem acessar a API."),
        ("O que é REST?", "Estilo de arquitetura para APIs usando HTTP: GET, POST, PUT, DELETE."),
        ("O que é JSON?", "JavaScript Object Notation. Formato leve para troca de dados: `{\"chave\": \"valor\"}`."),
        ("O que é regex?", "Expressão regular para buscar padrões em texto: `re.findall(r'\\d+', texto)`."),
        ("O que é pip?", "Gerenciador de pacotes do Python: `pip install pacote`."),
        ("O que é npm?", "Node Package Manager para JavaScript: `npm install pacote`."),
        ("O que é um virtual env?", "Ambiente Python isolado: `python -m venv .venv`."),
        ("O que é um decorator?", "Função que modifica outra função: `@decorator` antes da definição."),
        ("O que é uma Promise?", "Objeto que representa um valor futuro em JavaScript assíncrono."),
        ("O que é JSX?", "Sintaxe que mistura HTML com JavaScript em componentes React."),
        ("O que é prop drilling?", "Passar props por muitos níveis de componentes. Context API resolve isso."),
        ("Como criar uma virtual env?", "`python -m venv .venv` e ative com `source .venv/bin/activate`."),
        ("Como instalar pacotes?", "`pip install nome_do_pacote` ou `npm install nome_do_pacote`."),
        ("Como rodar testes em Python?", "`python -m pytest` ou `python -m unittest discover`."),
        ("Como rodar testes em JS?", "`npm test` geralmente executa Jest ou outro test runner configurado."),
    ]
    for pergunta, resposta in perguntas:
        b.append(qa(pergunta, resposta))
    return b


# ============================================================================
# Categoria 10 — Exemplos paramétricos: muitas variações automáticas
# ============================================================================

def _parametricos() -> list[str]:
    """Gera centenas de variações únicas usando templates com parâmetros."""
    b = []

    # Funções Python com nomes e operações variadas
    nomes_func = ["calcular", "processar", "transformar", "converter", "formatar",
                   "validar", "verificar", "filtrar", "ordenar", "agrupar",
                   "mapear", "reduzir", "combinar", "separar", "extrair"]
    tipos = ["int", "float", "str", "bool", "list", "dict"]
    for nome in nomes_func:
        for tipo in tipos[:3]:
            b.append(qa(f"Função {nome} que recebe {tipo}",
                         f"```python\ndef {nome}(valor: {tipo}):\n    return valor\n```"))

    # Funções JS com nomes variados
    verbs_js = ["get", "set", "fetch", "load", "save", "delete", "update", "create",
                 "find", "filter", "map", "sort", "count", "check", "parse"]
    nouns = ["User", "Product", "Order", "Item", "Config", "Token", "Session"]
    for verb in verbs_js:
        for noun in nouns[:4]:
            fn_name = f"{verb}{noun}"
            b.append(qa(f"Função {fn_name} em JavaScript",
                         f"```javascript\nasync function {fn_name}(id) {{\n  const res = await fetch(`/api/{noun.lower()}s/${{id}}`);\n  return await res.json();\n}}\n```"))

    # Interfaces TypeScript variadas
    interfaces = [
        ("Config", [("host", "string"), ("port", "number"), ("debug", "boolean")]),
        ("Database", [("url", "string"), ("name", "string"), ("pool", "number")]),
        ("Email", [("from", "string"), ("to", "string"), ("subject", "string"), ("body", "string")]),
        ("Task", [("id", "number"), ("title", "string"), ("done", "boolean"), ("priority", "number")]),
        ("LogEntry", [("timestamp", "string"), ("level", "string"), ("message", "string")]),
    ]
    for nome, campos in interfaces:
        campos_str = "\n".join(f"  {c}: {t};" for c, t in campos)
        b.append(qa(f"Interface {nome} em TypeScript",
                     f"```typescript\ninterface {nome} {{\n{campos_str}\n}}\n```"))

    # Componentes React variados
    componentes = [
        ("Alerta", "mensagem: string", "<div className=\"alert\">{mensagem}</div>"),
        ("Badge", "texto: string", "<span className=\"badge\">{texto}</span>"),
        ("Avatar", "src: string", "<img src={src} alt=\"avatar\" className=\"avatar\" />"),
        ("Divider", "texto?: string", "texto ? <hr /><p>{texto}</p><hr /> : <hr />"),
        ("Spinner", "tamanho?: number", "<div className=\"spinner\" style={{ width: tamanho ?? 24 }} />"),
        ("Tag", "cor: string", "<span style={{ background: cor }} className=\"tag\">{children}</span>"),
        ("Tooltip", "texto: string", "<div title={texto}>{children}</div>"),
        ("Link", "href: string", "<a href={href}>{children}</a>"),
        ("Icon", "nome: string", "<i className={`icon-${nome}`} />"),
        ("Empty", "mensagem: string", "<div className=\"empty\"><p>{mensagem}</p></div>"),
    ]
    for nome, props, jsx in componentes:
        b.append(qa(f"Componente React {nome}",
                     f"```tsx\nexport default function {nome}({{ {props} }}: {{ {props} }}) {{\n  return {jsx};\n}}\n```"))

    # Edições com contextos variados (correções simples)
    vars_py = [
        ("a", "b", "+"),  ("x", "y", "*"),  ("n", "m", "-"),
        ("p", "q", "/"),  ("i", "j", "%"),  ("u", "v", "**"),
    ]
    for v1, v2, op in vars_py:
        b.append(edit(
            f"Corrija a operação em @{v1}{v2}.py",
            f"Troquei a operação para {op}.",
            f"{v1}{v2}.py",
            f"def operar({v1}, {v2}):\n    return {v1} {op} {v2}\n",
            f"def operar({v1}, {v2}):\n    return {v1} + {v2}\n",
        ))

    # Criação de arquivos com nomes variados
    modulos = ["autenticacao", "autorizacao", "validacao", "serializacao",
                "conexao", "notificacao", "cache", "log", "config", "migracao"]
    for mod in modulos:
        b.append(edit(
            f"Crie um módulo de {mod}",
            f"Aqui está o módulo de {mod}.",
            f"{mod}.py",
            f"class {mod.capitalize()}:\n    def __init__(self):\n        self.ativo = True\n\n    def executar(self):\n        pass\n",
        ))

    # Hooks React variados
    hooks = [
        ("useOnline", "boolean", "navigator.onLine"),
        ("useWindowSize", "{ w: number; h: number }", "{ w: window.innerWidth, h: window.innerHeight }"),
        ("useTitle", "void", "document.title = titulo"),
        ("useClipboard", "void", "navigator.clipboard.writeText(texto)"),
        ("useMediaQuery", "boolean", "window.matchMedia(query).matches"),
    ]
    for nome, tipo, impl in hooks:
        b.append(qa(f"Hook {nome} em React",
                     f"```tsx\nimport {{ useState }} from 'react';\n\nexport function {nome}(): {tipo} {{\n  return {impl};\n}}\n```"))

    # Funções de array com variações
    arr_ops = [
        ("primeiro", "arr[0]"),
        ("ultimo", "arr[arr.length - 1]"),
        ("tamanho", "arr.length"),
        ("vazio", "arr.length === 0"),
        ("soma", "arr.reduce((a, b) => a + b, 0)"),
        ("media", "arr.reduce((a, b) => a + b, 0) / arr.length"),
        ("maximo", "Math.max(...arr)"),
        ("minimo", "Math.min(...arr)"),
        ("aleatorio", "arr[Math.floor(Math.random() * arr.length)]"),
        ("invertido", "[...arr].reverse()"),
    ]
    for nome, expr in arr_ops:
        b.append(qa(f"Função {nome} de array em JS",
                     f"```javascript\nconst {nome} = (arr) => {expr};\n```"))

    # Classes Python variadas
    classes = [
        ("Pessoa", "nome, idade", "self.nome = nome\n        self.idade = idade"),
        ("Animal", "nome, especie", "self.nome = nome\n        self.especie = especie"),
        ("Veiculo", "marca, ano", "self.marca = marca\n        self.ano = ano"),
        ("Livro", "titulo, autor", "self.titulo = titulo\n        self.autor = autor"),
        ("Produto", "nome, preco", "self.nome = nome\n        self.preco = preco"),
    ]
    for nome, params, init in classes:
        b.append(qa(f"Classe {nome} em Python",
                     f"```python\nclass {nome}:\n    def __init__(self, {params}):\n        {init}\n\n    def __repr__(self):\n        return f'{nome}({params})'\n```"))

    # Comandos e respostas textuais variados
    comandos = [
        ("Instalar Python", "Baixe em python.org ou use `apt install python3` no Linux."),
        ("Instalar Node.js", "Baixe em nodejs.org ou use `nvm install --lts`."),
        ("Criar projeto React", "Use `npx create-react-app meu-app` ou `npx vite@latest meu-app --template react-ts`."),
        ("Rodar servidor Python", "Use `python -m http.server 8000` ou uvicorn com FastAPI."),
        ("Inicializar git", "Use `git init` no diretório do projeto."),
        ("Criar branch git", "Use `git checkout -b nome-da-branch`."),
        ("Fazer commit", "Use `git add .` e `git commit -m 'mensagem'`."),
        ("Publicar pacote npm", "Use `npm login` e `npm publish`."),
        ("Rodar Docker", "Use `docker build -t app .` e `docker run -p 8000:8000 app`."),
        ("Configurar CORS", "No FastAPI: `app.add_middleware(CORSMiddleware, allow_origins=['*'])`."),
        ("Criar virtual env", "Use `python -m venv .venv` e `source .venv/bin/activate`."),
        ("Instalar dependências pip", "Use `pip install -r requirements.txt`."),
        ("Rodar testes pytest", "Use `python -m pytest -v` no diretório do projeto."),
        ("Build de projeto Vite", "Use `npm run build` para gerar a pasta dist."),
        ("Deploy com GitHub Pages", "Configure Settings > Pages > Source: GitHub Actions."),
    ]
    for cmd, resp in comandos:
        b.append(qa(cmd, resp))

    # Rotas Express variadas
    rotas = [
        ("GET", "/api/users", "res.json([{ id: 1, nome: 'Ana' }])"),
        ("POST", "/api/users", "res.status(201).json(req.body)"),
        ("PUT", "/api/users/:id", "res.json({ ...req.body, id: req.params.id })"),
        ("DELETE", "/api/users/:id", "res.status(204).send()"),
        ("GET", "/api/products", "res.json([{ id: 1, nome: 'Produto' }])"),
        ("POST", "/api/products", "res.status(201).json(req.body)"),
        ("GET", "/api/orders", "res.json([{ id: 1, total: 99.9 }])"),
        ("PATCH", "/api/orders/:id", "res.json({ id: req.params.id, ...req.body })"),
        ("GET", "/api/health", "res.json({ status: 'ok' })"),
        ("POST", "/api/auth/login", "res.json({ token: 'jwt-token' })"),
    ]
    for method, path, handler in rotas:
        fn_name = method.lower() + path.replace("/", "_").replace(":", "").replace("-", "")
        b.append(qa(f"Rota {method} {path} em Express",
                     f"```javascript\napp.{method.lower()}('{path}', (req, res) => {{\n  {handler};\n}});\n```"))

    # Criação de arquivos CSS variados
    classes_css = [
        (".btn", "padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer;"),
        (".card", "border: 1px solid #ddd; border-radius: 8px; padding: 16px;"),
        (".modal", "position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5);"),
        (".input", "width: 100%; padding: 8px; border: 1px solid #ccc; border-radius: 4px;"),
        (".badge", "display: inline-block; padding: 2px 8px; border-radius: 12px; font-size: 12px;"),
        (".avatar", "width: 40px; height: 40px; border-radius: 50%; object-fit: cover;"),
        (".tooltip", "position: relative; display: inline-block;"),
        (".table", "width: 100%; border-collapse: collapse;"),
        (".grid", "display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px;"),
        (".flex", "display: flex; align-items: center; gap: 8px;"),
    ]
    for cls, styles in classes_css:
        b.append(edit(f"Crie a classe CSS {cls}",
                       f"Aqui está o estilo de {cls}.",
                       "styles.css",
                       f"{cls} {{\n  {styles}\n}}\n"))

    # Funções Python com diferentes aridades
    for n in range(1, 6):
        params = ", ".join(f"v{i}" for i in range(n))
        args = " + ".join(f"v{i}" for i in range(n))
        b.append(qa(f"Função que soma {n} valores",
                     f"```python\ndef soma{n}({params}):\n    return {args}\n```"))

    # Mapeamentos de dados variados
    maps = [
        ("nome_completo", "f'{primeiro} {ultimo}'", "primeiro: str, ultimo: str", "str"),
        ("idade_em_dias", "idade * 365", "idade: int", "int"),
        ("desconto", "preco * (1 - taxa)", "preco: float, taxa: float", "float"),
        ("imposto", "valor * 0.15", "valor: float", "float"),
        ("gorjeta", "total * 0.10", "total: float", "float"),
        ("media_ponderada", "(a * p1 + b * p2) / (p1 + p2)", "a, b, p1, p2", "float"),
        ("velocidade", "distancia / tempo", "distancia: float, tempo: float", "float"),
        ("densidade", "massa / volume", "massa: float, volume: float", "float"),
        ("juros_simples", "capital * taxa * tempo", "capital, taxa, tempo", "float"),
        ("area_triangulo", "base * altura / 2", "base: float, altura: float", "float"),
    ]
    for nome, expr, params, ret in maps:
        b.append(qa(f"Calcular {nome.replace('_', ' ')}",
                     f"```python\ndef {nome}({params}) -> {ret}:\n    return {expr}\n```"))

    # Agent EDIT: criar arquivos de teste variados
    for nome in ["usuarios", "produtos", "pedidos", "categorias", "comentarios"]:
        b.append(edit(
            f"Crie testes para {nome}",
            f"Testes com pytest para o módulo de {nome}.",
            f"tests/test_{nome}.py",
            f"import pytest\n\ndef test_criar_{nome}():\n    assert True\n\ndef test_listar_{nome}():\n    assert isinstance([], list)\n\ndef test_atualizar_{nome}():\n    assert True\n",
        ))

    # Agent EDIT: criação de módulos de utilidade
    utils_modules = [
        ("formatar", "def formatar_moeda(valor: float) -> str:\n    return f'R$ {valor:.2f}'\n"),
        ("datas", "from datetime import datetime\n\ndef hoje() -> str:\n    return datetime.now().strftime('%Y-%m-%d')\n"),
        ("texto", "def slug(texto: str) -> str:\n    return texto.lower().strip().replace(' ', '-')\n"),
        ("numeros", "def clamp(valor: float, minimo: float, maximo: float) -> float:\n    return max(minimo, min(maximo, valor))\n"),
        ("arquivos", "from pathlib import Path\n\ndef existe(caminho: str) -> bool:\n    return Path(caminho).exists()\n"),
        ("redes", "import socket\n\ndef porta_aberta(host: str, porta: int) -> bool:\n    s = socket.socket()\n    try:\n        s.connect((host, porta))\n        return True\n    except OSError:\n        return False\n    finally:\n        s.close()\n"),
    ]
    for nome, codigo in utils_modules:
        b.append(edit(f"Crie um módulo de utilidades {nome}",
                       f"Módulo de {nome} criado.",
                       f"src/utils/{nome}.py", codigo))

    # Criação de endpoints FastAPI variados
    for recurso in ["tarefa", "nota", "evento", "contato", "lembrete"]:
        b.append(edit(
            f"Crie a API de {recurso}s",
            f"Endpoints CRUD para {recurso}s.",
            f"api/{recurso}s.py",
            f"from fastapi import APIRouter\n\nrouter = APIRouter(prefix='/{recurso}s', tags=['{recurso}s'])\n\n"
            f"@router.get('/')\ndef listar():\n    return []\n\n"
            f"@router.post('/')\ndef criar(dados: dict):\n    return dados\n\n"
            f"@router.get('/{{id}}')\ndef obter(id: int):\n    return {{'id': id}}\n",
        ))

    # Funções JS de string variadas
    str_fns = [
        ("primeiraLetra", "s.charAt(0)"),
        ("ultimaLetra", "s.charAt(s.length - 1)"),
        ("tamanho", "s.length"),
        ("maiusculas", "s.toUpperCase()"),
        ("minusculas", "s.toLowerCase()"),
        ("semEspacos", "s.trim()"),
        ("semEspacosInternos", "s.replace(/\\s+/g, ' ').trim()"),
        ("repetir", "s.repeat(n)"),
        ("preencher", "s.padStart(n, '0')"),
        ("separar", "s.split(separador)"),
    ]
    for nome, expr in str_fns:
        b.append(qa(f"Função {nome} de string em JS",
                     f"```javascript\nconst {nome} = (s) => {expr};\n```"))

    # Comparações e dicas
    dicas = [
        ("Python vs JavaScript", "Python usa indentação, JavaScript usa chaves. Python tem tipagem dinâmica forte, JS tem tipagem fraca."),
        ("list vs tuple", "List é mutável: `lista[0] = 1`. Tuple é imutável: não pode alterar após criação."),
        ("== vs ===", "Em JS, `==` faz conversão de tipo. `===` compara tipo e valor. Use sempre `===`."),
        ("var vs let", "`var` tem escopo de função, `let` tem escopo de bloco. Prefira `let` e `const`."),
        ("print vs return", "`print` mostra na tela, `return` devolve o valor para quem chamou a função."),
        ("for vs while", "`for` itera sobre sequências, `while` repete enquanto a condição for verdadeira."),
        ("try vs if", "`try/except` trata erros inesperados, `if` verifica condições esperadas."),
        ("append vs extend", "`append` adiciona um elemento, `extend` adiciona todos os elementos de uma lista."),
    ]
    for titulo, texto in dicas:
        b.append(qa(f"Qual a diferença: {titulo}?", texto))

    return b


# ============================================================================
# Função principal
# ============================================================================

def gerar_dataset_v2(repeticoes: int = 4, arquivo_saida: str = "dataset_v2_sintetico.txt") -> Path:
    """Gera o dataset sintético e salva em pcode-backend/dataset/."""
    rng = random.Random(42)
    geradores = [
        _py_math, _py_strings, _py_listas, _py_advanced,
        _js_ts, _react, _agent_create, _agent_edit, _qa_texto, _parametricos,
    ]
    base: list[str] = []
    for fn in geradores:
        base.extend(fn())

    vistos: set[str] = set()
    todos: list[str] = []
    for _ in range(repeticoes):
        rng.shuffle(base)
        for blk in base:
            if blk not in vistos:
                vistos.add(blk)
                todos.append(blk)

    rng.shuffle(todos)
    destino = DATASET_DIR / arquivo_saida
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text("\n\n".join(todos) + "\n", encoding="utf-8")
    print(f"Dataset gerado: {len(todos)} blocos únicos em {destino}")
    return destino


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeticoes", type=int, default=4)
    parser.add_argument("--saida", default="dataset_v2_sintetico.txt")
    args = parser.parse_args()
    gerar_dataset_v2(repeticoes=args.repeticoes, arquivo_saida=args.saida)


if __name__ == "__main__":
    main()
