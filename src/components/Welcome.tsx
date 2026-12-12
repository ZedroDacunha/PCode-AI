import { ArrowUpRight, CodeXml, FileSearch, WandSparkles } from 'lucide-react'

const suggestions = [
  { label: 'Criar uma função em Python', chooseFile: false, icon: CodeXml, color: 'bg-blue-500/15 text-blue-400' },
  { label: 'Explicar um arquivo da minha pasta', chooseFile: true, icon: FileSearch, color: 'bg-violet-500/15 text-violet-400' },
  { label: 'Revisar e melhorar meu código', chooseFile: false, icon: WandSparkles, color: 'bg-emerald-500/15 text-emerald-400' },
]

interface Props {
  onSuggest: (text: string, chooseFile: boolean) => void
  disabled: boolean
}

export default function Welcome({ onSuggest, disabled }: Props) {
  return (
    <section className="welcome mx-auto w-full max-w-3xl" aria-labelledby="welcome-title">
      <img className="welcome-mark" src={`${import.meta.env.BASE_URL}pcode.svg`} width="80" height="58" alt="" />
      <h1 id="welcome-title">Como posso ajudar com seu código hoje?</h1>
      <div className="suggestions">
        {suggestions.map(({ label, icon: Icon, color, chooseFile }) => (
          <button
            key={label}
            type="button"
            className="suggestion"
            disabled={disabled}
            onClick={() => onSuggest(label, chooseFile)}
          >
            <span className={`suggestion-icon ${color}`}><Icon size={21} strokeWidth={1.8} /></span>
            <span className="suggestion-label">{label}</span>
            <ArrowUpRight className="suggestion-arrow" size={17} strokeWidth={1.8} />
          </button>
        ))}
      </div>
    </section>
  )
}
