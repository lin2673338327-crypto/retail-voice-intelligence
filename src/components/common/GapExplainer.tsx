import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type GapReasonKind =
  | 'uncollected'
  | 'pending_review'
  | 'no_permission'
  | 'synthetic_unavailable'

const GAP_REASON_LABELS: Record<GapReasonKind, string> = {
  uncollected: '未采集',
  pending_review: '待复核',
  no_permission: '无权',
  synthetic_unavailable: '合成阶段未提供',
}

export interface GapExplanation {
  /** 缺什么 */
  missing: string
  /** 为什么缺 */
  reason: string
  /** 规范原因分类，可选；用于在“为什么缺”旁显示标准标签 */
  reasonKind?: GapReasonKind
  /** 谁负责补 */
  owner: string
  /** 演示中怎么绕过 */
  workaround: string
}

export interface GapExplainerProps {
  gap: GapExplanation
  /** inline 为内嵌卡片，modal 为居中弹层。默认 inline */
  mode?: 'inline' | 'modal'
  /** 仅 modal 生效，默认 true */
  open?: boolean
  /** modal 形态下建议传入，否则弹层没有可用的关闭入口 */
  onClose?: () => void
  title?: string
  children?: ReactNode
  className?: string
}

const FALLBACK = '未提供'

function display(value: string): string {
  return value.trim() ? value : FALLBACK
}

function GapFields({ gap }: { gap: GapExplanation }) {
  return (
    <dl className="space-y-3 text-sm">
      <div>
        <dt className="text-xs font-medium text-stone-500">缺什么</dt>
        <dd className="mt-0.5 whitespace-pre-line leading-6 text-stone-900">
          {display(gap.missing)}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-stone-500">为什么缺</dt>
        <dd className="mt-0.5 flex flex-wrap items-start gap-2 leading-6 text-stone-900">
          {gap.reasonKind ? (
            <span className="rounded border border-stone-300 bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600">
              {GAP_REASON_LABELS[gap.reasonKind]}
            </span>
          ) : null}
          <span className="whitespace-pre-line">{display(gap.reason)}</span>
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-stone-500">谁负责补</dt>
        <dd className="mt-0.5 whitespace-pre-line leading-6 text-stone-900">
          {display(gap.owner)}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-stone-500">演示中怎么绕过</dt>
        <dd className="mt-0.5 whitespace-pre-line leading-6 text-stone-900">
          {display(gap.workaround)}
        </dd>
      </div>
    </dl>
  )
}

interface GapLayoutProps {
  gap: GapExplanation
  title?: string
  children?: ReactNode
  className?: string
}

interface ModalGapProps extends GapLayoutProps {
  open: boolean
  onClose?: () => void
}

function InlineGap({ gap, title, children, className }: GapLayoutProps) {
  return (
    <section
      data-gap-explainer="inline"
      className={[
        'rounded-xl border border-amber-200 bg-amber-50/40 p-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <p className="text-sm font-semibold text-stone-900">{title ?? '缺口说明'}</p>
      <div className="mt-3">
        <GapFields gap={gap} />
      </div>
      {children ? <div className="mt-3">{children}</div> : null}
    </section>
  )
}

function ModalGap({ gap, title, open, onClose, children, className }: ModalGapProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    if (!open || !onClose) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  useEffect(() => {
    if (open) dialogRef.current?.focus()
  }, [open])

  if (!open) return null

  return createPortal(
    <div
      data-gap-explainer="modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={[
          'max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-xl outline-none',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-base font-semibold text-stone-900">
            {title ?? '缺口说明'}
          </h2>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭缺口说明"
              className="rounded-md p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-500"
            >
              <span aria-hidden="true" className="block leading-none">
                ✕
              </span>
            </button>
          ) : null}
        </div>
        <div className="mt-4">
          <GapFields gap={gap} />
        </div>
        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

export function GapExplainer({
  gap,
  mode = 'inline',
  open = true,
  onClose,
  title,
  children,
  className,
}: GapExplainerProps) {
  if (mode === 'modal') {
    return (
      <ModalGap
        gap={gap}
        open={open}
        onClose={onClose}
        title={title}
        className={className}
      >
        {children}
      </ModalGap>
    )
  }

  return (
    <InlineGap gap={gap} title={title} className={className}>
      {children}
    </InlineGap>
  )
}
