import type { Id } from '../domain'
import { failure, success, type ServiceResult } from './results'

export interface RevisionCheckInput {
  readonly expectedRevision?: number
  readonly currentRevision: number
  readonly requestId: Id
}

export function checkExpectedRevision(input: RevisionCheckInput): ServiceResult<number> {
  const { expectedRevision, currentRevision, requestId } = input
  if (expectedRevision === undefined || !Number.isInteger(expectedRevision)) {
    return failure('VERSION_CONFLICT', '写操作缺少期望版本，请刷新后重试', requestId, {
      currentRevision,
    })
  }
  if (expectedRevision !== currentRevision) {
    return failure('VERSION_CONFLICT', '内容已被更新，请对比未保存内容后重试', requestId, {
      currentRevision,
    })
  }
  const nextRevision = currentRevision + 1
  return success(nextRevision, requestId, nextRevision)
}
