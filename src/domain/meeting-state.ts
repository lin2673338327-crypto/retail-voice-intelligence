import type { MeetingState } from './enums'
import type { MeetingRecord, MeetingSlice } from './models'

export interface MeetingStateFacts {
  readonly boundaryConfirmed: boolean
  readonly frameCoverage: number | null
  readonly largestUnexplainedGapSeconds: number | null
  readonly slices: readonly Pick<MeetingSlice, 'state'>[]
}

export type MeetingRecordMutablePatch = Partial<Omit<MeetingRecord, 'meetingId' | 'state'>>

const MIN_FRAME_COVERAGE = 0.95
const MAX_UNEXPLAINED_GAP_SECONDS = 60

export function deriveMeetingState(record: MeetingStateFacts): MeetingState {
  if (record.slices.length === 0) {
    return 'processing'
  }
  if (record.slices.some((slice) => slice.state === 'queued' || slice.state === 'running')) {
    return 'processing'
  }
  const allSlicesSucceeded = record.slices.every((slice) => slice.state === 'succeeded')
  const coverageComplete =
    record.frameCoverage !== null && record.frameCoverage >= MIN_FRAME_COVERAGE
  const gapExplained =
    record.largestUnexplainedGapSeconds !== null &&
    record.largestUnexplainedGapSeconds <= MAX_UNEXPLAINED_GAP_SECONDS
  if (record.boundaryConfirmed && allSlicesSucceeded && coverageComplete && gapExplained) {
    return 'complete'
  }
  return 'partial'
}
