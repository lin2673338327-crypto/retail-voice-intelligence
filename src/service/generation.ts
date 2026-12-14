import type { Id } from '../domain'
import type { RequestContext } from './context'
import { failure, type ServiceFailureResult } from './results'

export interface ScenarioReader {
  getGeneration(): number
  getSceneId(): Id
}

export class StaleGenerationError extends Error {
  readonly code = 'CONTRACT_CHANGED' as const

  constructor() {
    super('Scenario generation changed')
    this.name = 'StaleGenerationError'
  }
}

export function isGenerationCurrent(generation: number, scenario: ScenarioReader): boolean {
  return generation === scenario.getGeneration()
}

export function assertCurrentGeneration(ctx: RequestContext, scenario: ScenarioReader): void {
  if (!isGenerationCurrent(ctx.scenarioGeneration, scenario)) {
    throw new StaleGenerationError()
  }
}

export function staleGenerationFailure(ctx: Pick<RequestContext, 'requestId'>): ServiceFailureResult {
  return failure(
    'CONTRACT_CHANGED',
    '演示场景已切换，上一代结果已丢弃，请在新场景中重新操作',
    ctx.requestId,
    { nextStep: '请在新场景中重新操作' },
  )
}
