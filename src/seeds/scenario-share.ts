import type { KnowledgeLibrary, SkillShare } from '../domain/models'
import type { SeedShareData } from './types'

function createLibraries(): KnowledgeLibrary[] {
  return [
    {
      libraryId: 'LIB-FOUNDER',
      ownerUserId: 'U-FOUNDER',
      name: '老板私库',
      delegatedUserIds: ['U-KNOWLEDGE'],
    },
    {
      libraryId: 'LIB-PART-A',
      ownerUserId: 'U-PART-A',
      name: '合伙人A私库',
      delegatedUserIds: [],
    },
    {
      libraryId: 'LIB-PART-B',
      ownerUserId: 'U-PART-B',
      name: '合伙人B私库',
      delegatedUserIds: [],
    },
  ]
}

function createShares(): SkillShare[] {
  return [
    {
      shareId: 'SHARE-V1-A-TO-KNOWLEDGE',
      skillVersionId: 'SKILL-DIRECTOR@1.0.0',
      fromUserId: 'U-PART-A',
      toUserId: 'U-KNOWLEDGE',
      state: 'accepted',
      offeredAt: '2026-12-03T10:00:00+08:00',
      respondedAt: '2026-12-03T11:00:00+08:00',
    },
    {
      shareId: 'SHARE-V2-B-TO-FOUNDER',
      skillVersionId: 'SKILL-DIRECTOR@2.0.0',
      fromUserId: 'U-PART-B',
      toUserId: 'U-FOUNDER',
      state: 'accepted',
      offeredAt: '2026-12-04T09:00:00+08:00',
      respondedAt: '2026-12-04T09:30:00+08:00',
    },
    {
      shareId: 'SHARE-B-DECLINED',
      skillVersionId: 'SKILL-MEETING@1.0.0',
      fromUserId: 'U-PART-B',
      toUserId: 'U-PART-A',
      state: 'declined',
      offeredAt: '2026-12-02T14:00:00+08:00',
      respondedAt: '2026-12-02T15:00:00+08:00',
    },
    {
      shareId: 'SHARE-V1-REVOKED',
      skillVersionId: 'SKILL-DIRECTOR@1.0.0',
      fromUserId: 'U-PART-A',
      toUserId: 'U-FOUNDER',
      state: 'revoked',
      offeredAt: '2026-12-01T10:00:00+08:00',
      respondedAt: '2026-12-01T12:00:00+08:00',
    },
  ]
}

export function createShareScenarioData(): SeedShareData {
  return {
    libraries: createLibraries(),
    shares: createShares(),
    fewShotBlocked: {
      shareId: 'SHARE-B-DECLINED',
      blockedItemId: 'KNOW-B-PRIVATE-FEWSHOT-01',
      requiredLibraryId: 'LIB-PART-B',
      expectedError: 'FORBIDDEN',
      note: '共享包中含 A 无权访问的 B 私库 few-shot，整个调用被阻断。',
    },
    revoke: {
      shareId: 'SHARE-V1-REVOKED',
      expectedState: 'revoked',
      oldSessionNote: '撤销只阻止新的调用；旧会话仍受源权限约束，不扩大权限。',
    },
    notes: [
      'A/B 私库隔离；接受 v1 与接受 v2 是两次独立接受。',
      '共享中包含无权 few-shot 时阻断，不降级泄露。',
      '撤销仅阻新调用，旧会话仍受源权限约束。',
    ],
  }
}
