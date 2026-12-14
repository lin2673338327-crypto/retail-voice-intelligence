import type { Id, ServiceErrorCode } from '../domain'
import { AccessDeniedError, denialFailure } from './access'
import type { RequestContext } from './context'
import {
  getErrorViewSpec,
  presentServiceError,
  SERVICE_ERROR_VIEW_SPECS,
  type ServiceErrorPresentation,
  type ServiceErrorViewSpec,
} from './error-views'
import {
  assertCurrentGeneration,
  isGenerationCurrent,
  StaleGenerationError,
  staleGenerationFailure,
  type ScenarioReader,
} from './generation'
import {
  DOMAIN_OPERATION_IDS,
  type AnyOperationHandler,
  type OperationHandler,
  type OperationId,
  type OperationRegistry,
  type ServiceDomain,
} from './operations'
import { pageVisible, queryVisible, type PageRequest, type VisiblePage, type VisibleQuery } from './projection'
import { SerialTaskQueue } from './queue'
import { checkExpectedRevision } from './revision'
import { failure, success, type ServiceFailureResult, type ServiceResult } from './results'
import { resolveSession, type AuthenticatedSession, type PrincipalDirectory } from './session'

export interface AuditEntry {
  readonly requestId: Id
  readonly actorId: Id
  readonly action: string
  readonly result: 'allowed' | 'denied' | 'failed'
  readonly error?: ServiceErrorCode
  readonly scenarioGeneration: number
  readonly occurredAt: string
}

export type AuditSink = (entry: AuditEntry) => void

export interface AppServiceDeps {
  readonly principals: PrincipalDirectory
  readonly scenario: ScenarioReader
  readonly operations?: OperationRegistry
  readonly audit?: AuditSink
}

export interface WriteCommand {
  readonly targetId?: Id
  readonly expectedRevision?: number
  readonly readCurrentRevision: () => number
}

export interface WriteTransaction {
  readonly targetId?: Id
  readonly expectedRevision?: number
  readonly currentRevision: number
  readonly nextRevision: number
  checkpoint(): void
  commit(mutate: () => void | Promise<void>): Promise<void>
}

export interface AppService {
  readonly errors: {
    readonly views: typeof SERVICE_ERROR_VIEW_SPECS
    view(code: ServiceErrorCode): ServiceErrorViewSpec
    present(result: ServiceFailureResult): ServiceErrorPresentation
  }
  readonly session: {
    resolve(ctx: RequestContext): ServiceResult<AuthenticatedSession>
  }
  readonly queries: {
    run<T>(
      ctx: RequestContext,
      execute: (session: AuthenticatedSession) => T | Promise<T>,
    ): Promise<ServiceResult<T>>
    project<TInput, TOutput>(query: VisibleQuery<TInput, TOutput>): VisiblePage<TOutput>
    page<T>(items: readonly T[], page?: PageRequest): VisiblePage<T>
  }
  readonly commands: {
    run<T>(
      ctx: RequestContext,
      command: WriteCommand,
      execute: (session: AuthenticatedSession, tx: WriteTransaction) => T | Promise<T>,
    ): Promise<ServiceResult<T>>
  }
  readonly operations: {
    invoke<T>(
      operationId: OperationId,
      ctx: RequestContext,
      input?: unknown,
    ): Promise<ServiceResult<T>>
    register<TInput, TOutput>(operationId: OperationId, handler: OperationHandler<TInput, TOutput>): void
    list(domain: ServiceDomain): readonly OperationId[]
  }
}

export function createAppService(deps: AppServiceDeps): AppService {
  const queue = new SerialTaskQueue()
  const registry: OperationRegistry = { ...deps.operations }

  const audit = (
    ctx: RequestContext,
    action: string,
    result: AuditEntry['result'],
    error?: ServiceErrorCode,
  ): void => {
    deps.audit?.({
      requestId: ctx.requestId,
      actorId: ctx.actorId,
      action,
      result,
      ...(error === undefined ? {} : { error }),
      scenarioGeneration: ctx.scenarioGeneration,
      occurredAt: ctx.now,
    })
  }

  const resolve = (ctx: RequestContext): ServiceResult<AuthenticatedSession> => {
    if (!isGenerationCurrent(ctx.scenarioGeneration, deps.scenario)) {
      audit(ctx, 'session.resolve', 'failed', 'CONTRACT_CHANGED')
      return staleGenerationFailure(ctx)
    }
    const session = resolveSession(ctx, deps.principals)
    if (!session.ok) {
      audit(ctx, 'session.resolve', 'denied', session.error)
    }
    return session
  }

  const handleThrown = (ctx: RequestContext, error: unknown): ServiceFailureResult => {
    if (error instanceof AccessDeniedError) {
      audit(ctx, 'access.denied', 'denied', error.code)
      return denialFailure(ctx, error.code)
    }
    if (error instanceof StaleGenerationError) {
      audit(ctx, 'generation.discard', 'failed', 'CONTRACT_CHANGED')
      return staleGenerationFailure(ctx)
    }
    throw error
  }

  const discardIfStale = (ctx: RequestContext, action: string): ServiceFailureResult | null => {
    if (isGenerationCurrent(ctx.scenarioGeneration, deps.scenario)) {
      return null
    }
    audit(ctx, action, 'failed', 'CONTRACT_CHANGED')
    return staleGenerationFailure(ctx)
  }

  return {
    errors: {
      views: SERVICE_ERROR_VIEW_SPECS,
      view: getErrorViewSpec,
      present: presentServiceError,
    },

    session: {
      resolve,
    },

    queries: {
      async run<T>(
        ctx: RequestContext,
        execute: (session: AuthenticatedSession) => T | Promise<T>,
      ): Promise<ServiceResult<T>> {
        const session = resolve(ctx)
        if (!session.ok) {
          return session
        }
        try {
          const data = await execute(session.data)
          const stale = discardIfStale(ctx, 'query.discard')
          if (stale !== null) {
            return stale
          }
          return success(data, ctx.requestId)
        } catch (error) {
          return handleThrown(ctx, error)
        }
      },
      project: queryVisible,
      page: pageVisible,
    },

    commands: {
      run<T>(
        ctx: RequestContext,
        command: WriteCommand,
        execute: (session: AuthenticatedSession, tx: WriteTransaction) => T | Promise<T>,
      ): Promise<ServiceResult<T>> {
        return queue.run(async (): Promise<ServiceResult<T>> => {
          const session = resolve(ctx)
          if (!session.ok) {
            return session
          }
          const staleBefore = discardIfStale(ctx, 'command.discard')
          if (staleBefore !== null) {
            return staleBefore
          }
          try {
            const currentRevision = command.readCurrentRevision()
            const expectedRevision = command.expectedRevision ?? ctx.expectedRevision
            const revisionCheck = checkExpectedRevision({
              expectedRevision,
              currentRevision,
              requestId: ctx.requestId,
            })
            if (!revisionCheck.ok) {
              audit(ctx, 'command.version_conflict', 'denied', 'VERSION_CONFLICT')
              return revisionCheck
            }
            const tx: WriteTransaction = {
              targetId: command.targetId ?? ctx.targetId,
              expectedRevision,
              currentRevision,
              nextRevision: revisionCheck.data,
              checkpoint: () => assertCurrentGeneration(ctx, deps.scenario),
              commit: async (mutate) => {
                assertCurrentGeneration(ctx, deps.scenario)
                await mutate()
              },
            }
            const data = await execute(session.data, tx)
            const staleAfter = discardIfStale(ctx, 'command.discard')
            if (staleAfter !== null) {
              return staleAfter
            }
            audit(ctx, 'command.commit', 'allowed')
            return success(data, ctx.requestId, tx.nextRevision)
          } catch (error) {
            return handleThrown(ctx, error)
          }
        })
      },
    },

    operations: {
      async invoke<T>(
        operationId: OperationId,
        ctx: RequestContext,
        input?: unknown,
      ): Promise<ServiceResult<T>> {
        const session = resolve(ctx)
        if (!session.ok) {
          return session
        }
        const handler = registry[operationId]
        if (handler === undefined) {
          audit(ctx, operationId, 'failed', 'DEPENDENCY_MISSING')
          return failure('DEPENDENCY_MISSING', '该操作尚未接入当前演示空间', ctx.requestId, {
            nextStep: '请等待对应模块工单接入',
          })
        }
        try {
          const result = await handler(ctx, input as never, session.data)
          const stale = discardIfStale(ctx, `${operationId}.discard`)
          if (stale !== null) {
            return stale
          }
          audit(ctx, operationId, result.ok ? 'allowed' : 'failed', result.ok ? undefined : result.error)
          return result as ServiceResult<T>
        } catch (error) {
          return handleThrown(ctx, error)
        }
      },
      register<TInput, TOutput>(
        operationId: OperationId,
        handler: OperationHandler<TInput, TOutput>,
      ): void {
        registry[operationId] = handler as AnyOperationHandler
      },
      list(domain: ServiceDomain): readonly OperationId[] {
        return DOMAIN_OPERATION_IDS[domain]
      },
    },
  }
}
