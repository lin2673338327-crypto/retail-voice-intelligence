import type { Id, Store } from '../domain'
import type {
  SeedDirectorData,
  SeedMeetingData,
  SeedOpsData,
  SeedS03Data,
  SeedScenarioDataMap,
  SeedScenarioId,
  SeedState,
} from '../seeds'
import type { RequestContext } from './context'
import { failure, success, type ServiceResult } from './results'
import { resolveSession, type AuthenticatedSession } from './session'
import { evaluateRouteAccess, findShellRoute } from './shell'

export type HomeAttentionCardId = 'customer-feedback' | 'meeting' | 'director' | 'coverage'

export type HomeAttentionDataState =
  | 'complete'
  | 'insufficient'
  | 'zero'
  | 'unknown'
  | 'stale'
  | 'failed'

export type HomeAttentionPrototypeTag = 'preset' | 'replay' | 'unexpanded'

export type HomeGapReasonKind =
  | 'uncollected'
  | 'pending_review'
  | 'no_permission'
  | 'synthetic_unavailable'

export interface HomeGapExplanation {
  readonly missing: string
  readonly reason: string
  readonly reasonKind: HomeGapReasonKind
  readonly owner: string
  readonly workaround: string
}

export interface HomeCardCompleteness {
  readonly state: HomeAttentionDataState
  readonly label: string
  readonly detail?: string
}

export interface HomeAttentionCard {
  readonly id: HomeAttentionCardId
  readonly title: string
  /** 问题：这张卡要让老板 30 秒内看懂什么 */
  readonly issue: string
  /** 资料是否完整 */
  readonly completeness: HomeCardCompleteness
  /** 建议由谁核实 */
  readonly verifier: string
  readonly href: string
  readonly storeNames: readonly string[]
  readonly targetLabel: string
  readonly prototypeTag?: HomeAttentionPrototypeTag
}

export interface HomeAttentionData {
  readonly cards: readonly HomeAttentionCard[]
  readonly scopeStoreCount: number
  readonly dataCardCount: number
  readonly hasAuthorizedOperatingData: boolean
  /** 范围内没有任何授权经营资料时，整页缺口说明 */
  readonly pageGap: HomeGapExplanation | null
}

export interface HomeAttentionFilters {
  readonly storeId: Id | null
  readonly businessDate: string | null
}

export interface HomeAttentionSource {
  readonly seed: SeedState
  readonly actorId: Id
  readonly filters: HomeAttentionFilters
}

const ROUTE_EVENTS = '/events'
const ROUTE_MEETINGS = '/meetings'
const ROUTE_DIRECTOR = '/director'
const ROUTE_OPS = '/ops/overview'

function canOpenRoute(session: AuthenticatedSession, path: string): boolean {
  const route = findShellRoute(path)
  return route !== undefined && evaluateRouteAccess(session, route).allowed
}

function readScenarioData<K extends SeedScenarioId>(
  seed: SeedState,
  scenarioId: K,
): SeedScenarioDataMap[K] | null {
  if (seed.scenarioId !== scenarioId) return null
  return seed.scenarioData as SeedScenarioDataMap[K]
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)]
}

function storeNameOf(stores: readonly Store[], storeId: Id): string {
  const store = stores.find((candidate) => candidate.storeId === storeId)
  return store === undefined ? storeId : store.name.replace('合成·', '')
}

function storeNamesOf(stores: readonly Store[], storeIds: readonly Id[]): string[] {
  return unique(storeIds).map((storeId) => storeNameOf(stores, storeId))
}

function formatStoreNames(names: readonly string[]): string {
  if (names.length <= 3) return names.join('、')
  return `${names.slice(0, 3).join('、')} 等 ${names.length} 家`
}

function buildHref(
  path: string,
  scenarioId: SeedScenarioId,
  storeId: Id | null,
  businessDate: string | null,
): string {
  const params = new URLSearchParams()
  params.set('scenario', scenarioId)
  if (storeId !== null) params.set('storeId', storeId)
  if (businessDate !== null) params.set('businessDate', businessDate)
  return `${path}?${params.toString()}`
}

function buildFeedbackCard(
  seed: SeedState,
  session: AuthenticatedSession,
  scopeStoreIds: ReadonlySet<Id>,
  dateFilter: string | null,
): HomeAttentionCard | null {
  if (!canOpenRoute(session, ROUTE_EVENTS)) return null
  const data: SeedS03Data | null = readScenarioData(seed, 'SCN-S03')
  if (data === null) return null
  if (!scopeStoreIds.has(data.storeId)) return null
  const feedbackBusinessDate =
    data.currentMainCandidates[0]?.businessDate ??
    data.historicalRetellings[0]?.businessDate ??
    seed.businessDate
  if (dateFilter !== null && feedbackBusinessDate !== dateFilter) return null

  const candidateCount = data.currentMainCandidates.length
  const retellingCount = data.historicalRetellings.length
  const issue = data.receiptsLoaded
    ? `${candidateCount} 条顾客反馈主候选；${data.counts.matchedReceipts} 条已匹配下游回执，${data.counts.unmatchedReceipts} 条待人工核实。`
    : `${candidateCount} 条顾客反馈主候选待逐条核实；下游回执尚未加载，另有 ${retellingCount} 条历史复述待判断是否重复。`

  return {
    id: 'customer-feedback',
    title: '顾客反馈待核实',
    issue,
    completeness: data.receiptsLoaded
      ? { state: 'complete', label: '资料完整' }
      : { state: 'insufficient', label: '资料不完整', detail: '下游回执未加载' },
    verifier: `${storeNameOf(seed.stores, data.storeId)}店长补录缺失说明，总部质量专项逐条复核`,
    href: buildHref(ROUTE_EVENTS, seed.scenarioId, data.storeId, feedbackBusinessDate),
    storeNames: [storeNameOf(seed.stores, data.storeId)],
    targetLabel: '查看顾客反馈',
  }
}

function buildMeetingCard(
  seed: SeedState,
  source: HomeAttentionSource,
  session: AuthenticatedSession,
  scopeStoreIds: ReadonlySet<Id>,
  dateFilter: string | null,
): HomeAttentionCard | null {
  if (!canOpenRoute(session, ROUTE_MEETINGS)) return null
  const data: SeedMeetingData | null = readScenarioData(seed, 'SCN-MEETING')
  if (data === null) return null

  const fixtures = data.fixtures.filter(
    (fixture) =>
      scopeStoreIds.has(fixture.storeId) &&
      (dateFilter === null || fixture.businessDate === dateFilter),
  )
  if (fixtures.length === 0) return null

  const partialFixtures = fixtures.filter((fixture) => fixture.expectedState === 'partial')
  const affectedStoreIds = unique(partialFixtures.map((fixture) => fixture.storeId))
  const targetStoreId =
    source.filters.storeId ?? partialFixtures[0]?.storeId ?? fixtures[0].storeId
  const targetBusinessDate =
    dateFilter ?? partialFixtures[0]?.businessDate ?? fixtures[0].businessDate
  const issue =
    partialFixtures.length > 0
      ? `${formatStoreNames(storeNamesOf(seed.stores, affectedStoreIds))} 的 ${partialFixtures.length} 场会议覆盖不完整（范围内共 ${fixtures.length} 场可查）。`
      : `${fixtures.length} 场会议资料完整；仍需关注短会与主持占比异常。`

  return {
    id: 'meeting',
    title: '会议覆盖与异常',
    issue,
    completeness:
      partialFixtures.length > 0
        ? {
            state: 'insufficient',
            label: '资料不完整',
            detail: `${partialFixtures.length} 场覆盖不完整`,
          }
        : { state: 'complete', label: '资料完整' },
    verifier: '属地店长补录会议边界与断点，总部质量专项复核',
    href: buildHref(ROUTE_MEETINGS, seed.scenarioId, targetStoreId, targetBusinessDate),
    storeNames: storeNamesOf(
      seed.stores,
      fixtures.map((fixture) => fixture.storeId),
    ),
    targetLabel: '查看会议关注',
  }
}

function buildDirectorCard(
  seed: SeedState,
  source: HomeAttentionSource,
  session: AuthenticatedSession,
  scopeStoreIds: ReadonlySet<Id>,
): HomeAttentionCard | null {
  if (!canOpenRoute(session, ROUTE_DIRECTOR)) return null
  const data: SeedDirectorData | null = readScenarioData(seed, 'SCN-DIRECTOR')

  const scopedCases =
    data === null
      ? []
      : data.cases.filter((directorCase) =>
          directorCase.storeIds.every((storeId) => scopeStoreIds.has(storeId)),
        )
  const casesNeedingWork = scopedCases.filter(
    (directorCase) =>
      directorCase.expectedState === 'partial' || directorCase.expectedState === 'blocked',
  )

  const issue =
    scopedCases.length > 0
      ? `提问入口可用；当前场景有 ${scopedCases.length} 个提问案例，其中 ${casesNeedingWork.length} 个需先补范围或调整问题。`
      : '向独立董事提问前，先确认问题范围与指标口径；回答只使用当前身份可读资料。'

  return {
    id: 'director',
    title: '向独立董事提问',
    issue,
    completeness:
      scopedCases.length === 0
        ? { state: 'unknown', label: '按问题组织', detail: '未预置提问案例' }
        : casesNeedingWork.length > 0
          ? {
              state: 'insufficient',
              label: '部分资料不足',
              detail: `${casesNeedingWork.length} 个案例待补`,
            }
          : { state: 'complete', label: '资料完整' },
    verifier: '提问人先核对范围；资料缺口由对应业务负责人补',
    href: buildHref(
      ROUTE_DIRECTOR,
      seed.scenarioId,
      source.filters.storeId,
      source.filters.businessDate,
    ),
    storeNames: [],
    targetLabel: '打开董事提问',
    ...(data === null ? {} : { prototypeTag: 'preset' as const }),
  }
}

function buildCoverageCard(
  seed: SeedState,
  source: HomeAttentionSource,
  session: AuthenticatedSession,
  scopeStoreIds: ReadonlySet<Id>,
  dateFilter: string | null,
): HomeAttentionCard | null {
  if (!canOpenRoute(session, ROUTE_OPS)) return null
  const data: SeedOpsData | null = readScenarioData(seed, 'SCN-OPS')
  if (data === null) return null

  // 静音帧连续不是采集故障；只有登记了缺口的案例才计入覆盖不完整。
  const gapCases = data.cases.filter(
    (opsCase) => scopeStoreIds.has(opsCase.storeId) && opsCase.gaps.length > 0,
  )
  if (gapCases.length === 0) return null

  const affectedStoreIds = unique(gapCases.map((opsCase) => opsCase.storeId))
  const scopedStoreCount = scopeStoreIds.size
  const targetStoreId = source.filters.storeId ?? affectedStoreIds[0]
  const targetBusinessDate = dateFilter ?? seed.businessDate

  return {
    id: 'coverage',
    title: '哪些店的数据不完整',
    issue: `当前范围 ${scopedStoreCount} 家门店中 ${affectedStoreIds.length} 家存在采集缺口，覆盖不完整；本卡只共享覆盖摘要。`,
    completeness: {
      state: 'insufficient',
      label: '资料不完整',
      detail: `${affectedStoreIds.length}/${scopedStoreCount} 家有缺口`,
    },
    verifier: '现场运维恢复采集，属地店长确认缺口影响',
    href: buildHref(ROUTE_OPS, seed.scenarioId, targetStoreId, targetBusinessDate),
    storeNames: storeNamesOf(seed.stores, affectedStoreIds),
    targetLabel: '查看覆盖摘要',
  }
}

function buildPageGap(scopeStoreCount: number): HomeGapExplanation {
  if (scopeStoreCount === 0) {
    return {
      missing: '当前身份没有门店范围，无法读取经营资料。',
      reason: '身份未绑定任何门店，或门店筛选不在当前授权范围内。',
      reasonKind: 'no_permission',
      owner: '门店授权负责人补充分店范围，总部质量专项复核。',
      workaround: '切换有门店范围的演示身份，或清除门店筛选后重试。',
    }
  }
  return {
    missing: '当前门店范围内没有可展示的顾客反馈、会议或采集覆盖资料。',
    reason: '当前演示场景未装载这些资料，或资料不在你的门店范围内。',
    reasonKind: 'uncollected',
    owner: '属地门店店长补录经营资料，总部质量专项复核。',
    workaround: '切换演示场景查看对应资料；也可先打开店长日报补录当日资料。',
  }
}

export function getHomeAttentionData(
  source: HomeAttentionSource,
  ctx: RequestContext,
): ServiceResult<HomeAttentionData> {
  const directory = {
    getPrincipal(actorId: Id) {
      return source.seed.principals.find((principal) => principal.userId === actorId) ?? null
    },
  }
  const sessionResult = resolveSession(ctx, directory)
  if (!sessionResult.ok) {
    return sessionResult
  }
  if (ctx.scenarioGeneration !== source.seed.generation) {
    return failure('CONTRACT_CHANGED', '演示场景已切换，请重新读取关注项', ctx.requestId)
  }
  if (ctx.sceneId !== source.seed.scenarioId) {
    return failure('CONTRACT_CHANGED', '演示场景已切换，请重新读取关注项', ctx.requestId)
  }

  const session = sessionResult.data
  const scopeStoreIds = new Set(
    source.filters.storeId === null
      ? session.storeIds
      : session.storeIds.filter((storeId) => storeId === source.filters.storeId),
  )
  const dateFilter = source.filters.businessDate

  const cards = [
    buildFeedbackCard(source.seed, session, scopeStoreIds, dateFilter),
    buildMeetingCard(source.seed, source, session, scopeStoreIds, dateFilter),
    buildDirectorCard(source.seed, source, session, scopeStoreIds),
    buildCoverageCard(source.seed, source, session, scopeStoreIds, dateFilter),
  ].filter((card): card is HomeAttentionCard => card !== null)

  const dataCardCount = cards.filter((card) => card.id !== 'director').length

  return success(
    {
      cards,
      scopeStoreCount: scopeStoreIds.size,
      dataCardCount,
      hasAuthorizedOperatingData: dataCardCount > 0,
      pageGap: dataCardCount === 0 ? buildPageGap(scopeStoreIds.size) : null,
    },
    ctx.requestId,
  )
}
