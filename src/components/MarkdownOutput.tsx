import { isValidElement, memo, useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'

const languages: Record<string, string> = {
  py: 'python', ts: 'typescript', tsx: 'typescript', js: 'javascript', jsx: 'javascript',
  mjs: 'javascript', sh: 'bash', md: 'markdown', h: 'c', yml: 'yaml', rs: 'rust',
}

function fencedCode(path: string, text: string) {
  const extension = path.split('.').at(-1)?.toLowerCase() ?? 'text'
  const language = languages[extension] ?? (/^[a-z0-9]+$/.test(extension) ? extension : 'text')
  const longest = text.match(/`+/g)?.reduce((n, run) => Math.max(n, run.length), 2) ?? 2
  const fence = '`'.repeat(longest + 1)
  return `${fence}${language}\n${text}\n${fence}`
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const field = document.createElement('textarea')
    field.value = text
    field.style.cssText = 'position:fixed;top:0;opacity:0;pointer-events:none'
    document.body.append(field)
    try {
      field.select()
      if (!document.execCommand('copy')) throw new Error('Não foi possível copiar.')
    } finally {
      field.remove()
    }
  }
}

const CodePanel: Components['pre'] = ({ children }) => {
  const code = useRef<HTMLPreElement>(null)
  const [status, setStatus] = useState('Copiar código')
  const css = isValidElement<{ className?: string }>(children) ? children.props.className : ''
  const lang = css?.match(/language-([\w+-]+)/)?.[1] ?? 'texto'
  useEffect(() => {
    if (status === 'Copiar código') return
    const timer = setTimeout(() => setStatus('Copiar código'), 1800)
    return () => clearTimeout(timer)
  }, [status])
  async function copy() {
    try {
      await copyText(code.current?.textContent?.replace(/\n$/, '') ?? '')
      setStatus('Copiado!')
    } catch {
      setStatus('Falha ao copiar')
    }
  }
  return (
    <div className="code-panel">
      <div className="panel-heading">
        <span>{lang}</span>
        <button className="flex items-center gap-2 hover:text-ink" onClick={copy}>
          {status === 'Copiado!' ? <Check size={14} className="text-mint" /> : <Copy size={14} />}{status}
        </button>
      </div>
      <pre ref={code}>{children}</pre>
    </div>
  )
}

const components: Components = {
  pre: CodePanel,
  a: ({ href, children }) => <a href={href} rel="noopener noreferrer" target="_blank">{children}</a>,
  img: ({ alt }) => <span>{alt || 'Imagem externa'}</span>,
}

const MarkdownOutput = memo(function MarkdownOutput({ text, path }: { text: string; path?: string }) {
  return (
    <div className="markdown">
      <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]} components={components}>
        {path ? fencedCode(path, text) : text}
      </ReactMarkdown>
    </div>
  )
})

export default MarkdownOutput
