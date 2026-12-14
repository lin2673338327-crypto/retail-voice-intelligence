import { SERVICE_ERROR_CODES, type ServiceErrorCode } from '../domain'
import type { ServiceErrorDetails, ServiceFailureResult } from './results'

export type ServiceErrorKind =
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'version_conflict'
  | 'validation'
  | 'evidence_gap'
  | 'dependency_missing'
  | 'resource_expired'
  | 'auth_expired'
  | 'rate_limited'
  | 'contract_changed'
  | 'submission_unknown'
  | 'security_breach'

export type ServiceHttpStatus = 202 | 401 | 403 | 404 | 409 | 410 | 422 | 424 | 429

export interface ServiceErrorViewSpec {
  readonly code: ServiceErrorCode
  readonly httpStatus: ServiceHttpStatus
  readonly kind: ServiceErrorKind
  readonly title: string
  readonly fallbackMessage: string
  readonly retainDraft: boolean
  readonly showRevisionDiff: boolean
  readonly showRetry: boolean
  readonly showGapExplainer: boolean
  readonly queryReceipt: boolean
  readonly stopSession: boolean
  readonly requiresReauth: boolean
}

export interface ServiceErrorPresentation {
  readonly code: ServiceErrorCode
  readonly view: ServiceErrorViewSpec
  readonly message: string
  readonly guidance: string
  readonly details?: ServiceErrorDetails
}

export const SERVICE_ERROR_VIEW_SPECS: Readonly<Record<ServiceErrorCode, ServiceErrorViewSpec>> = {
  UNAUTHENTICATED: {
    code: 'UNAUTHENTICATED',
    httpStatus: 401,
    kind: 'unauthenticated',
    title: '身份未识别',
    fallbackMessage: '当前身份无效或已退出，请重新选择演示身份。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: true,
    requiresReauth: true,
  },
  FORBIDDEN: {
    code: 'FORBIDDEN',
    httpStatus: 403,
    kind: 'forbidden',
    title: '无操作权限',
    fallbackMessage: '当前身份没有执行这项操作的权限。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  NOT_FOUND: {
    code: 'NOT_FOUND',
    httpStatus: 404,
    kind: 'not_found',
    title: '记录不存在或当前不可查看',
    fallbackMessage: '记录不存在或当前不可查看。',
    retainDraft: false,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  VERSION_CONFLICT: {
    code: 'VERSION_CONFLICT',
    httpStatus: 409,
    kind: 'version_conflict',
    title: '内容已被更新',
    fallbackMessage: '你的未保存内容已保留，请对比服务端最新版本后重试。',
    retainDraft: true,
    showRevisionDiff: true,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  VALIDATION_ERROR: {
    code: 'VALIDATION_ERROR',
    httpStatus: 422,
    kind: 'validation',
    title: '请检查填写内容',
    fallbackMessage: '填写内容未通过校验，请修正后重试。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  INSUFFICIENT_EVIDENCE: {
    code: 'INSUFFICIENT_EVIDENCE',
    httpStatus: 422,
    kind: 'evidence_gap',
    title: '资料不足，暂不能下结论',
    fallbackMessage: '现有资料不足以支持这个结论。',
    retainDraft: false,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: true,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  DEPENDENCY_MISSING: {
    code: 'DEPENDENCY_MISSING',
    httpStatus: 424,
    kind: 'dependency_missing',
    title: '缺少前置资料',
    fallbackMessage: '完成这项操作所需的前置资料尚未就绪。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: true,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  RESOURCE_EXPIRED: {
    code: 'RESOURCE_EXPIRED',
    httpStatus: 410,
    kind: 'resource_expired',
    title: '资料已到期',
    fallbackMessage: '该资料的授权或留存期已结束。',
    retainDraft: false,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  AUTH_EXPIRED: {
    code: 'AUTH_EXPIRED',
    httpStatus: 401,
    kind: 'auth_expired',
    title: '连接授权已到期',
    fallbackMessage: '对应连接的授权已到期，只会影响这一条连接。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: true,
  },
  RATE_LIMITED: {
    code: 'RATE_LIMITED',
    httpStatus: 429,
    kind: 'rate_limited',
    title: '请求过于频繁',
    fallbackMessage: '当前阶段被限流，请稍后重试。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: true,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  CONTRACT_CHANGED: {
    code: 'CONTRACT_CHANGED',
    httpStatus: 409,
    kind: 'contract_changed',
    title: '数据契约已变化',
    fallbackMessage: '对应连接或阶段的契约已变化，请刷新后重试。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: true,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: false,
    requiresReauth: false,
  },
  SUBMISSION_UNKNOWN: {
    code: 'SUBMISSION_UNKNOWN',
    httpStatus: 202,
    kind: 'submission_unknown',
    title: '提交结果未知',
    fallbackMessage: '提交结果尚未确认，请先查询回执，不要重复发送。',
    retainDraft: true,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: true,
    stopSession: false,
    requiresReauth: false,
  },
  SECURITY_BREACH: {
    code: 'SECURITY_BREACH',
    httpStatus: 403,
    kind: 'security_breach',
    title: '检测到越权访问',
    fallbackMessage: '已停止本次取数，请重新开始演示会话。',
    retainDraft: false,
    showRevisionDiff: false,
    showRetry: false,
    showGapExplainer: false,
    queryReceipt: false,
    stopSession: true,
    requiresReauth: true,
  },
}

const NO_DETAIL_CODES: ReadonlySet<ServiceErrorCode> = new Set<ServiceErrorCode>([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'SECURITY_BREACH',
])

export function sanitizeErrorDetails(
  code: ServiceErrorCode,
  details: ServiceErrorDetails | undefined,
): ServiceErrorDetails | undefined {
  if (details === undefined || NO_DETAIL_CODES.has(code)) {
    return undefined
  }
  const safe: {
    currentRevision?: number
    fields?: string[]
    missing?: string[]
    nextStep?: string
    connectionId?: string
    receiptQueryHint?: string
  } = {}
  if (code === 'VERSION_CONFLICT' && details.currentRevision !== undefined) {
    safe.currentRevision = details.currentRevision
  }
  if (details.fields !== undefined && details.fields.length > 0) {
    safe.fields = [...details.fields]
  }
  if (details.missing !== undefined && details.missing.length > 0) {
    safe.missing = [...details.missing]
  }
  if (details.nextStep !== undefined) {
    safe.nextStep = details.nextStep
  }
  if (details.connectionId !== undefined) {
    safe.connectionId = details.connectionId
  }
  if (details.receiptQueryHint !== undefined) {
    safe.receiptQueryHint = details.receiptQueryHint
  }
  return Object.keys(safe).length > 0 ? safe : undefined
}

export function getErrorViewSpec(code: ServiceErrorCode): ServiceErrorViewSpec {
  return SERVICE_ERROR_VIEW_SPECS[code]
}

function describeGap(details: ServiceErrorDetails | undefined, fallback: string): string {
  const parts: string[] = []
  if (details?.missing !== undefined && details.missing.length > 0) {
    parts.push(`缺少：${details.missing.join('、')}`)
  }
  if (details?.nextStep !== undefined) {
    parts.push(`下一步：${details.nextStep}`)
  }
  return parts.length > 0 ? `${parts.join('；')}。` : fallback
}

function buildGuidance(code: ServiceErrorCode, details: ServiceErrorDetails | undefined): string {
  switch (code) {
    case 'UNAUTHENTICATED':
      return '请重新选择演示身份。'
    case 'FORBIDDEN':
      return '请联系有权限的负责人授权后再试。'
    case 'NOT_FOUND':
      return '请从可访问的列表重新进入，或联系资料负责人确认。'
    case 'VERSION_CONFLICT':
      return details?.currentRevision === undefined
        ? '请对比服务端最新版本与未保存内容后再提交。'
        : `服务端当前版本为 ${details.currentRevision}，请对比未保存内容后再提交。`
    case 'VALIDATION_ERROR':
      return details?.fields !== undefined && details.fields.length > 0
        ? `请检查：${details.fields.join('、')}。`
        : '请检查填写内容后重试。'
    case 'INSUFFICIENT_EVIDENCE':
      return describeGap(details, '请先补齐证据，再进行判断。')
    case 'DEPENDENCY_MISSING':
      return describeGap(details, '请先完成前置事项后重试。')
    case 'RESOURCE_EXPIRED':
      return '该资料的授权或留存期已结束，请改为说明缺口。'
    case 'AUTH_EXPIRED':
      return '请重新完成该连接的授权；其他数据不受影响。'
    case 'RATE_LIMITED':
      return '请稍后重试；已填写的内容会保留。'
    case 'CONTRACT_CHANGED':
      return '请刷新该连接或阶段后重试。'
    case 'SUBMISSION_UNKNOWN':
      return '请先查询回执确认结果，不要重复发送。'
    case 'SECURITY_BREACH':
      return '已停止当前会话取数并记录最小审计，请重新开始演示。'
  }
}

export function presentServiceError(failure: ServiceFailureResult): ServiceErrorPresentation {
  const view = getErrorViewSpec(failure.error)
  const details = sanitizeErrorDetails(failure.error, failure.details)
  return {
    code: failure.error,
    view,
    message: failure.message,
    guidance: buildGuidance(failure.error, details),
    ...(details === undefined ? {} : { details }),
  }
}

export function assertErrorViewsComplete(): void {
  const missing = SERVICE_ERROR_CODES.filter((code) => !(code in SERVICE_ERROR_VIEW_SPECS))
  if (missing.length > 0) {
    throw new Error(`Missing ServiceError views: ${missing.join(', ')}`)
  }
}

assertErrorViewsComplete()
