import type { RequestContext } from './context'
import type { ServiceResult } from './results'
import type { AuthenticatedSession } from './session'

const DEVICE_OPERATION_IDS = [
  'OP-DEV-01',
  'OP-DEV-02',
  'OP-DEV-03',
  'OP-DEV-04',
  'OP-DEV-05',
  'OP-DEV-06',
  'OP-DEV-07',
] as const

const INGESTION_OPERATION_IDS = [
  'OP-ING-01',
  'OP-ING-02',
  'OP-ING-03',
  'OP-ING-04',
  'OP-ING-05',
  'OP-ING-06',
] as const

const EVIDENCE_OPERATION_IDS = [
  'OP-EVD-01',
  'OP-EVD-02',
  'OP-EVD-03',
  'OP-EVD-04',
  'OP-EVD-05',
  'OP-EVD-06',
] as const

const EVENT_OPERATION_IDS = [
  'OP-EVT-01',
  'OP-EVT-02',
  'OP-EVT-03',
  'OP-EVT-04',
  'OP-EVT-05',
  'OP-EVT-06',
  'OP-EVT-07',
] as const

const MEETING_OPERATION_IDS = [
  'OP-MTG-01',
  'OP-MTG-02',
  'OP-MTG-03',
  'OP-MTG-04',
  'OP-MTG-05',
] as const

const TALENT_OPERATION_IDS = ['OP-TAL-01', 'OP-TAL-02', 'OP-TAL-03', 'OP-TAL-04'] as const

const KNOWLEDGE_OPERATION_IDS = [
  'OP-KNW-01',
  'OP-KNW-02',
  'OP-KNW-03',
  'OP-KNW-04',
  'OP-KNW-05',
  'OP-KNW-06',
] as const

const DIRECTOR_OPERATION_IDS = [
  'OP-DIR-01',
  'OP-DIR-02',
  'OP-DIR-03',
  'OP-DIR-04',
  'OP-DIR-05',
  'OP-DIR-06',
] as const

const GOVERNANCE_OPERATION_IDS = [
  'OP-GOV-01',
  'OP-GOV-02',
  'OP-GOV-03',
  'OP-GOV-04',
  'OP-GOV-05',
] as const

const REPORT_OPERATION_IDS = [
  'OP-DAY-01',
  'OP-DAY-02',
  'OP-DAY-03',
  'OP-DAY-04',
  'OP-DAY-05',
  'OP-DAY-06',
  'OP-DAY-07',
  'OP-DAY-08',
  'OP-DAY-09',
  'OP-DAY-10',
] as const

export const DOMAIN_OPERATION_IDS = {
  devices: DEVICE_OPERATION_IDS,
  ingestion: INGESTION_OPERATION_IDS,
  evidence: EVIDENCE_OPERATION_IDS,
  events: EVENT_OPERATION_IDS,
  meetings: MEETING_OPERATION_IDS,
  talent: TALENT_OPERATION_IDS,
  knowledge: KNOWLEDGE_OPERATION_IDS,
  director: DIRECTOR_OPERATION_IDS,
  governance: GOVERNANCE_OPERATION_IDS,
  reports: REPORT_OPERATION_IDS,
} as const

export type ServiceDomain = keyof typeof DOMAIN_OPERATION_IDS

export type OperationId = (typeof DOMAIN_OPERATION_IDS)[ServiceDomain][number]

export const OPERATION_IDS: readonly OperationId[] = Object.values(DOMAIN_OPERATION_IDS).flat()

export type OperationHandler<TInput = unknown, TOutput = unknown> = (
  ctx: RequestContext,
  input: TInput,
  session: AuthenticatedSession,
) => ServiceResult<TOutput> | Promise<ServiceResult<TOutput>>

export type AnyOperationHandler = OperationHandler<never, unknown>

export type OperationRegistry = Partial<Record<OperationId, AnyOperationHandler>>
