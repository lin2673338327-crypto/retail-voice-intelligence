import { useId, type ReactNode } from 'react'

// 12 个 PRD 错误码 + 会话级 UNAUTHENTICATED；未知码统一落到 UNKNOWN_ERROR 兜底视图，共 14 种呈现。
export const SERVICE_ERROR_CODES = [
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'VALIDATION_ERROR',
  'INSUFFICIENT_EVIDENCE',
  'DEPENDENCY_MISSING',
  'RESOURCE_EXPIRED',
  'AUTH_EXPIRED',
  'RATE_LIMITED',
  'CONTRACT_CHANGED',
  'SUBMISSION_UNKNOWN',
  'SECURITY_BREACH',
  'UNAUTHENTICATED',
] as const

export type ServiceErrorCode = (typeof SERVICE_ERROR_CODES)[number]
export type ServiceErrorViewCode = ServiceErrorCode | 'UNKNOWN_ERROR'

export interface ServiceErrorView {
  title: string
  guidance: string
  glyph: string
  toneClass: string
}

export const SERVICE_ERROR_VIEWS: Record<ServiceErrorViewCode, ServiceErrorView> = {
  FORBIDDEN: {
    title: '没有执行该操作的能力',
    guidance: '请联系有相应授权能力的负责人开通，或由对方代为操作。',
    glyph: '⊘',
    toneClass: 'border-rose-300 bg-rose-50 text-rose-900',
  },
  NOT_FOUND: {
    title: '记录不存在或当前不可查看',
    guidance: '请返回上一级重新选择。为保证不泄露他人数据，不存在与无权查看使用同一提示。',
    glyph: '∅',
    toneClass: 'border-stone-300 bg-stone-50 text-stone-800',
  },
  VERSION_CONFLICT: {
    title: '内容已被更新，请先对比',
    guidance: '请对比最新版本后再保存；本页未保存的内容仍然保留。',
    glyph: '⇄',
    toneClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  VALIDATION_ERROR: {
    title: '填写内容未通过校验',
    guidance: '请按提示定位到具体字段，修改后重试。',
    glyph: '!',
    toneClass: 'border-amber-300 bg-amber-50 text-amber-900',
  },
  INSUFFICIENT_EVIDENCE: {
    title: '资料不足，暂不能下结论',
    guidance: '请查看缺口说明，按“缺什么 / 为什么缺 / 谁负责补 / 演示中怎么绕过”处理。',
    glyph: '…',
    toneClass: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  DEPENDENCY_MISSING: {
    title: '依赖资料尚未就绪',
    guidance: '请先完成前置环节，或查看缺口说明中的负责人与演示绕过方式。',
    glyph: '↳',
    toneClass: 'border-sky-300 bg-sky-50 text-sky-900',
  },
  RESOURCE_EXPIRED: {
    title: '资料已超过授权或留存期限',
    guidance: '该对象仅在授权或留存期内可读，请重新申请或改用当前可用资料。',
    glyph: '◷',
    toneClass: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  AUTH_EXPIRED: {
    title: '连接授权已过期',
    guidance: '请重新完成对应连接的授权，再继续当前阶段。',
    glyph: '⌁',
    toneClass: 'border-orange-300 bg-orange-50 text-orange-900',
  },
  RATE_LIMITED: {
    title: '请求过于频繁',
    guidance: '请稍候再试；已保存的其他内容不受影响。',
    glyph: '⋯',
    toneClass: 'border-slate-300 bg-slate-50 text-slate-800',
  },
  CONTRACT_CHANGED: {
    title: '外部契约已变化',
    guidance: '请按最新契约重新同步；当前阶段暂不使用旧结果。',
    glyph: '⇋',
    toneClass: 'border-slate-300 bg-slate-50 text-slate-800',
  },
  SUBMISSION_UNKNOWN: {
    title: '提交结果未知，先查回执',
    guidance: '请先查询提交回执，确认结果前不要重发。',
    glyph: '?',
    toneClass: 'border-violet-300 bg-violet-50 text-violet-900',
  },
  SECURITY_BREACH: {
    title: '已停止当前取数',
    guidance: '当前会话已停止取数，仅保留最小本地审计。请结束本次操作并联系安全负责人。',
    glyph: '✖',
    toneClass: 'border-rose-400 bg-rose-100 text-rose-950',
  },
  UNAUTHENTICATED: {
    title: '身份未识别，请重新选择',
    guidance: '当前身份无效或已退出，请重新选择演示身份后再继续。',
    glyph: '⚿',
    toneClass: 'border-red-300 bg-red-50 text-red-900',
  },
  UNKNOWN_ERROR: {
    title: '操作未完成',
    guidance: '请记录错误码与请求号，稍后重试或反馈给演示负责人。',
    glyph: '?',
    toneClass: 'border-violet-300 bg-violet-50 text-violet-900',
  },
}

export interface ServiceErrorBannerProps {
  /** 12 个 PRD 错误码 + 会话级 UNAUTHENTICATED；其他字符串自动落到 UNKNOWN_ERROR 兜底视图 */
  code: ServiceErrorViewCode | (string & {})
  /** 服务返回的业务可读文案 */
  message: string
  /** 服务返回的请求号，折叠在“错误详情”内 */
  requestId?: string
  /** 服务返回的附加字段，折叠在“错误详情”内 */
  details?: Record<string, unknown>
  /** 覆盖默认错误标题 */
  title?: string
  /** 由调用方决定的操作按钮，组件本身不内置任何业务动作 */
  actions?: ReactNode
  className?: string
}

function getErrorView(code: string): ServiceErrorView {
  return (
    (SERVICE_ERROR_VIEWS as Record<string, ServiceErrorView>)[code] ??
    SERVICE_ERROR_VIEWS.UNKNOWN_ERROR
  )
}

function formatDetail(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value === null || value === undefined) return '—'

  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export function ServiceErrorBanner({
  code,
  message,
  requestId,
  details,
  title,
  actions,
  className,
}: ServiceErrorBannerProps) {
  const view = getErrorView(code)
  const titleId = useId()
  const detailEntries = details ? Object.entries(details) : []
  const hasDetails = Boolean(requestId) || detailEntries.length > 0

  return (
    <section
      role="alert"
      aria-labelledby={titleId}
      data-service-error={code}
      className={['rounded-xl border p-4', view.toneClass, className]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-sm"
        >
          {view.glyph}
        </span>
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-sm font-semibold">
            {title ?? view.title}
          </h3>
          <p className="mt-1 text-sm leading-6">{message}</p>
          <p className="mt-1 text-xs leading-5 opacity-80">{view.guidance}</p>

          {actions ? <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div> : null}

          {hasDetails ? (
            <details className="mt-3 text-xs opacity-80">
              <summary className="cursor-pointer select-none font-medium">错误详情</summary>
              <dl className="mt-2 space-y-1">
                <div className="flex gap-2">
                  <dt className="shrink-0 opacity-70">错误码</dt>
                  <dd className="break-all font-mono">{code}</dd>
                </div>
                {requestId ? (
                  <div className="flex gap-2">
                    <dt className="shrink-0 opacity-70">请求号</dt>
                    <dd className="break-all font-mono">{requestId}</dd>
                  </div>
                ) : null}
                {detailEntries.map(([key, value]) => (
                  <div key={key} className="flex gap-2">
                    <dt className="shrink-0 opacity-70">{key}</dt>
                    <dd className="break-all font-mono">{formatDetail(value)}</dd>
                  </div>
                ))}
              </dl>
            </details>
          ) : null}
        </div>
      </div>
    </section>
  )
}
