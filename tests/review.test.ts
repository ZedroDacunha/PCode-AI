import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import DiffViewer from '../src/components/DiffViewer'
import type { Review } from '../src/types/terminal'

function renderReview(changes: Partial<Review> = {}, readOnly = false) {
  const review: Review = {
    path: 'src/app.py', original: 'n = 1\n', new_content: 'n = 2\n', explanation: 'Atualizar o valor.',
    status: 'pending', simulation: false, projectId: 1, ...changes,
  }
  return renderToStaticMarkup(createElement(DiffViewer, {
    review, readOnly, disabled: false,
    onReview: () => assert.fail('Exibir uma revisão não deve aprová-la.'),
  }))
}

test('a revisão identifica o arquivo, mostra remoções e adições e exige uma escolha', () => {
  const html = renderReview()
  assert.match(html, /Sugestão de alteração em <code>src\/app.py<\/code>/)
  assert.match(html, /diff-removed.*<code>n = 1<\/code>/)
  assert.match(html, /diff-added.*<code>n = 2<\/code>/)
  assert.match(html, /Aplicar alteração/)
  assert.match(html, /Ignorar/)
  assert.doesNotMatch(html, /<button[^>]+disabled/)
})

test('sem pasta ou com importação somente leitura, apenas Ignorar fica disponível', () => {
  for (const html of [renderReview({ projectId: null }), renderReview({}, true)]) {
    assert.match(html, /<button[^>]+disabled[^>]*>.*Aplicar alteração<\/button>/)
    assert.match(html, /<button(?![^>]*disabled)[^>]*>Ignorar<\/button>/)
  }
  const demo = renderReview({ projectId: null, simulation: true })
  assert.match(demo, /Sem gravação no disco/)
  assert.doesNotMatch(demo, /<button[^>]+disabled/)
})

test('não oferece outra aplicação de uma sugestão concluída ou expirada', () => {
  for (const status of ['applied', 'rejected', 'expired'] as const) {
    assert.doesNotMatch(renderReview({ status }), /<button/)
  }
})
