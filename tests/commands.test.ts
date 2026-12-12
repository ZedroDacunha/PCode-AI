import assert from 'node:assert/strict'
import test from 'node:test'
import { commands, completionAt, fileReference, parseCommand, referencedPaths } from '../src/utils/commandParser'
import { normalizeApiUrl, validateModel } from '../src/utils/settings'

test('distingue prompts, comandos locais e comandos desconhecidos', () => {
  assert.equal(parseCommand('Explique /api'), null)
  for (const item of commands) assert.equal(parseCommand(` ${item.name} `)?.command, item)
  assert.equal(parseCommand('/desconhecido')?.command, undefined)
  const parsed = parseCommand('  /API  https://example.org/teste/  ')
  assert.equal(parsed?.command?.name, '/api')
  assert.equal(parsed?.argument, 'https://example.org/teste/')
})

test('completa no cursor e inclui apenas anexos existentes, sem duplicar referências', () => {
  const files = ['src/a.ts', 'src/meu código.py']
  const prompt = `Confira @src/a.ts, @src/a.ts e ${fileReference(files[1])}. Ignore a@src/a.ts e @ausente.`
  assert.deepEqual(referencedPaths(prompt, files), files)
  assert.deepEqual(completionAt('/hel', 3), { kind: 'command', query: '/he', start: 0 })
  assert.deepEqual(completionAt('veja @src/a', 10), { kind: 'file', query: 'src/', start: 5 })
  assert.equal(completionAt('a@b', 3), null)
  assert.equal(completionAt('/api http://example.org', 23), null)
})

test('valida a configuração da API e o identificador do modelo', () => {
  assert.equal(normalizeApiUrl('https://example.org/api/'), 'https://example.org/api')
  for (const invalid of ['arquivo', 'file:///a', 'https://test:abc@example.org', 'https://example.org/?key=a']) {
    assert.throws(() => normalizeApiUrl(invalid))
  }
  assert.equal(validateModel('org/modelo-v1.2:base'), 'org/modelo-v1.2:base')
  assert.throws(() => validateModel('nome com espaços'))
})
