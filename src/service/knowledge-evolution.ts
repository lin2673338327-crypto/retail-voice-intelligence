import type {
  AssetState,
  Capability,
  FeedbackChannel,
  Id,
  KnowledgeLibrary,
  ProposalState,
} from '../domain'
import {
  canTransitionRevisionProposal,
  REVISION_PROPOSAL_TRANSITIONS,
  SKILL_VERSION_TRANSITIONS,
} from '../domain'
import type { SeedEvolutionData, SeedShareData } from '../seeds'
import { createEvolutionScenarioData } from '../seeds/scenario-evolution'
import { createShareScenarioData } from '../seeds/scenario-share'
import { demoAppService, useDemoStore } from '../stores/useDemoStore'
import type { RequestContext } from './context'
import {
  DIRECTOR_METRIC_DEFINITION_VERSION,
  DIRECTOR_SKILL_VERSION,
  DIRECTOR_VALUE_RULE_VERSION,
} from './director'
import { failure, success, type ServiceResult } from './results'
import type { AuthenticatedSession } from './session'

// ---------------------------------------------------------------------------
// 标签与固定文案
// ---------------------------------------------------------------------------

export const ASSET_STATE_LABELS: Readonly<Record<AssetState, string>> = {
  draft: '草稿',
  testing: '试跑',
  published: '已发布',
  archived: '已归档',
}

export const PROPOSAL_STATE_LABELS: Readonly<Record<ProposalState, string>> = {
  draft: '草稿',
  testing: '试跑',
  approved: '已批准',
  applied: '已应用',
  rejected: '已驳回',
}

export const FEEDBACK_CHANNEL_LABELS: Readonly<Record<FeedbackChannel, string>> = {
  data: '数据',
  knowledge: '知识',
  skill: '方法',
  values: '价值观',
}

export const SHARE_STATE_LABELS: Readonly<Record<string, string>> = {
  offered: '已发出',
  accepted: '已接受',
  declined: '已拒绝',
  revoked: '已撤销',
}

const USER_LABELS: Readonly<Record<string, string>> = {
  'U-FOUNDER': '老板',
  'U-PART-A': '合伙人A',
  'U-PART-B': '合伙人B',
  'U-KNOWLEDGE': '委派知识运营',
  'U-RULES': '专项规则审核',
  'U-HQ-Q': '总部质量专项',
  'U-HQ-T': '总部人才专项',
}

const TARGET_LABELS: Readonly<Record<string, string>> = {
  'METRIC-DEF-PROFIT': '利润口径定义',
  'KNOW-DIRECTOR-PLAYBOOK': '董事回答知识条目',
  'SKILL-DIRECTOR': '董事方法 Skill',
  'VALUE-REDLINE-DIGNITY': '不贬损顾客硬红线',
}

export const CHANNEL_OWNER_ROLES: Readonly<Record<FeedbackChannel, string>> = {
  data: '规则审核',
  knowledge: '知识运营',
  skill: '方法所有者',
  values: '专项规则审核 + 知识复核',
}

const CHANNEL_DESCRIPTIONS: Readonly<Record<FeedbackChannel, string>> = {
  data: '指标口径、覆盖与来源版本；反馈只生成提案，不改正式指标。',
  knowledge: 'SOP、方法说明与经验条目；发布后新检索才使用。',
  skill: '规则节点、阈值与输出模板；试跑与正式同规则。',
  values: '四条硬红线与允许例外；硬红线发布需双签。',
}

// 发布能力：数据/知识走知识复核，方法走 skill.publish，价值观走 values.publish。
const CHANNEL_PRIMARY_CAPABILITY: Readonly<Record<FeedbackChannel, Capability>> = {
  data: 'knowledge.review',
  knowledge: 'knowledge.review',
  skill: 'skill.publish',
  values: 'values.publish',
}

const HARD_REDLINE_SECOND_SIGN_CAPABILITY: Capability = 'knowledge.review'
const KNOWLEDGE_ACCESS_CAPABILITIES: readonly Capability[] = ['knowledge.write', 'knowledge.review']
const EVOLUTION_VIEW_CAPABILITIES: readonly Capability[] = [
  'director.ask',
  'knowledge.review',
  'skill.publish',
  'values.publish',
]

export const EVOLUTION_EXTENSION_SLOT_ID = 'DIRECTOR-EXT-16'

const CANONICAL_PROPOSAL_FLOW: readonly ProposalState[] = [
  'draft',
  'testing',
  'approved',
  'applied',
]

const ASSET_STATES: readonly AssetState[] = ['draft', 'testing', 'published', 'archived']

const PROPOSAL_STATES: readonly ProposalState[] = [
  'draft',
  'testing',
  'approved',
  'applied',
  'rejected',
]

// ---------------------------------------------------------------------------
// 方法与知识：视图类型
// ---------------------------------------------------------------------------

export type KnowledgeMethodId =
  | 'profit_decline'
  | 'complaint_sentiment_link'
  | 'meeting_talent_quality'

export type KnowledgeGapReasonKind =
  | 'uncollected'
  | 'pending_review'
  | 'no_permission'
  | 'synthetic_unavailable'

export interface KnowledgeMethodView {
  readonly methodId: KnowledgeMethodId
  readonly name: string
  readonly purpose: string
  readonly frozen: boolean
  readonly statusNote: string
  readonly requiredMetrics: readonly string[]
  readonly optionalMetrics: readonly string[]
  readonly output: readonly string[]
  readonly limitations: readonly string[]
  readonly applicableQuestions: readonly string[]
}

export interface AssetStateNodeView {
  readonly state: AssetState
  readonly label: string
  readonly description: string
}

export interface AssetTransitionView {
  readonly from: AssetState
  readonly to: AssetState
  readonly label: string
}

export interface SkillPresetCardView {
  readonly cardId: 'publish' | 'archive' | 'gray'
  readonly title: string
  readonly outcomeLabel: string
  readonly stateBefore: AssetState
  readonly stateAfterLabel: string
  readonly beforeText: string
  readonly afterText: string
  readonly explanation: string
  readonly ownerRole: string
  readonly caveat: string
}

export interface SkillVersionPanelView {
  readonly skillId: string
  readonly skillName: string
  readonly current: {
    readonly version: string
    readonly state: AssetState
    readonly stateLabel: string
  }
  readonly candidate: {
    readonly version: string
    readonly state: AssetState
    readonly stateLabel: string
    readonly reason: string
  }
  readonly states: readonly AssetStateNodeView[]
  readonly transitions: readonly AssetTransitionView[]
  readonly cards: readonly SkillPresetCardView[]
}

export interface VersionSideView {
  readonly version: string
  readonly title: string
  readonly state: AssetState
  readonly stateLabel: string
  readonly sections: readonly string[]
  readonly notes: readonly string[]
}

export interface VersionDiffView {
  readonly aspect: string
  readonly v1: string
  readonly v2: string
}

export interface VersionComparisonView {
  readonly assetLabel: string
  readonly v1: VersionSideView
  readonly v2: VersionSideView
  readonly diff: readonly VersionDiffView[]
  readonly preset: true
  readonly caveat: string
}

export interface UnpublishableReasonView {
  readonly reasonId:
    | 'missing_source'
    | 'regression_failed'
    | 'baseline_expired'
    | 'private_library_content'
  readonly title: string
  readonly missing: string
  readonly reason: string
  readonly reasonKind: KnowledgeGapReasonKind
  readonly owner: string
  readonly workaround: string
  readonly gate: string
}

export interface KnowledgeLibraryView {
  readonly libraryId: Id
  readonly name: string
  readonly ownerLabel: string
  readonly delegatedLabels: readonly string[]
  readonly visibleToActor: boolean
  readonly visibilityLabel: string
  readonly note: string
}

export interface SharedSkillVersionView {
  readonly shareId: Id
  readonly skillVersionId: string
  readonly fromLabel: string
  readonly toLabel: string
  readonly state: string
  readonly stateLabel: string
  readonly requiresSeparateAcceptance: boolean
  readonly note: string
}

export interface ShareRuleView {
  readonly ruleId: string
  readonly title: string
  readonly detail: string
}

export interface SharingBoundaryView {
  readonly libraries: readonly KnowledgeLibraryView[]
  readonly shares: readonly SharedSkillVersionView[]
  readonly rules: readonly ShareRuleView[]
  readonly revokeNote: string
  readonly fewShotNote: string
  readonly v1AcceptedDoesNotAcceptV2: true
}

export interface ReferenceRelationView {
  readonly relationId: string
  readonly fromLabel: string
  readonly toLabel: string
  readonly kindLabel: string
  readonly version: string
  readonly visibility: 'visible' | 'denied'
  readonly visibilityLabel: string
  readonly note: string
}

export interface KnowledgePermissionView {
  readonly canWrite: boolean
  readonly canReview: boolean
  readonly canPublishSkill: boolean
  readonly canPublishValues: boolean
  readonly canSecondSign: boolean
  readonly canViewDirector: boolean
  readonly blockedReferenceIds: readonly string[]
  readonly summary: string
}

export interface DirectorLinkView {
  readonly path: string
  readonly pageId: string
  readonly title: string
  readonly redlineVersion: string
  readonly skillVersion: string
  readonly metricVersion: string
  readonly extensionSlotId: string
  readonly note: string
}

export interface KnowledgeProjection {
  readonly methods: readonly KnowledgeMethodView[]
  readonly skillVersion: SkillVersionPanelView
  readonly versionComparison: VersionComparisonView
  readonly unpublishableReasons: readonly UnpublishableReasonView[]
  readonly sharing: SharingBoundaryView
  readonly references: readonly ReferenceRelationView[]
  readonly permission: KnowledgePermissionView
  readonly directorLink: DirectorLinkView
  readonly observationRule: string
  readonly notes: readonly string[]
}

// ---------------------------------------------------------------------------
// 演进面板：视图类型
// ---------------------------------------------------------------------------

export interface ProposalStateNodeView {
  readonly state: ProposalState
  readonly label: string
  readonly status: 'done' | 'current' | 'upcoming'
}

export interface ProposalTransitionView {
  readonly from: ProposalState
  readonly to: ProposalState
  readonly label: string
}

export interface ProposalStateMachineView {
  readonly states: readonly {
    readonly state: ProposalState
    readonly label: string
    readonly description: string
  }[]
  readonly transitions: readonly ProposalTransitionView[]
  readonly canonicalFlow: readonly { readonly state: ProposalState; readonly label: string }[]
}

export interface PublishCheckView {
  readonly requiredCapabilities: readonly Capability[]
  readonly missingCapabilities: readonly Capability[]
  readonly requiresSecondSign: boolean
  readonly secondSignCapability: Capability | null
  readonly canApply: boolean
  readonly reason: string
}

export interface EvolutionProposalView {
  readonly proposalId: Id
  readonly channel: FeedbackChannel
  readonly channelLabel: string
  readonly targetAssetId: Id
  readonly targetLabel: string
  readonly baselineVersion: string
  readonly proposedVersion: string | null
  readonly state: ProposalState
  readonly stateLabel: string
  readonly reason: string
  readonly feedbackIds: readonly Id[]
  readonly reviewerLabel: string
  readonly revision: number
  readonly isPrimary: boolean
  readonly requiresRebase: boolean
  readonly flow: readonly ProposalStateNodeView[]
  readonly publish: PublishCheckView
}

export interface EvolutionChannelView {
  readonly channel: FeedbackChannel
  readonly label: string
  readonly subtitle: string
  readonly ownerRole: string
  readonly publishCapability: Capability
  readonly proposalIds: readonly Id[]
  readonly pendingCount: number
  readonly description: string
}

export interface ProposalGroupView {
  readonly key: string
  readonly targetAssetId: Id
  readonly targetLabel: string
  readonly baselineVersion: string
  readonly proposalIds: readonly Id[]
  readonly primaryProposalId: Id
  readonly mergedCount: number
}

export interface DuplicateFeedbackView {
  readonly idempotencyKey: string
  readonly receivedFeedbackIds: readonly Id[]
  readonly receivedCount: number
  readonly uniqueKeyCount: number
  readonly mergedProposalCount: number
  readonly dedupedCount: number
  readonly note: string
}

export interface BaselineExpiredView {
  readonly proposalId: Id
  readonly baselineVersion: string
  readonly currentVersion: string
  readonly expectedError: string
  readonly backToState: ProposalState
  readonly requiresRebase: boolean
  readonly transitionVerified: boolean
  readonly label: string
  readonly steps: readonly string[]
}

export interface ApplyFailureView {
  readonly skillVersionId: Id
  readonly errorCode: string
  readonly note: string
  readonly officialVersion: string
  readonly failedState: ProposalState
  readonly officialVersionUnchanged: boolean
  readonly explanation: string
}

export interface DualSignView {
  readonly hardRedlineProposalId: Id
  readonly rule: string
  readonly requiredCapabilities: readonly Capability[]
  readonly canPublish: boolean
  readonly canSecondSign: boolean
  readonly canApply: boolean
  readonly identityNote: string
}

export interface RollbackView {
  readonly currentPointer: string
  readonly rollbackTarget: string
  readonly rollbackFrom: string
  readonly rollbackTo: string
  readonly oldAnswersKeepVersion: string
  readonly note: string
}

export interface VersionUsageView {
  readonly publishedVersion: string
  readonly candidateVersion: string
  readonly candidateState: AssetState
  readonly newCallsUse: string
  readonly oldSessionsUse: string
  readonly note: string
}

export interface EvolutionProjection {
  readonly proposals: readonly EvolutionProposalView[]
  readonly channels: readonly EvolutionChannelView[]
  readonly groups: readonly ProposalGroupView[]
  readonly stateMachine: ProposalStateMachineView
  readonly duplicates: DuplicateFeedbackView
  readonly baselineExpired: BaselineExpiredView
  readonly applyFailure: ApplyFailureView
  readonly dualSign: DualSignView
  readonly rollback: RollbackView
  readonly versionUsage: VersionUsageView
  readonly directorLink: DirectorLinkView
  readonly extensionSlotId: string
  readonly observationRule: string
  readonly notes: readonly string[]
}

// ---------------------------------------------------------------------------
// 种子方法（静态预置母版）
// ---------------------------------------------------------------------------

const KNOWLEDGE_METHODS: readonly KnowledgeMethodView[] = [
  {
    methodId: 'profit_decline',
    name: '单店利润下滑归因',
    purpose: '用同一口径的多期经营指标，区分收入与成本变化，再给出调查计划或条件性建议。',
    frozen: true,
    statusNote: '已冻结母版 · 初始待校准 · 预置已审核版本只标合成审核',
    requiredMetrics: [
      '至少两期同口径收入（revenue）',
      '费用／成本（total_expense 或 cost）',
      '利润（profit）',
      '每期覆盖与口径版本（metric-def）',
    ],
    optionalMetrics: ['净利润率（由利润 ÷ 收入派生）', '个人满意度（仅作参考，不混用）'],
    output: [
      '事实：两期指标、单位、覆盖与口径版本',
      '缺口：缺成本或缺前期时列出调查计划',
      '假设：收入与成本变化分别列出，标“可能相关、未验证因果”',
    ],
    limitations: [
      '缺成本或缺上一期时不断言根因、不预估影响金额。',
      '收入为 0 时利润率显示为未提供，不按 0 处理。',
      '覆盖不足时结论需在补齐后复核。',
    ],
    applicableQuestions: ['某店这个月利润为什么下滑？', '缺成本时还能看出什么？'],
  },
  {
    methodId: 'complaint_sentiment_link',
    name: '客诉与群体情绪联动',
    purpose: '把下游有效投诉率与审核通过的群体议题放在同一期间和覆盖内对照，避免用少样本推断员工幸福分。',
    frozen: true,
    statusNote: '已冻结母版 · 初始待校准 · 群体议题须先过去识别审核',
    requiredMetrics: [
      '下游有效投诉率（validComplaintRate）',
      '审核通过的群体议题（LoungeObservation）',
      '一致的期间与覆盖',
      '样本门槛：至少 3 个独立片段、覆盖 2 个业务日',
    ],
    optionalMetrics: ['个人满意度（只作辅助，不替代群体口径）'],
    output: ['事实：投诉率与议题比例、分子分母、未知量', '缺口：样本不足或议题未审核时明确不给百分比'],
    limitations: [
      '同一录音切三段不算三个独立样本。',
      '少样本不计算员工幸福分，不给百分比。',
      '关联只写“可能相关、未验证因果”。',
    ],
    applicableQuestions: ['客诉上升和休息室情绪有关吗？', '为什么这里显示样本不足？'],
  },
  {
    methodId: 'meeting_talent_quality',
    name: '会议质量与干部线索',
    purpose: '普通授权只分析会议经营信号；个人评级与干部结论必须另走人才专项。',
    frozen: true,
    statusNote: '已冻结母版 · 普通授权只到会议经营信号 · 干部结论须 talent.review',
    requiredMetrics: [
      '会议覆盖（frameCoverage）与最大未解释缺口',
      '有效发言秒数（effectiveSpeechSeconds）',
      '主持占比（hostShare）与有效轮次（validTurns）',
      '规则版本与锚点版本',
    ],
    optionalMetrics: ['可执行的议题与责任角色', '会议后的经营指标（只作关联，不作个人结论）'],
    output: ['事实：会议覆盖、发言结构与质量信号', '缺口：覆盖不足、边界未确认时只给处理建议'],
    limitations: [
      '无 talent.review 或跨范围时，不输出个人等级或干部结论。',
      '会议音视频缺失时不推断讨论内容。',
      '普通授权只分析会议经营信号。',
    ],
    applicableQuestions: ['这周例会的质量怎么样？', '能不能看出谁是干部苗子？（需人才专项）'],
  },
]

const UNPUBLISHABLE_REASONS: readonly UnpublishableReasonView[] = [
  {
    reasonId: 'missing_source',
    title: '缺来源或归属',
    missing: '知识条目的 sourceRef、来源范围与所属库。',
    reason: '缺失来源就无法追溯观点出处，也不能确认该库的审核权限。',
    reasonKind: 'uncollected',
    owner: '知识运营补录来源与归属，来源库所有者复核。',
    workaround: '补齐来源后重新提交审核；演示中保留为待审核，不伪造出处。',
    gate: '标题 1～100 字；观点内容、sourceRef、归属均必填。',
  },
  {
    reasonId: 'regression_failed',
    title: '回归用例失败',
    missing: '四组用例（正常／缺数／红线／隔离）全部通过的结果。',
    reason: '任一用例失败都说明新版本可能改变既有行为，不能进入发布。',
    reasonKind: 'pending_review',
    owner: '方法所有者修复规则，规则审核复核。',
    workaround: '修复后重新试跑；预置的通过状态不能代替真实回归结果。',
    gate: '任一失败用例存在时，发布入口保持不可用。',
  },
  {
    reasonId: 'baseline_expired',
    title: '基线过期',
    missing: '与当前正式基线一致的四组复测结果。',
    reason: '提案基于旧基线时，直接发布会把旧结论带到新口径上。',
    reasonKind: 'uncollected',
    owner: '方法所有者按新基线 rebase 并复测，审核者复核。',
    workaround: '回到试跑并标“需 rebase 复测”；换基线不是只改一个版本号。',
    gate: '基线过期返回 VERSION_CONFLICT，禁止应用。',
  },
  {
    reasonId: 'private_library_content',
    title: '含私库正文',
    missing: '可共享的脱敏内容或已清理的引用。',
    reason: '共享包若含接收方无权访问的私库原文或敏感 few-shot，会扩大权限。',
    reasonKind: 'no_permission',
    owner: '来源库所有者清理共享内容，接收方复核可见范围。',
    workaround: '删除无权引用后重新发起共享；不降级泄露、不把链接当脱敏。',
    gate: '依赖无权素材时整个调用阻断，不发布。',
  },
]

// ---------------------------------------------------------------------------
// 种子读取与会话
// ---------------------------------------------------------------------------

function readEvolutionData(): SeedEvolutionData {
  const state = useDemoStore.getState()
  return state.seed.scenarioId === 'SCN-EVOLUTION'
    ? (state.seed.scenarioData as SeedEvolutionData)
    : createEvolutionScenarioData()
}

function readShareData(): SeedShareData {
  const state = useDemoStore.getState()
  return state.seed.scenarioId === 'SCN-SHARE'
    ? (state.seed.scenarioData as SeedShareData)
    : createShareScenarioData()
}

function userLabel(userId: Id): string {
  return USER_LABELS[userId] ?? userId
}

function targetLabel(assetId: Id): string {
  return TARGET_LABELS[assetId] ?? assetId
}

function hasAnyCapability(session: AuthenticatedSession, capabilities: readonly Capability[]): boolean {
  return capabilities.some((capability) => session.capabilities.includes(capability))
}

function isLibraryVisible(session: AuthenticatedSession, library: KnowledgeLibrary): boolean {
  return (
    library.ownerUserId === session.actorId ||
    library.delegatedUserIds.includes(session.actorId) ||
    session.principal.libraryIds.includes(library.libraryId)
  )
}

// ---------------------------------------------------------------------------
// 方法与知识投影
// ---------------------------------------------------------------------------

function buildSkillTransitions(): readonly AssetTransitionView[] {
  const entries = Object.entries(SKILL_VERSION_TRANSITIONS.transitions) as readonly [
    AssetState,
    readonly AssetState[],
  ][]
  return entries.flatMap(([from, targets]) =>
    targets.map((to) => ({
      from,
      to,
      label: `${ASSET_STATE_LABELS[from]} → ${ASSET_STATE_LABELS[to]}`,
    })),
  )
}

function buildSkillVersionPanel(data: SeedEvolutionData): SkillVersionPanelView {
  const versionState = data.proposals.find((proposal) => proposal.channel === 'skill')
  const candidateVersion = data.versions.v2
  const candidateState: AssetState = 'testing'

  return {
    skillId: data.versions.skillVersionId,
    skillName: '董事方法 Skill（SKILL-DIRECTOR）',
    current: {
      version: data.versions.v1,
      state: 'published',
      stateLabel: ASSET_STATE_LABELS.published,
    },
    candidate: {
      version: candidateVersion,
      state: candidateState,
      stateLabel: ASSET_STATE_LABELS[candidateState],
      reason: versionState?.reason ?? '区分事实、假设与建议的输出模板。',
    },
    states: ASSET_STATES.map((state) => ({
      state,
      label: ASSET_STATE_LABELS[state],
      description:
        state === 'draft'
          ? '从已发布版建草稿，不直接改正式版。'
          : state === 'testing'
            ? '按同一规则试跑；未进入正式调用。'
            : state === 'published'
              ? '发布后只影响新调用。'
              : '停用后不再进入新调用，旧会话保持生成时版本。',
    })),
    transitions: buildSkillTransitions(),
    cards: [
      {
        cardId: 'publish',
        title: '发布预置结果',
        outcomeLabel: '预置：进入已发布',
        stateBefore: 'testing',
        stateAfterLabel: ASSET_STATE_LABELS.published,
        beforeText: '候选 2.0.0 停在试跑；正式调用仍使用 1.0.0。',
        afterText: '发布后，新调用使用 2.0.0；旧会话仍保留 1.0.0。',
        explanation: '这张卡说明发布只切换新调用的指针，不重写历史回答。',
        ownerRole: '方法所有者提交，具备 skill.publish 的身份发布。',
        caveat: '预置结果，真实回归不在本期原型执行。',
      },
      {
        cardId: 'archive',
        title: '停用预置结果',
        outcomeLabel: '预置：进入已归档',
        stateBefore: 'published',
        stateAfterLabel: ASSET_STATE_LABELS.archived,
        beforeText: '1.0.0 已发布，仍有旧会话在读取。',
        afterText: '停用后新调用不再使用该版本；旧会话按源权限继续，不改写历史。',
        explanation: '停用是停止新调用，不是删除历史证据。',
        ownerRole: '方法所有者申请，发布权限身份确认。',
        caveat: '预置结果，页面不实际改变任何版本状态。',
      },
      {
        cardId: 'gray',
        title: '灰度预置结果',
        outcomeLabel: '预置：小流量验证',
        stateBefore: 'testing',
        stateAfterLabel: '灰度 10% 新调用',
        beforeText: '正式调用 100% 使用 1.0.0。',
        afterText: '灰度 10% 新调用使用 2.0.0，其余仍用 1.0.0；异常时回退指针。',
        explanation: '灰度用于观察失败率，不改变正式基线，也不把预置当真实分流。',
        ownerRole: '方法所有者观察，规则审核复核。',
        caveat: '预置的分流比例，本期不发生真实流量分配。',
      },
    ],
  }
}

function buildVersionComparison(): VersionComparisonView {
  return {
    assetLabel: '董事方法 Skill · SKILL-DIRECTOR',
    v1: {
      version: '1.0.0',
      title: 'v1 · 事实与建议两段式',
      state: 'published',
      stateLabel: ASSET_STATE_LABELS.published,
      sections: ['事实：指标、覆盖与来源版本', '建议：条件性建议与责任角色'],
      notes: ['缺少独立的假设与风险段落。', '缺数时只给统一提示。'],
    },
    v2: {
      version: '2.0.0',
      title: 'v2 · 事实 / 假设 / 建议 / 风险四段式',
      state: 'testing',
      stateLabel: ASSET_STATE_LABELS.testing,
      sections: [
        '事实：指标、覆盖与来源版本',
        '待验证假设：标“可能相关、未验证因果”',
        '条件性建议：每条带责任角色',
        '风险与缺数分支：缺成本只出调查计划',
      ],
      notes: ['输出结构更清晰，但不改变口径与红线。', '缺数分支不编造金额或比例。'],
    },
    diff: [
      { aspect: '输出结构', v1: '事实、建议', v2: '事实、假设、建议、风险' },
      { aspect: '缺数处理', v1: '统一提示', v2: '缺成本只出调查计划' },
      { aspect: '建议责任', v1: '建议可能无负责人', v2: '每条建议绑定责任角色' },
      { aspect: '红线版本', v1: DIRECTOR_VALUE_RULE_VERSION, v2: `${DIRECTOR_VALUE_RULE_VERSION}（不变）` },
    ],
    preset: true,
    caveat: 'v1 → v2 为预置对比，用来说明版本演进机制；未执行真实回归。',
  }
}

function buildLibraryViews(
  session: AuthenticatedSession,
  libraries: readonly KnowledgeLibrary[],
): KnowledgeLibraryView[] {
  return libraries.map((library) => {
    const visible = isLibraryVisible(session, library)
    return {
      libraryId: library.libraryId,
      name: library.name,
      ownerLabel: userLabel(library.ownerUserId),
      delegatedLabels: library.delegatedUserIds.map(userLabel),
      visibleToActor: visible,
      visibilityLabel: visible ? '当前身份可见' : '当前身份不可见',
      note: visible
        ? '仅本人或被委派身份可读；管理员不默认读库。'
        : '私库隔离：未获委派的身份看不到条目名称、数量或正文。',
    }
  })
}

function buildShares(data: SeedShareData): SharedSkillVersionView[] {
  return data.shares.map((share) => ({
    shareId: share.shareId,
    skillVersionId: share.skillVersionId,
    fromLabel: userLabel(share.fromUserId),
    toLabel: userLabel(share.toUserId),
    state: share.state,
    stateLabel: SHARE_STATE_LABELS[share.state] ?? share.state,
    requiresSeparateAcceptance: true,
    note:
      share.state === 'accepted'
        ? '接受的是该具体版本；升级到新版本需接收方另行确认。'
        : share.state === 'revoked'
          ? '撤销只阻止新的调用；旧会话仍受源权限约束。'
          : '接收方可接受或拒绝该版本；不自动接受后续版本。',
  }))
}

function buildReferences(
  session: AuthenticatedSession,
  data: SeedShareData,
): ReferenceRelationView[] {
  const privateLibrary = data.libraries.find((library) => library.libraryId === 'LIB-PART-B')
  const privateVisible = privateLibrary !== undefined && isLibraryVisible(session, privateLibrary)
  const talentVisible = session.capabilities.includes('talent.review')

  return [
    {
      relationId: 'REF-METHOD-PROFIT',
      fromLabel: '单店利润下滑归因',
      toLabel: '收入 / 费用 / 利润指标',
      kindLabel: '指标依赖',
      version: DIRECTOR_METRIC_DEFINITION_VERSION,
      visibility: 'visible',
      visibilityLabel: '可引用',
      note: '只读授权范围内的语义层指标，不读原始录音或转写正文。',
    },
    {
      relationId: 'REF-SKILL-METRIC',
      fromLabel: 'SKILL-DIRECTOR@2.0.0',
      toLabel: '利润口径 metric-def.v2',
      kindLabel: '方法 → 口径',
      version: 'metric-def.v2',
      visibility: 'visible',
      visibilityLabel: '可引用',
      note: '基线过期时返回 VERSION_CONFLICT，需按新口径 rebase 复测。',
    },
    {
      relationId: 'REF-SKILL-VALUES',
      fromLabel: 'SKILL-DIRECTOR@2.0.0',
      toLabel: '四条硬红线',
      kindLabel: '方法 → 红线',
      version: DIRECTOR_VALUE_RULE_VERSION,
      visibility: 'visible',
      visibilityLabel: '可引用',
      note: '红线为硬边界；软偏好只影响排序，不能放宽红线。',
    },
    {
      relationId: 'REF-KNOW-PRIVATE',
      fromLabel: '董事回答知识条目',
      toLabel: '合伙人B私库 few-shot 原文',
      kindLabel: '知识 → 私库',
      version: 'LIB-PART-B',
      visibility: privateVisible ? 'visible' : 'denied',
      visibilityLabel: privateVisible ? '可引用' : '无权引用',
      note: privateVisible
        ? '当前身份获委派，可按范围引用。'
        : '共享包含无权私库正文时整包阻断，不降级泄露。',
    },
    {
      relationId: 'REF-MEETING-TALENT',
      fromLabel: '会议质量与干部线索',
      toLabel: '人才专项评级',
      kindLabel: '会议 → 人才',
      version: 'talent.review',
      visibility: talentVisible ? 'visible' : 'denied',
      visibilityLabel: talentVisible ? '可引用' : '无权引用',
      note: '普通授权只分析会议经营信号；个人评级须人才专项。',
    },
    {
      relationId: 'REF-SENTIMENT-LOUNGE',
      fromLabel: '客诉与群体情绪联动',
      toLabel: '审核通过的群体议题',
      kindLabel: '方法 → 群体议题',
      version: 'lounge-reviewed',
      visibility: 'visible',
      visibilityLabel: '可引用',
      note: '只引用通过去识别审核且达到样本门槛的议题。',
    },
  ]
}

function buildKnowledgePermission(session: AuthenticatedSession): KnowledgePermissionView {
  const canWrite = session.capabilities.includes('knowledge.write')
  const canReview = session.capabilities.includes('knowledge.review')
  const canPublishSkill = session.capabilities.includes('skill.publish')
  const canPublishValues = session.capabilities.includes('values.publish')
  const canSecondSign = session.capabilities.includes(HARD_REDLINE_SECOND_SIGN_CAPABILITY)
  const canViewDirector = session.capabilities.includes('director.ask')
  const summary = canWrite || canReview
    ? [
        canWrite ? '可写' : null,
        canReview ? '可审核' : null,
        canPublishSkill ? '可发布方法' : null,
        canPublishValues ? '可发布价值观' : null,
        canSecondSign ? '可第二签' : null,
      ]
        .filter((item): item is string => item !== null)
        .join(' / ')
    : '无方法与知识权限'
  return {
    canWrite,
    canReview,
    canPublishSkill,
    canPublishValues,
    canSecondSign,
    canViewDirector,
    blockedReferenceIds: [],
    summary,
  }
}

function buildDirectorLink(note: string): DirectorLinkView {
  return {
    path: '/director',
    pageId: 'P-DIRECTOR',
    title: '向独立董事提问',
    redlineVersion: DIRECTOR_VALUE_RULE_VERSION,
    skillVersion: DIRECTOR_SKILL_VERSION,
    metricVersion: DIRECTOR_METRIC_DEFINITION_VERSION,
    extensionSlotId: EVOLUTION_EXTENSION_SLOT_ID,
    note,
  }
}

export async function getKnowledgeProjection(
  ctx: RequestContext,
): Promise<ServiceResult<KnowledgeProjection>> {
  const resolved = demoAppService.session.resolve(ctx)
  if (!resolved.ok) return resolved
  const session = resolved.data
  if (!hasAnyCapability(session, KNOWLEDGE_ACCESS_CAPABILITIES)) {
    return failure('FORBIDDEN', '当前身份没有访问方法与知识的权限', ctx.requestId)
  }

  const evolution = readEvolutionData()
  const share = readShareData()
  const references = buildReferences(session, share)
  const permission = {
    ...buildKnowledgePermission(session),
    blockedReferenceIds: references
      .filter((reference) => reference.visibility === 'denied')
      .map((reference) => reference.relationId),
  }

  return success(
    {
      methods: KNOWLEDGE_METHODS,
      skillVersion: buildSkillVersionPanel(evolution),
      versionComparison: buildVersionComparison(),
      unpublishableReasons: UNPUBLISHABLE_REASONS,
      sharing: {
        libraries: buildLibraryViews(session, share.libraries),
        shares: buildShares(share),
        rules: [
          {
            ruleId: 'SHARE-PRIVATE',
            title: '私库隔离',
            detail: 'A 的私库 B 看不见；委派只对指定库生效，管理员不默认读库。',
          },
          {
            ruleId: 'SHARE-VERSION',
            title: '按版本接受',
            detail: '接受共享方法的 v1 不代表自动接受 v2，升级需接收方另行确认。',
          },
          {
            ruleId: 'SHARE-REVOKE',
            title: '撤销边界',
            detail: '撤销只阻止新的调用；旧会话仍受源权限约束，不扩大权限。',
          },
        ],
        revokeNote: share.revoke.oldSessionNote,
        fewShotNote: share.fewShotBlocked.note,
        v1AcceptedDoesNotAcceptV2: true,
      },
      references,
      permission,
      directorLink: buildDirectorLink(
        '董事页当前锁定 Skill ' +
          DIRECTOR_SKILL_VERSION +
          '、红线 ' +
          DIRECTOR_VALUE_RULE_VERSION +
          '、口径 ' +
          DIRECTOR_METRIC_DEFINITION_VERSION +
          '；发布新版本只影响新调用，旧会话保持生成时版本。',
      ),
      observationRule: evolution.observationRule,
      notes: [
        ...evolution.notes,
        ...share.notes,
        '被委派知识运营的默认落点指向本页；无权身份只看到统一不可访问提示，不显示条数。',
      ],
    },
    ctx.requestId,
  )
}

// ---------------------------------------------------------------------------
// 四通道与演进投影
// ---------------------------------------------------------------------------

function buildProposalFlow(state: ProposalState): ProposalStateNodeView[] {
  if (state === 'rejected') {
    return [
      { state: 'draft', label: PROPOSAL_STATE_LABELS.draft, status: 'done' },
      { state: 'testing', label: PROPOSAL_STATE_LABELS.testing, status: 'done' },
      { state: 'rejected', label: PROPOSAL_STATE_LABELS.rejected, status: 'current' },
    ]
  }
  const index = CANONICAL_PROPOSAL_FLOW.indexOf(state)
  return CANONICAL_PROPOSAL_FLOW.map((flowState, flowIndex) => ({
    state: flowState,
    label: PROPOSAL_STATE_LABELS[flowState],
    status: flowIndex < index ? 'done' : flowIndex === index ? 'current' : 'upcoming',
  }))
}

function buildProposalStateMachine(): ProposalStateMachineView {
  const entries = Object.entries(REVISION_PROPOSAL_TRANSITIONS.transitions) as readonly [
    ProposalState,
    readonly ProposalState[],
  ][]
  const transitions = entries.flatMap(([from, targets]) =>
    targets.map((to) => ({
      from,
      to,
      label: `${PROPOSAL_STATE_LABELS[from]} → ${PROPOSAL_STATE_LABELS[to]}`,
    })),
  )
  return {
    states: PROPOSAL_STATES.map((state) => ({
      state,
      label: PROPOSAL_STATE_LABELS[state],
      description:
        state === 'draft'
          ? '反馈拆成独立提案，可挂到已有主提案。'
          : state === 'testing'
            ? '对应 owner 修改并试跑；失败保持原正式版。'
            : state === 'approved'
              ? '基线复核批准；基线变更需 rebase 复测。'
              : state === 'applied'
                ? '应用后只影响新调用，旧答案保留旧版本。'
                : '驳回不改变正式资产，保留原因与版本。',
    })),
    transitions,
    canonicalFlow: CANONICAL_PROPOSAL_FLOW.map((state) => ({
      state,
      label: PROPOSAL_STATE_LABELS[state],
    })),
  }
}

function buildPublishCheck(
  session: AuthenticatedSession,
  channel: FeedbackChannel,
): PublishCheckView {
  const primaryCapability = CHANNEL_PRIMARY_CAPABILITY[channel]
  const requiresSecondSign = channel === 'values'
  const requiredCapabilities: readonly Capability[] = requiresSecondSign
    ? [primaryCapability, HARD_REDLINE_SECOND_SIGN_CAPABILITY]
    : [primaryCapability]
  const missingCapabilities = requiredCapabilities.filter(
    (capability) => !session.capabilities.includes(capability),
  )
  const canApply = missingCapabilities.length === 0
  const reason = canApply
    ? requiresSecondSign
      ? '当前身份同时具备价值观发布与第二签能力，可提交硬红线发布。'
      : '当前身份具备该通道发布能力。'
    : `缺少 ${missingCapabilities.join('、')}；发布按钮保持不可用并说明原因。`
  return {
    requiredCapabilities,
    missingCapabilities,
    requiresSecondSign,
    secondSignCapability: requiresSecondSign ? HARD_REDLINE_SECOND_SIGN_CAPABILITY : null,
    canApply,
    reason,
  }
}

function proposalGroupKey(targetAssetId: Id, baselineVersion: string): string {
  return `${targetAssetId}::${baselineVersion}`
}

function buildProposalGroups(
  proposals: readonly SeedEvolutionData['proposals'][number][],
): ProposalGroupView[] {
  const groups = new Map<string, ProposalGroupView>()
  for (const proposal of proposals) {
    const key = proposalGroupKey(proposal.targetAssetId, proposal.baselineVersion)
    const existing = groups.get(key)
    if (existing === undefined) {
      groups.set(key, {
        key,
        targetAssetId: proposal.targetAssetId,
        targetLabel: targetLabel(proposal.targetAssetId),
        baselineVersion: proposal.baselineVersion,
        proposalIds: [proposal.proposalId],
        primaryProposalId: proposal.proposalId,
        mergedCount: 1,
      })
      continue
    }
    groups.set(key, {
      ...existing,
      proposalIds: [...existing.proposalIds, proposal.proposalId],
      mergedCount: existing.mergedCount + 1,
    })
  }
  return [...groups.values()]
}

function buildEvolutionProposals(
  session: AuthenticatedSession,
  data: SeedEvolutionData,
  groups: readonly ProposalGroupView[],
): EvolutionProposalView[] {
  const primaryByGroup = new Map(
    groups.map((group) => [group.key, group.primaryProposalId] as const),
  )
  return data.proposals.map((proposal) => {
    const key = proposalGroupKey(proposal.targetAssetId, proposal.baselineVersion)
    return {
      proposalId: proposal.proposalId,
      channel: proposal.channel,
      channelLabel: FEEDBACK_CHANNEL_LABELS[proposal.channel],
      targetAssetId: proposal.targetAssetId,
      targetLabel: targetLabel(proposal.targetAssetId),
      baselineVersion: proposal.baselineVersion,
      proposedVersion: proposal.proposedVersion,
      state: proposal.state,
      stateLabel: PROPOSAL_STATE_LABELS[proposal.state],
      reason: proposal.reason,
      feedbackIds: proposal.feedbackIds,
      reviewerLabel:
        proposal.reviewerUserId === null ? '未指派' : userLabel(proposal.reviewerUserId),
      revision: proposal.revision,
      isPrimary: primaryByGroup.get(key) === proposal.proposalId,
      requiresRebase: proposal.proposalId === data.baselineExpired.proposalId,
      flow: buildProposalFlow(proposal.state),
      publish: buildPublishCheck(session, proposal.channel),
    }
  })
}

function buildChannels(
  proposals: readonly SeedEvolutionData['proposals'][number][],
): EvolutionChannelView[] {
  const channels: readonly FeedbackChannel[] = ['data', 'knowledge', 'skill', 'values']
  return channels.map((channel) => {
    const channelProposals = proposals.filter((proposal) => proposal.channel === channel)
    return {
      channel,
      label: FEEDBACK_CHANNEL_LABELS[channel],
      subtitle: CHANNEL_OWNER_ROLES[channel],
      ownerRole: CHANNEL_OWNER_ROLES[channel],
      publishCapability: CHANNEL_PRIMARY_CAPABILITY[channel],
      proposalIds: channelProposals.map((proposal) => proposal.proposalId),
      pendingCount: channelProposals.filter(
        (proposal) => proposal.state !== 'applied' && proposal.state !== 'rejected',
      ).length,
      description: CHANNEL_DESCRIPTIONS[channel],
    }
  })
}

function buildDuplicates(data: SeedEvolutionData): DuplicateFeedbackView {
  const received = data.duplicateFeedback
  const uniqueKeys = new Set(received.map((feedback) => feedback.idempotencyKey))
  return {
    idempotencyKey: received[0]?.idempotencyKey ?? 'FB-DUP-KEY-01',
    receivedFeedbackIds: received.map((feedback) => feedback.feedbackId),
    receivedCount: received.length,
    uniqueKeyCount: uniqueKeys.size,
    mergedProposalCount: uniqueKeys.size,
    dedupedCount: received.length - uniqueKeys.size,
    note: '同一目标同一基线只保留一个主提案；相同幂等键的反馈归并，不堆成多条提案。',
  }
}

function buildBaselineExpired(data: SeedEvolutionData): BaselineExpiredView {
  return {
    proposalId: data.baselineExpired.proposalId,
    baselineVersion: data.baselineExpired.baselineVersion,
    currentVersion: data.baselineExpired.currentVersion,
    expectedError: data.baselineExpired.expectedError,
    backToState: 'testing',
    requiresRebase: true,
    transitionVerified: canTransitionRevisionProposal('approved', 'testing'),
    label: '需 rebase 复测',
    steps: [
      `锁定当前基线 ${data.baselineExpired.currentVersion}`,
      '按新基线重放正常、缺数、红线、隔离四组用例',
      '复测通过后才可重新进入批准',
      '只改版本号不算 rebase 完成，也不能直接应用',
    ],
  }
}

function buildApplyFailure(data: SeedEvolutionData): ApplyFailureView {
  return {
    skillVersionId: data.publishFailure.skillVersionId,
    errorCode: data.publishFailure.errorCode,
    note: data.publishFailure.note,
    officialVersion: data.versions.v1,
    failedState: 'testing',
    officialVersionUnchanged: true,
    explanation: '应用失败时正式版保持 ' + data.versions.v1 + ' 不变，候选停在试跑；修复后重新试跑，不覆盖正式版。',
  }
}

function buildDualSign(
  session: AuthenticatedSession,
  data: SeedEvolutionData,
): DualSignView {
  const valuesProposal = data.proposals.find((proposal) => proposal.channel === 'values')
  const canPublish = session.capabilities.includes('values.publish')
  const canSecondSign = session.capabilities.includes(HARD_REDLINE_SECOND_SIGN_CAPABILITY)
  const canApply = canPublish && canSecondSign
  const identityNote = canApply
    ? '当前身份同时具备 values.publish 与 knowledge.review，可提交硬红线双签发布。'
    : canPublish
      ? '当前身份具备 values.publish，但缺少第二签 knowledge.review，发布按钮不可用。'
      : canSecondSign
        ? '当前身份具备 knowledge.review，但缺少发布能力 values.publish，发布按钮不可用。'
        : '当前身份既缺少 values.publish 也缺少 knowledge.review，发布按钮不可用。'
  return {
    hardRedlineProposalId: valuesProposal?.proposalId ?? 'PROP-VALUES-01',
    rule: '硬红线发布需发布者与第二签两个能力同时具备；不允许管理员默认权代签。',
    requiredCapabilities: ['values.publish', HARD_REDLINE_SECOND_SIGN_CAPABILITY],
    canPublish,
    canSecondSign,
    canApply,
    identityNote,
  }
}

function buildRollback(data: SeedEvolutionData): RollbackView {
  return {
    currentPointer: data.versions.v2,
    rollbackTarget: data.versions.v1,
    rollbackFrom: data.versions.rollbackFrom,
    rollbackTo: data.versions.rollbackTo,
    oldAnswersKeepVersion: data.versions.v2,
    note: '回滚只改当前指针；旧答案保留其生成时的版本 ' + data.versions.v2 + '，历史不被倒着改写。',
  }
}

function buildVersionUsage(data: SeedEvolutionData): VersionUsageView {
  return {
    publishedVersion: data.versions.v1,
    candidateVersion: data.versions.v2,
    candidateState: 'testing',
    newCallsUse: data.versions.v1,
    oldSessionsUse: data.versions.v1,
    note: '待审版本不生效；发布后只影响新调用，旧会话保持生成时版本。',
  }
}

export async function getEvolutionProjection(
  ctx: RequestContext,
): Promise<ServiceResult<EvolutionProjection>> {
  const resolved = demoAppService.session.resolve(ctx)
  if (!resolved.ok) return resolved
  const session = resolved.data
  if (!hasAnyCapability(session, EVOLUTION_VIEW_CAPABILITIES)) {
    return failure('FORBIDDEN', '当前身份没有查看演进面板的权限', ctx.requestId)
  }

  const data = readEvolutionData()
  const groups = buildProposalGroups(data.proposals)
  const proposals = buildEvolutionProposals(session, data, groups)
  const dualSign = buildDualSign(session, data)

  return success(
    {
      proposals,
      channels: buildChannels(data.proposals),
      groups,
      stateMachine: buildProposalStateMachine(),
      duplicates: buildDuplicates(data),
      baselineExpired: buildBaselineExpired(data),
      applyFailure: buildApplyFailure(data),
      dualSign,
      rollback: buildRollback(data),
      versionUsage: buildVersionUsage(data),
      directorLink: buildDirectorLink(
        '与 DirectorPage 红线版本衔接：董事页锁定红色 ' +
          DIRECTOR_VALUE_RULE_VERSION +
          '、Skill ' +
          DIRECTOR_SKILL_VERSION +
          '、口径 ' +
          DIRECTOR_METRIC_DEFINITION_VERSION +
          '；四通道提案获批后仅影响新调用。',
      ),
      extensionSlotId: EVOLUTION_EXTENSION_SLOT_ID,
      observationRule: data.observationRule,
      notes: [
        ...data.notes,
        '面板挂载于董事页预留的 ' +
          EVOLUTION_EXTENSION_SLOT_ID +
          ' 位；集成阶段由董事页提供进入与返回原会话。',
        '本页展示受控演进规则与预置结果，不宣称解释器能力已在原型范围实现。',
      ],
    },
    ctx.requestId,
  )
}
