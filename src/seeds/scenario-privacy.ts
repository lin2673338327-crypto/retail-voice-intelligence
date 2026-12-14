import type { PrivacyRequest, Recording } from '../domain/models'
import { CLOCK_PLUS_31_DAYS, CLOCK_PLUS_8_DAYS } from './clock'
import type { SeedPrivacyData } from './types'

function recording(seed: Partial<Recording> & Pick<Recording, 'recordingId'>): Recording {
  return {
    storeId: 'S03',
    pointId: 'PT-S03-LOUNGE-01',
    deviceId: 'S03-LOUNGE-01',
    bindingId: 'BND-S03-LOUNGE-01',
    wakeId: null,
    channel: 'wave_private_asr',
    externalRecordId: null,
    sourceLocation: 'lounge',
    occurredAt: '2026-12-04T05:00:00+08:00',
    businessDate: '2026-12-03',
    ingestedAt: '2026-12-04T05:05:00+08:00',
    durationMs: 240000,
    checksum: `hash-${seed.recordingId}`,
    audioReady: true,
    textReady: true,
    readiness: 'ready',
    consent: 'granted',
    sensitivity: 'L1',
    audioRetention: 'active',
    audioRetentionUntil: '2027-01-04T12:00:00+08:00',
    textRetentionUntil: '2027-03-04T12:00:00+08:00',
    defaultTranscriptId: null,
    chosenTranscriptId: null,
    revision: 1,
    accessPath: 'usb_audio',
    ...seed,
  }
}

function createRequests(): PrivacyRequest[] {
  const base = {
    reviewedBy: null,
    decisionReason: null,
    holdReason: null,
    holdApprovedBy: null,
    reviewDueAt: null,
    createdAt: '2026-12-04T10:00:00+08:00',
    revision: 1,
  }
  return [
    {
      ...base,
      requestId: 'PR-CORRECTION-01',
      requestType: 'correction',
      resourceIds: ['REC-S03-SENSITIVE'],
      state: 'requested',
      reason: '更正敏感原声的文字转写。',
    },
    {
      ...base,
      requestId: 'PR-CONSENT-WITHDRAW-01',
      requestType: 'consent_withdrawal',
      resourceIds: ['VP-S03-EMP-03'],
      state: 'approved',
      reason: '员工离职并撤回声纹同意。',
      reviewedBy: 'U-HRD',
      decisionReason: '已撤回，模板停止匹配。',
    },
    {
      ...base,
      requestId: 'PR-DELETE-01',
      requestType: 'deletion',
      resourceIds: ['REC-S03-ORDINARY'],
      state: 'verifying',
      reason: '请求删除普通原声。',
      reviewedBy: 'U-ADMIN',
    },
    {
      ...base,
      requestId: 'PR-LEGAL-HOLD-01',
      requestType: 'legal_hold_review',
      resourceIds: ['REC-S03-SENSITIVE'],
      state: 'requested',
      reason: '法务保全复核请求。',
      holdReason: '模拟受限：不删除，仅标记受限并进入复核。',
      holdApprovedBy: 'U-COMP-APPROVER',
      reviewDueAt: '2026-12-11T00:00:00+08:00',
    },
  ]
}

export function createPrivacyScenarioData(): SeedPrivacyData {
  return {
    sensitiveRecording: recording({
      recordingId: 'REC-S03-SENSITIVE',
      sensitivity: 'L3-A',
      audioRetentionUntil: '2026-12-12T05:00:00+08:00',
      textRetentionUntil: '2027-01-12T05:00:00+08:00',
    }),
    ordinaryRecording: recording({
      recordingId: 'REC-S03-ORDINARY',
      sourceLocation: 'front_desk',
      pointId: 'PT-S03-FRONT-01',
      deviceId: 'S03-FRONT-01',
      bindingId: 'BND-S03-FRONT-01',
      occurredAt: '2026-12-04T08:00:00+08:00',
      sensitivity: 'L1',
      audioRetentionUntil: '2027-01-04T12:00:00+08:00',
    }),
    resignedProfile: {
      profileId: 'VP-S03-EMP-03',
      employeeId: 'S03-EMP-03',
      storeId: 'S03',
      applicableLocations: ['front_desk'],
      consent: 'withdrawn',
      sampleCount: 12,
      qualityPassed: true,
      active: false,
      templateVersion: 3,
      disabledAt: '2026-12-04T09:00:00+08:00',
      purgeDueAt: '2026-12-11T09:00:00+08:00',
      samplesExpireAt: null,
    },
    requests: createRequests(),
    checkpoints: [
      {
        checkpointId: 'privacy-sensitive-plus-8',
        at: CLOCK_PLUS_8_DAYS,
        expectation: '敏感原声已到期，不可再听；文字仍按各自留存期判断。',
      },
      {
        checkpointId: 'privacy-ordinary-plus-31',
        at: CLOCK_PLUS_31_DAYS,
        expectation: '普通原声到期不可用，且不因推进时钟自动产生新事实。',
      },
      {
        checkpointId: 'privacy-template-purge-plus-7',
        at: '2026-12-11T09:00:00+08:00',
        expectation: '离职声纹模板仅模拟清除，不声称真实存储已删除。',
      },
    ],
    notes: [
      '敏感原声 +8 天不可用；普通原声 +31 天不可用。',
      '离职立即停模板，+7 天模拟清除。',
      '撤回后引用重审；legal_hold 只模拟受限和复核。',
    ],
  }
}
