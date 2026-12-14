import { ENUM_VALUES, type ServiceError } from './enums'
import type { Id } from './primitives'

// Spec 01 counts 13 service-level codes while the PRD enum lists 12; the session-level 401 is added here, not to the PRD enum.
export const SERVICE_SESSION_ERROR_CODES = ['UNAUTHENTICATED'] as const

export type ServiceSessionErrorCode = (typeof SERVICE_SESSION_ERROR_CODES)[number]

export type ServiceErrorCode = ServiceError | ServiceSessionErrorCode

export const SERVICE_ERROR_CODES: readonly ServiceErrorCode[] = [
  ...ENUM_VALUES.ServiceError,
  ...SERVICE_SESSION_ERROR_CODES,
]

export interface ServiceFailure {
  ok: false
  error: ServiceErrorCode
  message: string
  requestId: Id
  details?: Record<string, unknown>
}

export function isServiceErrorCode(value: string): value is ServiceErrorCode {
  return (SERVICE_ERROR_CODES as readonly string[]).includes(value)
}
