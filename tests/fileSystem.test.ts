import assert from 'node:assert/strict'
import test from 'node:test'
import {
  filePaths, formatTree, listFiles, openProjectDirectory, readFile, readOriginal,
  searchInFiles, validateEdit, writeFile,
} from '../src/services/fileSystem'

function testDirectory() {
  const disk = new Map([['main.py', 'print("Olá")\n'], ['.env', 'ignore'], ['test.png', 'img'], ['binary', '\0']])
  const changes: string[] = []
  function file(name: string) {
    return {
      kind: 'file',
      getFile: async () => new File([disk.get(name)!], name),
      createWritable: async () => {
        let content = ''
        return {
          write: async (value: string) => { content = value },
          close: async () => { disk.set(name, content); changes.push(name) },
        }
      },
    }
  }
  const handle = {
    name: 'Projeto',
    requestPermission: async () => 'granted',
    async *entries() {
      for (const name of disk.keys()) yield [name, file(name)]
      for (const name of ['node_modules', '.git', 'dist', 'build', '__pycache__', '.venv']) {
        yield [name, { kind: 'directory' }]
      }
    },
    async getFileHandle(name: string, options: { create: boolean }) {
      if (!disk.has(name)) {
        if (!options.create) throw new DOMException('Ausente', 'NotFoundError')
        disk.set(name, '')
      }
      return file(name)
    },
  }
  return { handle, disk, changes }
}

test('nega travessia, caminhos protegidos, binários e arquivos grandes', () => {
  for (const path of ['../a.ts', '/tmp/a', 'src/../main.py', 'src\\a.py', '.git/config', '.env', 'build/a.js', 'x.png']) {
    assert.throws(() => validateEdit(path, 'abc'))
  }
  assert.throws(() => validateEdit('a.py', '\0'))
  assert.throws(() => validateEdit('a.py', 'x'.repeat(1024 * 1024 + 1)))
  assert.doesNotThrow(() => validateEdit('lib/cálculo.py', 'x = 10'))
})

test('indexa e pesquisa sem escrever; rejeita versões obsoletas e grava só o conteúdo revisado', async context => {
  const { handle, disk, changes } = testDirectory()
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { showDirectoryPicker: async () => handle } })
  context.after(() => { Reflect.deleteProperty(globalThis, 'window') })
  const folder = await openProjectDirectory()
  assert.deepEqual(filePaths(await listFiles()), ['main.py'])
  assert.equal(formatTree(folder.tree), '└── main.py')
  assert.deepEqual(await searchInFiles('olá'), [{ path: 'main.py', text: 'print("Olá")', line: 1 }])
  await assert.rejects(readFile('.env'))
  const original = await readFile('main.py')
  const review = { original, projectId: folder.id }
  await assert.rejects(writeFile('novo.md', 'sem revisão'), /aprovar/)
  assert.equal(await readOriginal('novo.md'), null)
  assert.equal(disk.has('novo.md'), false)
  disk.set('main.py', 'entrada externa')
  await assert.rejects(writeFile('main.py', 'saída', review), /mudou/)
  assert.equal(disk.get('main.py'), 'entrada externa')
  await assert.rejects(writeFile('main.py', 'saída', { ...review, original: null }), /mudou/)
  assert.deepEqual(changes, [])
  disk.set('main.py', original)
  await writeFile('main.py', 'novo conteúdo', review)
  const updated = await writeFile('novo.md', '# Novo', { ...review, original: null })
  assert.deepEqual(changes, ['main.py', 'novo.md'])
  assert.equal(await readFile('main.py'), 'novo conteúdo')
  assert.equal(await readFile('novo.md'), '# Novo')
  assert.deepEqual(updated.paths, ['main.py', 'novo.md'])
  await openProjectDirectory()
  await assert.rejects(writeFile('novo.md', 'modificação', { ...review, original: '# Novo' }), /pasta mudou/)
  assert.equal(disk.get('novo.md'), '# Novo')
})
