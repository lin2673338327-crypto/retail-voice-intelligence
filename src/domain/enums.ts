export const ENUM_VALUES = {
  Sensitivity: ['L1', 'L2', 'L3-A', 'L3-B'],
  ConsentStatus: ['granted', 'unknown', 'denied', 'withdrawn'],
  RetentionState: ['active', 'restricted', 'expired', 'purged'],
  ReviewState: ['pending', 'in_review', 'confirmed', 'rejected', 'insufficient_evidence', 'reopened'],
  JobState: ['queued', 'running', 'succeeded', 'failed', 'blocked'],
  MappingState: ['unmapped', 'ambiguous', 'mapped'],
  ReadinessState: ['pending', 'partial_ready', 'ready', 'blocked'],
  ObservationState: ['healthy', 'failed', 'stale', 'unknown', 'not_supported'],
  VadState: ['speech', 'silent', 'unknown', 'not_supported'],
  AlertState: ['open', 'acknowledged', 'resolved'],
  Channel: ['wave_private_asr', 'bean_feishu_minutes', 'manual_import'],
  Location: ['front_desk', 'lounge', 'meeting_room', 'private_room', 'mobile', 'unassigned'],
  TranscriptSource: ['feishu', 'private_asr', 'manual'],
  StatementOrigin: [
    'customer_direct',
    'employee_retelling',
    'employee_current_handling',
    'unknown',
  ],
  OccurrenceStatus: ['current_observed', 'historical_reported', 'unresolved'],
  SpeakerIdentity: ['confirmed_employee', 'unknown'],
  ExternalReportStatus: ['reported', 'not_reported', 'unknown'],
  MatchStatus: ['matched', 'unmatched', 'ambiguous', 'pending'],
  ChangeType: ['confirmed', 'revised', 'withdrawn', 'merged', 'unmerged'],
  EventCategory: [
    'employee_care',
    'daily_summary',
    'customer_feedback',
    'hygiene_check',
    'dispute',
    'management_huddle',
    'retrospective',
    'personalized_service',
    'replenishment',
    'good_deed',
    'other',
  ],
  MeetingState: ['processing', 'partial', 'complete'],
  MeetingType: ['morning_huddle', 'weekly_ops', 'monthly_review', 'training', 'briefing', 'emergency'],
  TalentDataState: ['insufficient_evidence', 'incomplete', 'complete'],
  TalentReviewState: ['draft', 'reviewed', 'reopened', 'needs_reassessment'],
  Grade: ['A', 'B', 'C', 'D'],
  KnowledgeState: ['pending_review', 'published', 'withdrawn', 'expired'],
  AssetState: ['draft', 'testing', 'published', 'archived'],
  ShareState: ['offered', 'accepted', 'declined', 'revoked'],
  DirectorState: [
    'queued',
    'gathering',
    'analyzing',
    'guardrail',
    'ready',
    'partial',
    'blocked',
    'blocked_security',
    'cancelled',
  ],
  AnswerRating: ['qualified', 'partially_useful', 'unqualified'],
  DecisionIntent: ['undecided', 'adopted', 'declined'],
  ExecutionState: ['unknown', 'planned', 'in_progress', 'completed', 'failed'],
  OutcomeState: ['not_due', 'awaiting_data', 'observed', 'inconclusive'],
  FeedbackChannel: ['data', 'knowledge', 'skill', 'values'],
  ProposalState: ['draft', 'testing', 'approved', 'applied', 'rejected'],
  MetricStatus: ['complete', 'complete_zero', 'missing', 'unknown', 'incomplete', 'conflict'],
  ReportState: [
    'draft',
    'awaiting_confirmation',
    'ready',
    'submitting',
    'submitted',
    'failed',
    'submission_unknown',
  ],
  SubmissionResult: ['accepted', 'rejected', 'unknown', 'not_received'],
  ApprovalState: ['unknown', 'pending', 'approved', 'returned'],
  ReportSection: [
    'overview',
    'business',
    'hygiene',
    'staff_overall',
    'customer_feedback',
    'actions_taken',
    'pending_items',
  ],
  ValueSource: ['evidence_projection', 'metric_snapshot', 'manual'],
  GrantState: ['pending', 'active', 'revoked', 'expired'],
  RequestState: ['requested', 'verifying', 'approved', 'rejected', 'processed'],
  Role: [
    'founder',
    'partner',
    'store_manager',
    'customer_manager',
    'cashier',
    'regional_manager',
    'hq_reviewer',
    'hr',
    'hrd',
    'field_ops',
    'knowledge_ops',
    'sys_admin',
    'scope_approver',
    'rules_reviewer',
    'downstream_service',
    'report_adapter',
  ],
  Capability: [
    'ops.view',
    'ops.write',
    'sop.write',
    'binding.manage',
    'voiceprint.manage',
    'review',
    'evidence.listen',
    'talent.review',
    'talent.evidence',
    'report.edit',
    'report.confirm',
    'report.submit',
    'director.ask',
    'knowledge.write',
    'knowledge.review',
    'skill.publish',
    'values.publish',
    'scope.grant',
    'audit.read',
    'supply.read',
    'receipt.write',
    'export.summary',
    'export.audio',
    'device.view',
    'inspection.run',
    'metadata.append',
  ],
  ServiceError: [
    'FORBIDDEN',
    'NOT_FOUND',
    'VERSION_CONFLICT',
    'VALIDATION_ERROR',
    'INSUFFICIENT_EVIDENCE',
    'DEPENDENCY_MISSING',
    'RESOURCE_EXPIRED',
    'AUTH_EXPIRED',
    'RATE_LIMITED',
    'CONTRACT_CHANGED',
    'SUBMISSION_UNKNOWN',
    'SECURITY_BREACH',
  ],
  DeviceKind: ['fixed_wave', 'wearable_bean'],
  RoleBand: ['manager', 'key_staff', 'other'],
  ConnectionState: ['authorized', 'expired', 'revoked', 'insufficient_scope', 'unknown'],
  ProcessingStage: [
    'discover',
    'download',
    'parse',
    'vad',
    'asr',
    'identity',
    'structure',
    'project',
  ],
  RuleNodeKind: ['condition', 'output'],
  RuleOperator: ['gt', 'gte', 'lt', 'lte', 'eq', 'is_missing'],
  RegressionGroup: ['normal', 'missing', 'redline', 'isolation'],
  PhotoLabel: ['before', 'after', 'context'],
  MetricUnit: ['cents', 'count', 'ratio', 'percentage_points', 'seconds'],
  PrivacyRequestType: ['correction', 'consent_withdrawal', 'deletion', 'legal_hold_review'],
  AuditResult: ['allowed', 'denied', 'failed', 'duplicate'],
  EventTag: ['complaint_candidate', 'service_response', 'staff_emotion', 'historical_reference', 'good_deed'],
  ReportType: ['daily'],
  SourceAccessPath: ['wave_sdk', 'usb_audio', 'feishu_minutes', 'manual_import'],
} as const

export type EnumName = keyof typeof ENUM_VALUES
export type EnumValue<N extends EnumName> = (typeof ENUM_VALUES)[N][number]

export type Sensitivity = EnumValue<'Sensitivity'>
export type ConsentStatus = EnumValue<'ConsentStatus'>
export type RetentionState = EnumValue<'RetentionState'>
export type ReviewState = EnumValue<'ReviewState'>
export type JobState = EnumValue<'JobState'>
export type MappingState = EnumValue<'MappingState'>
export type ReadinessState = EnumValue<'ReadinessState'>
export type ObservationState = EnumValue<'ObservationState'>
export type VadState = EnumValue<'VadState'>
export type AlertState = EnumValue<'AlertState'>
export type Channel = EnumValue<'Channel'>
export type Location = EnumValue<'Location'>
export type TranscriptSource = EnumValue<'TranscriptSource'>
export type StatementOrigin = EnumValue<'StatementOrigin'>
export type OccurrenceStatus = EnumValue<'OccurrenceStatus'>
export type SpeakerIdentity = EnumValue<'SpeakerIdentity'>
export type ExternalReportStatus = EnumValue<'ExternalReportStatus'>
export type MatchStatus = EnumValue<'MatchStatus'>
export type ChangeType = EnumValue<'ChangeType'>
export type EventCategory = EnumValue<'EventCategory'>
export type MeetingState = EnumValue<'MeetingState'>
export type MeetingType = EnumValue<'MeetingType'>
export type TalentDataState = EnumValue<'TalentDataState'>
export type TalentReviewState = EnumValue<'TalentReviewState'>
export type Grade = EnumValue<'Grade'>
export type KnowledgeState = EnumValue<'KnowledgeState'>
export type AssetState = EnumValue<'AssetState'>
export type ShareState = EnumValue<'ShareState'>
export type DirectorState = EnumValue<'DirectorState'>
export type AnswerRating = EnumValue<'AnswerRating'>
export type DecisionIntent = EnumValue<'DecisionIntent'>
export type ExecutionState = EnumValue<'ExecutionState'>
export type OutcomeState = EnumValue<'OutcomeState'>
export type FeedbackChannel = EnumValue<'FeedbackChannel'>
export type ProposalState = EnumValue<'ProposalState'>
export type MetricStatus = EnumValue<'MetricStatus'>
export type ReportState = EnumValue<'ReportState'>
export type SubmissionResult = EnumValue<'SubmissionResult'>
export type ApprovalState = EnumValue<'ApprovalState'>
export type ReportSection = EnumValue<'ReportSection'>
export type ValueSource = EnumValue<'ValueSource'>
export type GrantState = EnumValue<'GrantState'>
export type RequestState = EnumValue<'RequestState'>
export type Role = EnumValue<'Role'>
export type Capability = EnumValue<'Capability'>
export type ServiceError = EnumValue<'ServiceError'>
export type DeviceKind = EnumValue<'DeviceKind'>
export type RoleBand = EnumValue<'RoleBand'>
export type ConnectionState = EnumValue<'ConnectionState'>
export type ProcessingStage = EnumValue<'ProcessingStage'>
export type RuleNodeKind = EnumValue<'RuleNodeKind'>
export type RuleOperator = EnumValue<'RuleOperator'>
export type RegressionGroup = EnumValue<'RegressionGroup'>
export type PhotoLabel = EnumValue<'PhotoLabel'>
export type MetricUnit = EnumValue<'MetricUnit'>
export type PrivacyRequestType = EnumValue<'PrivacyRequestType'>
export type AuditResult = EnumValue<'AuditResult'>
export type EventTag = EnumValue<'EventTag'>
export type ReportType = EnumValue<'ReportType'>
export type SourceAccessPath = EnumValue<'SourceAccessPath'>
