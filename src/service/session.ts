import type { Capability, DateTime, Id, Principal, Role } from '../domain'
import { isHrRole } from './access'
import type { RequestContext } from './context'
import { failure, success, type ServiceResult } from './results'

export interface PrincipalDirectory {
  getPrincipal(actorId: Id): Principal | null
}

export interface AuthenticatedSession {
  readonly actorId: Id
  readonly principal: Principal
  readonly roles: readonly Role[]
  readonly capabilities: readonly Capability[]
  readonly storeIds: readonly Id[]
  readonly now: DateTime
  readonly requestId: Id
  readonly scenarioGeneration: number
  readonly sceneId: Id
  readonly hrHardDeny: boolean
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

export function resolveSession(
  ctx: RequestContext,
  directory: PrincipalDirectory,
): ServiceResult<AuthenticatedSession> {
  const principal = directory.getPrincipal(ctx.actorId)
  if (principal === null) {
    return failure(
      'UNAUTHENTICATED',
      '当前身份无效或已退出，请重新选择演示身份',
      ctx.requestId,
    )
  }
  if (principal.validFrom > ctx.now) {
    return failure(
      'UNAUTHENTICATED',
      '当前身份尚未生效，请重新选择演示身份',
      ctx.requestId,
    )
  }
  if (principal.validUntil !== null && principal.validUntil <= ctx.now) {
    return failure('AUTH_EXPIRED', '当前身份的授权已到期，请重新选择演示身份', ctx.requestId)
  }
  return success(
    {
      actorId: ctx.actorId,
      principal,
      roles: unique(principal.roles),
      capabilities: unique(principal.capabilities),
      storeIds: unique(principal.storeIds),
      now: ctx.now,
      requestId: ctx.requestId,
      scenarioGeneration: ctx.scenarioGeneration,
      sceneId: ctx.sceneId,
      hrHardDeny: isHrRole(principal.roles),
    },
    ctx.requestId,
  )
}
