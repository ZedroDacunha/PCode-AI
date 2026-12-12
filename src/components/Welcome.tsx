import { CircleHelp, CornerDownLeft, FolderOpen, Play, Plug, Terminal } from 'lucide-react'
import AsciiBanner from './AsciiBanner'

const guide = [
  { name: '/open', label: 'Abrir uma pasta local', icon: FolderOpen },
  { name: '/demo', label: 'Executar uma demonstração', icon: Play },
  { name: '/api', label: 'Configurar a API Python', icon: Plug },
  { name: '/help', label: 'Ver todos os comandos', icon: CircleHelp },
]

const stars = [
  [68, 178, 3], [109, 64, 3], [155, 120, 4], [38, 270, 3], [199, 27, 3],
  [441, 93, 4], [345, 45, 3], [494, 179, 4], [410, 150, 3], [444, 252, 3],
  [464, 347, 4], [376, 408, 3], [31, 371, 2], [124, 378, 4], [183, 419, 3],
  [240, 390, 2], [95, 285, 2], [476, 62, 2], [65, 102, 3], [517, 267, 2],
]

function Island() {
  return (
    <div className="scene" aria-hidden="true">
      <svg className="scene-sky" viewBox="0 0 540 460" fill="none">
        <defs>
          <pattern id="isometric-grid" width="72" height="38" patternUnits="userSpaceOnUse">
            <path d="M0 19 36 0 72 19 36 38z" stroke="#397d67" strokeWidth=".85" />
          </pattern>
          <radialGradient id="grid-fade"><stop stopColor="white" /><stop offset="1" stopColor="white" stopOpacity="0" /></radialGradient>
          <mask id="grid-mask"><ellipse cx="270" cy="319" rx="285" ry="143" fill="url(#grid-fade)" /></mask>
        </defs>
        <path d="M0 160h540v300H0z" fill="url(#isometric-grid)" mask="url(#grid-mask)" opacity=".8" />
        {stars.map(([x, y, size], i) => <rect key={x} x={x} y={y} width={size} height={size}
          fill={i % 4 === 0 ? '#55b5ec' : '#64e88d'} opacity={0.25 + i % 5 / 10} />)}
        <path d="M109 133h11m-5.5-5.5v11M396 74h8m-4-4v8M84 338h8m-4-4v8M451 202h10m-5-5v10" stroke="#6fe79c" strokeWidth="2.5" opacity=".75" />
        <path d="M206 403h7m-3.5-3.5v7M423 371h8m-4-4v8M52 210h8m-4-4v8" stroke="#65b7df" strokeWidth="2.5" opacity=".5" />
      </svg>
      <img className="island" src={`${import.meta.env.BASE_URL}island.webp`} alt="" width="618" height="832" draggable="false" />
    </div>
  )
}

export default function Welcome({ onCommand }: { onCommand: (command: string) => void }) {
  return (
    <div className="welcome frame">
      <div className="welcome-intro">
        <AsciiBanner />
        <div className="tagline">
          <span className="version">v0.1.0</span>
          <span>Assistente de programação local</span><span className="block-cursor" />
        </div>
      </div>
      <Island />
      <section className="quick-guide" aria-label="Comandos rápidos">
        <h2 className="flex items-center gap-3 font-semibold text-ink"><Terminal size={20} className="text-mint" strokeWidth={2.5} />Comandos rápidos</h2>
        <div className="quick-list">
          {guide.map(({ name, label, icon: Icon }) => (
            <button type="button" key={name} className="quick-row" onClick={() => onCommand(name)}>
              <Icon size={17} className="quick-icon" /><code>{name}</code><span>{label}</span>
              <CornerDownLeft size={15} className="enter-icon" />
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
