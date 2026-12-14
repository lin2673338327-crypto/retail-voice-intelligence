import type {
  AlertState,
  AssetState,
  JobState,
  ProposalState,
  ReportState,
  ReviewState,
  ServiceError,
  TalentReviewState,
} from './enums'

export interface StateTransitionTable<S extends string> {
  readonly initial: S
  readonly transitions: Readonly<Record<S, readonly S[]>>
}

export interface AllowedTransition<S extends string> {
  readonly ok: true
  readonly from: S
  readonly to: S
  readonly nextState: S
}

export interface RejectedTransition<S extends string> {
  readonly ok: false
  readonly error: Extract<ServiceError, 'VALIDATION_ERROR'>
  readonly code: 'ILLEGAL_STATE_TRANSITION'
  readonly from: S
  readonly to: S
  readonly nextState: S
  readonly message: string
}

export type TransitionResult<S extends string> = AllowedTransition<S> | RejectedTransition<S>

export function isTransitionAllowed<S extends string>(
  table: StateTransitionTable<S>,
  from: S,
  to: S,
): boolean {
  return table.transitions[from].includes(to)
}

export function validateTransition<S extends string>(
  table: StateTransitionTable<S>,
  from: S,
  to: S,
): TransitionResult<S> {
  if (isTransitionAllowed(table, from, to)) {
    return { ok: true, from, to, nextState: to }
  }
  return {
    ok: false,
    error: 'VALIDATION_ERROR',
    code: 'ILLEGAL_STATE_TRANSITION',
    from,
    to,
    nextState: from,
    message: `Transition from "${from}" to "${to}" is not allowed`,
  }
}

export const STRUCTURED_EVENT_REVIEW_TRANSITIONS = {
  initial: 'pending',
  transitions: {
    pending: ['in_review'],
    in_review: ['confirmed', 'rejected', 'insufficient_evidence'],
    confirmed: ['reopened'],
    rejected: ['reopened'],
    insufficient_evidence: ['reopened'],
    reopened: ['in_review'],
  },
} as const satisfies StateTransitionTable<ReviewState>

export const INGEST_JOB_TRANSITIONS = {
  initial: 'queued',
  transitions: {
    queued: ['running', 'blocked'],
    running: ['succeeded', 'failed', 'blocked'],
    succeeded: [],
    failed: ['queued'],
    blocked: ['queued'],
  },
} as const satisfies StateTransitionTable<JobState>

export const ALERT_TRANSITIONS = {
  initial: 'open',
  transitions: {
    open: ['acknowledged', 'resolved'],
    acknowledged: ['resolved'],
    resolved: [],
  },
} as const satisfies StateTransitionTable<AlertState>

export const DAILY_REPORT_TRANSITIONS = {
  initial: 'draft',
  transitions: {
    draft: ['awaiting_confirmation'],
    awaiting_confirmation: ['draft', 'ready'],
    ready: ['draft', 'submitting'],
    submitting: ['submitted', 'failed', 'submission_unknown'],
    submitted: [],
    failed: ['draft', 'submitting'],
    submission_unknown: ['submitted', 'failed'],
  },
} as const satisfies StateTransitionTable<ReportState>

export const TALENT_ASSESSMENT_REVIEW_TRANSITIONS = {
  initial: 'draft',
  transitions: {
    draft: ['reviewed', 'needs_reassessment'],
    reviewed: ['reopened', 'needs_reassessment'],
    reopened: ['draft', 'needs_reassessment'],
    needs_reassessment: ['reopened'],
  },
} as const satisfies StateTransitionTable<TalentReviewState>

export const SKILL_VERSION_TRANSITIONS = {
  initial: 'draft',
  transitions: {
    draft: ['testing'],
    testing: ['draft', 'published'],
    published: ['archived'],
    archived: [],
  },
} as const satisfies StateTransitionTable<AssetState>

export const REVISION_PROPOSAL_TRANSITIONS = {
  initial: 'draft',
  transitions: {
    draft: ['testing', 'rejected'],
    testing: ['draft', 'approved', 'rejected'],
    approved: ['testing', 'applied', 'rejected'],
    applied: [],
    rejected: [],
  },
} as const satisfies StateTransitionTable<ProposalState>

export const canTransitionStructuredEventReview = (
  from: ReviewState,
  to: ReviewState,
): boolean => isTransitionAllowed(STRUCTURED_EVENT_REVIEW_TRANSITIONS, from, to)

export const validateStructuredEventReviewTransition = (
  from: ReviewState,
  to: ReviewState,
): TransitionResult<ReviewState> => validateTransition(STRUCTURED_EVENT_REVIEW_TRANSITIONS, from, to)

export const canTransitionIngestJob = (from: JobState, to: JobState): boolean =>
  isTransitionAllowed(INGEST_JOB_TRANSITIONS, from, to)

export const validateIngestJobTransition = (
  from: JobState,
  to: JobState,
): TransitionResult<JobState> => validateTransition(INGEST_JOB_TRANSITIONS, from, to)

export const canTransitionAlert = (from: AlertState, to: AlertState): boolean =>
  isTransitionAllowed(ALERT_TRANSITIONS, from, to)

export const validateAlertTransition = (
  from: AlertState,
  to: AlertState,
): TransitionResult<AlertState> => validateTransition(ALERT_TRANSITIONS, from, to)

export const canTransitionDailyReport = (from: ReportState, to: ReportState): boolean =>
  isTransitionAllowed(DAILY_REPORT_TRANSITIONS, from, to)

export const validateDailyReportTransition = (
  from: ReportState,
  to: ReportState,
): TransitionResult<ReportState> => validateTransition(DAILY_REPORT_TRANSITIONS, from, to)

export const canTransitionTalentAssessmentReview = (
  from: TalentReviewState,
  to: TalentReviewState,
): boolean => isTransitionAllowed(TALENT_ASSESSMENT_REVIEW_TRANSITIONS, from, to)

export const validateTalentAssessmentReviewTransition = (
  from: TalentReviewState,
  to: TalentReviewState,
): TransitionResult<TalentReviewState> =>
  validateTransition(TALENT_ASSESSMENT_REVIEW_TRANSITIONS, from, to)

export const canTransitionSkillVersion = (from: AssetState, to: AssetState): boolean =>
  isTransitionAllowed(SKILL_VERSION_TRANSITIONS, from, to)

export const validateSkillVersionTransition = (
  from: AssetState,
  to: AssetState,
): TransitionResult<AssetState> => validateTransition(SKILL_VERSION_TRANSITIONS, from, to)

export const canTransitionRevisionProposal = (from: ProposalState, to: ProposalState): boolean =>
  isTransitionAllowed(REVISION_PROPOSAL_TRANSITIONS, from, to)

export const validateRevisionProposalTransition = (
  from: ProposalState,
  to: ProposalState,
): TransitionResult<ProposalState> => validateTransition(REVISION_PROPOSAL_TRANSITIONS, from, to)

export const STATE_MACHINE_NAMES = [
  'StructuredEvent',
  'IngestJob',
  'Alert',
  'DailyReport',
  'TalentAssessment',
  'SkillVersion',
  'RevisionProposal',
] as const

export type StateMachineName = (typeof STATE_MACHINE_NAMES)[number]
