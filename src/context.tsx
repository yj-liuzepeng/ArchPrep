import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { X, ChevronRight, ArrowLeft } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Bank, Study, Config, Task, Question, Session, report } from './study'
import { staticRequest } from './staticApi'

export const STATIC_MODE = import.meta.env.VITE_STATIC === '1'
export const asset = (p: string) => import.meta.env.BASE_URL + p.replace(/^\/+/, '')

export type Analysis = {
  kind: 'hint' | 'explain' | 'report'
  id?: string
  text?: string
  summary?: string
  card?: number
}
export type DialogState =
  | { kind: 'ai'; data: Analysis }
  | { kind: 'card'; id: number }
  | { kind: 'settings' | 'search' | 'profile' | 'plan' | 'report' | 'resume' }
  | { kind: 'image'; url: string }
type Context = Bank & {
  state: Study
  setState: Dispatch<SetStateAction<Study>>
  map: Map<string, Question>
  today: string
  tasks: Task[]
  stats: ReturnType<typeof report>
  config: Config
  setConfig: (c: Config) => void
  open: (d: DialogState | null) => void
  start: (name: string, ids: string[], options?: Partial<Session>) => void
  run: (t: Task) => void
  toggle: (id: string) => void
  toast: (msg: string) => void
}
export const Site = createContext<Context>(null!)
export const useSite = () => useContext(Site)
export function go(page: string) {
  location.hash = '/' + page
}
export const practice = (key: string) => go('study/' + key)
export const browse = (obj: Record<string, string> = {}) => go('bank?' + new URLSearchParams(obj))
export function LinkButton({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="link" onClick={onClick}>
      {children}
      <ChevronRight size={15} />
    </button>
  )
}
export function Back({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button className="link" onClick={onClick}>
      <ArrowLeft size={16} />
      {children}
    </button>
  )
}
export function Panel({
  title,
  action,
  children,
  className = '',
}: {
  title: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={'panel ' + className}>
      <div className="paneltop">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}
export function Heading({ title, desc, children }: { title: string; desc: string; children?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        <p>{desc}</p>
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function Modal({
  title,
  children,
  wide = false,
}: {
  title: ReactNode
  children: ReactNode
  wide?: boolean
}) {
  const { open } = useSite()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      d.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === ref.current) open(null)
      }}
    >
      <div>
        <div className="modal-title">
          <h2>{title}</h2>
          <button className="icon" aria-label="关闭" onClick={() => open(null)}>
            <X size={21} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  )
}
export function Article({ text }: { text: string }) {
  return (
    <div className="article">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) =>
            /^https?:/.test(href || '') ? (
              <a target="_blank" rel="noreferrer" href={href}>
                {children}
              </a>
            ) : (
              <span>{children}</span>
            ),
          img: () => null,
        }}
      >
        {text}
      </Markdown>
    </div>
  )
}
export async function request<T>(url: string, body?: unknown, method = 'POST'): Promise<T> {
  if (STATIC_MODE) return staticRequest<T>(url, body, method)
  const r = await fetch(
    '/api/' + url,
    body === undefined
      ? {}
      : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
  )
  const result = await r.json().catch(() => null)
  if (!r.ok || result === null) throw new Error(result?.error || '无法连接本机服务，请稍后重试。')
  return result
}
