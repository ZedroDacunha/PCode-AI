import { useMemo } from 'react'
import { diffLines } from 'diff'
import { Check, FileDiff, LoaderCircle } from 'lucide-react'
import type { Review } from '../types/terminal'

interface Props {
  review: Review
  onReview: (approve: boolean) => void
  disabled: boolean
  readOnly: boolean
}

function buildDiff(original: string, updated: string) {
  const chunks = diffLines(original, updated, { timeout: 250 }) ?? [
    { value: original, removed: true, added: false },
    { value: updated, added: true, removed: false },
  ]
  let previous = 0
  let next = 0
  let added = 0
  let removed = 0
  const rows = chunks.filter(part => part.value).map(part => {
    const value = part.value.replace(/\r?\n$/, '')
    const count = value.split('\n').length
    const kind = part.added ? 'added' : part.removed ? 'removed' : 'same'
    if (part.added) added += count
    if (part.removed) removed += count
    const sign = part.added ? '+' : part.removed ? '-' : ' '
    return {
      kind, value,
      oldNumbers: part.added ? '' : Array.from({ length: count }, () => ++previous).join('\n'),
      newNumbers: part.removed ? '' : Array.from({ length: count }, () => ++next).join('\n'),
      signs: Array(count).fill(sign).join('\n'),
    }
  })
  return { rows, added, removed }
}

export default function DiffViewer({ review, onReview, disabled, readOnly }: Props) {
  const { original, path, new_content, explanation, status, simulation } = review
  const { rows, added, removed } = useMemo(() => buildDiff(original ?? '', new_content), [original, new_content])
  const unavailable = !simulation && (!review.projectId || readOnly)
  const pending = status === 'pending' || status === 'saving'
  return (
    <section className="diff-panel" aria-label={`Sugestão de alteração em ${path}`}>
      <div className="diff-heading">
        <FileDiff className="text-muted" size={17} />
        <h2 className="min-w-0 flex-1 font-medium">Sugestão de alteração em <code>{path}</code></h2>
        <div className="flex gap-2.5 text-xs font-semibold tabular-nums">
          <span className="text-emerald-300">+{added}</span><span className="text-rose-300">−{removed}</span>
        </div>
      </div>
      {explanation && <p className="px-4 pb-3.5 text-sm leading-relaxed text-zinc-300">{explanation}</p>}
      <div className="diff-scroll" tabIndex={0} aria-label="Comparação de código" role="region">
        <div className="min-w-max">
          {rows.map((row, i) => (
            <div key={i} className={`diff-chunk diff-${row.kind}`}>
              <span className="line-number" aria-hidden="true">{row.oldNumbers}</span>
              <span className="line-number" aria-hidden="true">{row.newNumbers}</span>
              <span className="select-none text-center font-semibold">{row.signs}</span>
              <code>{row.value}</code>
            </div>
          ))}
          {!rows.length && <p className="p-4 text-sm text-muted">Arquivo vazio</p>}
        </div>
      </div>
      {pending && unavailable && <p className="px-4 pt-3 text-[13px] text-amber-200">Abra a pasta com permissão de escrita e solicite uma nova sugestão para salvar no disco.</p>}
      {review.error && <p role="alert" className="px-4 pt-3 text-[13px] text-rose-300">{review.error}</p>}
      <div className="diff-footer">
        {pending ? (
          <>
            <button type="button" className="primary-button" disabled={disabled || unavailable || status === 'saving'} onClick={() => onReview(true)}>
              {status === 'saving' ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
              {status === 'saving' ? 'Aplicando…' : 'Aplicar alteração'}
            </button>
            <button type="button" className="secondary-button" disabled={disabled || status === 'saving'} onClick={() => onReview(false)}>Ignorar</button>
            {simulation && <span className="text-xs text-muted">Simulação · Sem gravação no disco</span>}
          </>
        ) : status === 'applied' ? (
          <span className="flex items-center gap-2 text-emerald-300">
            <Check size={16} />{simulation ? 'Alteração aplicada apenas na simulação.' : 'Alteração salva no arquivo.'}
          </span>
        ) : <span className="text-muted">{status === 'expired' ? 'A pasta mudou. Sugestão expirada.' : 'Sugestão ignorada.'}</span>}
      </div>
    </section>
  )
}
