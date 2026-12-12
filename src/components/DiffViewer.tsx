import { useMemo } from 'react'
import { diffLines } from 'diff'
import { Check, FileDiff, LoaderCircle, X } from 'lucide-react'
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
    <section className="diff-panel" aria-label={`Revisar alteração em ${path}`}>
      <div className="panel-heading flex-wrap gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileDiff size={16} /><span className="break-all text-[13px] font-semibold text-ink">{path}</span>
          <span>{simulation ? 'Virtual' : original === null ? 'Novo' : 'Modificado'}</span>
        </div>
        <div className="flex gap-3 font-semibold"><span className="text-mint">+{added}</span><span className="text-[#ff867e]">-{removed}</span></div>
      </div>
      {explanation && <p className="px-4 py-3 text-[13px] leading-relaxed text-[#b9c5d1]">{explanation}</p>}
      <div className="diff-scroll" tabIndex={0}>
        <div className="min-w-max">
          {rows.map((row, i) => <div key={i} className={`diff-chunk diff-${row.kind}`}>
            <span className="line-number">{row.oldNumbers}</span>
            <span className="line-number">{row.newNumbers}</span>
            <span className="select-none text-center font-bold">{row.signs}</span>
            <code>{row.value}</code>
          </div>)}
          {!rows.length && <p className="p-4 text-muted">Arquivo vazio</p>}
        </div>
      </div>
      {pending && unavailable && <p className="px-4 pt-3 text-xs text-[#e3b341]">Abra uma pasta com permissão de gravação e solicite outra proposta para aplicar no disco.</p>}
      {review.error && <p role="alert" className="px-4 pt-3 text-xs text-[#ff867e]">{review.error}</p>}
      <div className="flex flex-wrap items-center gap-2.5 p-4 text-[13px]">
        {pending ? <>
          <button type="button" className="primary-button" disabled={disabled || unavailable || status === 'saving'} onClick={() => onReview(true)}>
            {status === 'saving' ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
            {status === 'saving' ? 'Gravando…' : simulation ? 'Aprovar simulação' : 'Aprovar e Gravar no Disco'}
          </button>
          <button type="button" className="secondary-button reject-button" disabled={disabled || status === 'saving'} onClick={() => onReview(false)}>
            <X size={16} />Rejeitar
          </button>
        </> : status === 'applied' ? <span className="flex items-center gap-2 text-mint"><Check size={16} />{simulation ? 'Simulação aprovada. Nenhum arquivo gravado.' : 'Alteração gravada no disco.'}</span>
          : <span className="text-muted">{status === 'expired' ? 'A pasta mudou. Proposta expirada.' : 'Proposta rejeitada. Nenhum arquivo gravado.'}</span>}
      </div>
    </section>
  )
}
