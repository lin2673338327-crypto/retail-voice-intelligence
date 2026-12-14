import type { Id, ServiceErrorCode } from '../domain'

export interface ServiceErrorDetails {
  readonly currentRevision?: number
  readonly fields?: string[]
  readonly missing?: string[]
  readonly nextStep?: string
  readonly connectionId?: Id
  readonly receiptQueryHint?: string
}

export interface ServiceSuccess<T> {
  readonly ok: true
  readonly data: T
  readonly requestId: Id
  readonly revision?: number
}

export interface ServiceFailureResult {
  readonly ok: false
  readonly error: ServiceErrorCode
  readonly message: string
  readonly requestId: Id
  readonly details?: ServiceErrorDetails
}

export type ServiceResult<T> = ServiceSuccess<T> | ServiceFailureResult

const OPAQUE_ERROR_MESSAGES: Partial<Record<ServiceErrorCode, string>> = {
  UNAUTHENTICATED: '当前身份无效或已退出，请重新选择演示身份',
  FORBIDDEN: '无权执行此操作',
  NOT_FOUND: '记录不存在或当前不可查看',
  SECURITY_BREACH: '检测到越权访问，已停止本次取数',
}

export function success<T>(data: T, requestId: Id, revision?: number): ServiceSuccess<T> {
  return revision === undefined
    ? { ok: true, data, requestId }
    : { ok: true, data, requestId, revision }
}

export function failure(
  error: ServiceErrorCode,
  message: string,
  requestId: Id,
  details?: ServiceErrorDetails,
): ServiceFailureResult {
  const opaqueMessage = OPAQUE_ERROR_MESSAGES[error]
  if (opaqueMessage !== undefined) {
    return { ok: false, error, message: opaqueMessage, requestId }
  }
  return details === undefined
    ? { ok: false, error, message, requestId }
    : { ok: false, error, message, requestId, details }
}
