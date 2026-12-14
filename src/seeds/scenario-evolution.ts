import type { Feedback, RevisionProposal } from '../domain/models'
import type { SeedEvolutionData } from './types'

function createProposals(): RevisionProposal[] {
  return [
    {
      proposalId: 'PROP-DATA-01',
      channel: 'data',
      targetAssetId: 'METRIC-DEF-PROFIT',
      baselineVersion: 'metric-def.v1',
      feedbackIds: ['FB-EVO-01'],
      state: 'testing',
      proposedVersion: 'metric-def.v2',
      reviewerUserId: 'U-RULES',
      reason: '利润口径补齐成本覆盖说明。',
      revision: 2,
    },
    {
      proposalId: 'PROP-KNOWLEDGE-01',
      channel: 'knowledge',
      targetAssetId: 'KNOW-DIRECTOR-PLAYBOOK',
      baselineVersion: 'know.v3',
      feedbackIds: ['FB-EVO-02'],
      state: 'draft',
      proposedVersion: null,
      reviewerUserId: null,
      reason: '董事回答建议补充缺数时的下一步。',
      revision: 1,
    },
    {
      proposalId: 'PROP-SKILL-01',
      channel: 'skill',
      targetAssetId: 'SKILL-DIRECTOR',
      baselineVersion: '1.0.0',
      feedbackIds: ['FB-EVO-03'],
      state: 'testing',
      proposedVersion: '2.0.0',
      reviewerUserId: 'U-HQ-Q',
      reason: '区分事实、假设与建议的输出模板。',
      revision: 3,
    },
    {
      proposalId: 'PROP-VALUES-01',
      channel: 'values',
      targetAssetId: 'VALUE-REDLINE-DIGNITY',
      baselineVersion: 'values.v1',
      feedbackIds: ['FB-EVO-04'],
      state: 'draft',
      proposedVersion: null,
      reviewerUserId: null,
      reason: '红线回归新增贬损顾客反例。',
      revision: 1,
    },
  ]
}

function createDuplicateFeedback(): Feedback[] {
  const base: Omit<Feedback, 'feedbackId'> = {
    sessionId: 'DIR-SESSION-01',
    rating: 'partially_useful',
    channels: ['skill'],
    comment: '合成重复反馈：同一幂等键不应产生两条提案。',
    proposalIds: [],
    idempotencyKey: 'FB-DUP-KEY-01',
    createdBy: 'U-FOUNDER',
    createdAt: '2026-12-04T11:10:00+08:00',
  }
  return [
    { feedbackId: 'FB-EVO-DUP-A', ...base },
    { feedbackId: 'FB-EVO-DUP-B', ...base },
  ]
}

export function createEvolutionScenarioData(): SeedEvolutionData {
  return {
    proposals: createProposals(),
    duplicateFeedback: createDuplicateFeedback(),
    baselineExpired: {
      proposalId: 'PROP-SKILL-01',
      baselineVersion: '1.0.0',
      currentVersion: '2.0.0',
      expectedError: 'VERSION_CONFLICT',
    },
    publishFailure: {
      skillVersionId: 'SKILL-DIRECTOR',
      errorCode: 'VALIDATION_ERROR',
      note: '红线回归失败时发布被拒，版本停在 testing。',
    },
    versions: {
      skillVersionId: 'SKILL-DIRECTOR',
      v1: '1.0.0',
      v2: '2.0.0',
      rollbackFrom: '2.0.0',
      rollbackTo: '1.0.0',
    },
    observationRule: '外部执行开始才启动 30 天观察；原型不自动填外部回执或改善数据。',
    notes: [
      '四通道各有一条待审提案；重复反馈使用同一幂等键，只形成一个提案。',
      '目标基线过期返回 VERSION_CONFLICT；发布失败保留 testing 状态。',
      'v1/v2 与回滚为预置结果，不声称回归已实际运行。',
    ],
  }
}
