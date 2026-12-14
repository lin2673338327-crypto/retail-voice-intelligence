import type { Capability, Id, Role } from '../domain'
import type { RequestContext } from './context'
import { failure, type ServiceFailureResult } from './results'
import type { AuthenticatedSession } from './session'

export const TALENT_DENIED_CAPABILITIES = [
  'talent.review',
  'talent.evidence',
  'evidence.listen',
] as const

export type TalentDeniedCapability = (typeof TALENT_DENIED_CAPABILITIES)[number]

export type AccessDenialCode = 'UNAUTHENTICATED' | 'AUTH_EXPIRED' | 'FORBIDDEN' | 'NOT_FOUND'

export type AccessDenialReason =
  | 'session-missing'
  | 'session-expired'
  | 'hr-hard-deny'
  | 'capability-missing'
  | 'out-of-scope'

export interface AccessAllowed {
  readonly allowed: true
}

export interface AccessDenial {
  readonly allowed: false
  readonly code: AccessDenialCode
  readonly reason: AccessDenialReason
}

export type AccessDecision = AccessAllowed | AccessDenial

export interface AccessRequest {
  readonly capability?: Capability
  readonly storeId?: Id
  readonly talentSensitive?: boolean
}

export function isHrRole(roles: readonly Role[]): boolean {
  return roles.includes('hr') || roles.includes('hrd')
}

export function isTalentDeniedCapability(capability: Capability): capability is TalentDeniedCapability {
  return (TALENT_DENIED_CAPABILITIES as readonly string[]).includes(capability)
}

export function evaluateAccess(session: AuthenticatedSession, request: AccessRequest): AccessDecision {
  const talentSensitive =
    request.talentSensitive === true ||
    (request.capability !== undefined && isTalentDeniedCapability(request.capability))
  if (session.hrHardDeny && talentSensitive) {
    return { allowed: false, code: 'FORBIDDEN', reason: 'hr-hard-deny' }
  }
  if (request.capability !== undefined && !session.capabilities.includes(request.capability)) {
    return { allowed: false, code: 'FORBIDDEN', reason: 'capability-missing' }
  }
  if (request.storeId !== undefined && !session.storeIds.includes(request.storeId)) {
    return { allowed: false, code: 'NOT_FOUND', reason: 'out-of-scope' }
  }
  return { allowed: true }
}

export function resolveStoreScope(
  session: AuthenticatedSession,
  requested?: readonly Id[],
): Id[] | null {
  if (requested === undefined || requested.length === 0) {
    return [...session.storeIds]
  }
  const allowed = new Set(session.storeIds)
  if (requested.some((storeId) => !allowed.has(storeId))) {
    return null
  }
  return [...new Set(requested)]
}

export class AccessDeniedError extends Error {
  readonly code: Extract<AccessDenialCode, 'FORBIDDEN' | 'NOT_FOUND'>
  readonly reason: AccessDenialReason

  constructor(decision: AccessDenial) {
    super(`Access denied: ${decision.code}`)
    this.name = 'AccessDeniedError'
    this.code = decision.code === 'NOT_FOUND' ? 'NOT_FOUND' : 'FORBIDDEN'
    this.reason = decision.reason
  }
}

export function assertAccess(session: AuthenticatedSession, request: AccessRequest): void {
  const decision = evaluateAccess(session, request)
  if (!decision.allowed) {
    throw new AccessDeniedError(decision)
  }
}

const DENIAL_MESSAGES: Readonly<Record<AccessDenialCode, string>> = {
  UNAUTHENTICATED: '当前身份无效或已退出，请重新选择演示身份',
  AUTH_EXPIRED: '当前身份的授权已到期，请重新选择演示身份',
  FORBIDDEN: '无权执行此操作',
  NOT_FOUND: '记录不存在或当前不可查看',
}

export function denialFailure(
  ctx: Pick<RequestContext, 'requestId'>,
  code: AccessDenialCode,
): ServiceFailureResult {
  return failure(code, DENIAL_MESSAGES[code], ctx.requestId)
}
