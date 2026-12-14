import type { DateTime, Id } from '../domain'

export interface RequestContext {
  readonly actorId: Id
  readonly now: DateTime
  readonly requestId: Id
  readonly scenarioGeneration: number
  readonly sceneId: Id
  readonly targetId?: Id
  readonly expectedRevision?: number
}
