import { VoiceDraft } from './VoiceDraft'
import { useEffect, useMemo, useState } from 'react'
import { ServiceErrorBanner } from '../../components/common'
import type {
  ApprovalState,
  DailyReport,
  ReportSection,
  ReportState,
  SubmissionResult,
} from '../../domain'
import { createSeedState, type SeedDayData, type SeedState } from '../../seeds'
import {
  createDailyReportEngine,
  getReportField,
  getReportFieldText,
  REPORT_MAX_SECTION_LENGTH,
  REPORT_OUTCOME_FIXTURES,
  REPORT_SECTION_LABELS,
  REPORT_SECTION_ORDER,
  REPORT_STATE_GUIDANCE,
  REPORT_STATE_LABELS,
  reportIdempotencyKey,
  SOURCE_LABELS,
  type ReportOutcomeBranchKey,
} from '../../service/daily-report'
import { useCurrentSession, useDemoStore } from '../../stores/useDemoStore'

const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300'
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:border-stone-200 disabled:text-stone-300'

const STATE_CHIP_CLASS: Readonly<Record<ReportState, string>> = {
  draft: 'border-stone-300 bg-stone-100 text-stone-700',
  awaiting_confirmation: 'border-amber-300 bg-amber-50 text-amber-900',
  ready: 'border-sky-300 bg-sky-50 text-sky-900',
  submitting: 'border-stone-300 bg-stone-100 text-stone-600',
  submitted: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  failed: 'border-rose-300 bg-rose-50 text-rose-900',
  submission_unknown: 'border-violet-300 bg-violet-50 text-violet-900',
}

const APPROVAL_LABELS: Readonly<Record<ApprovalState, string>> = {
  unknown: '审批状态未知',
  pending: '待审批（OA）',
  approved: '已通过（OA）',
  returned: '已退回（OA）',
}

const SUBMISSION_RESULT_LABELS: Readonly<Record<SubmissionResult, string>> = {
  accepted: '已接收',
  rejected: '已拒绝',
  unknown: '结果未知',
  not_received: '明确未收到',
}

const READONLY_STATES: readonly ReportState[] = [
  'submitting',
  'submitted',
  'submission_unknown',
]

function resolveDayData(seed: SeedState): SeedDayData {
  if (seed.scenarioId === 'SCN-DAY') {
    return seed.scenarioData as SeedDayData
  }
  return createSeedState('SCN-DAY', {
    generation: seed.generation,
    clock: seed.clock,
  }).scenarioData
}

function toSectionDrafts(report: DailyReport): Record<ReportSection, string> {
  const drafts = {} as Record<ReportSection, string>
  for (const section of REPORT_SECTION_ORDER) {
    drafts[section] = getReportFieldText(report, section) ?? ''
  }
  return drafts
}

export function DailyReportPage() {
  const seed = useDemoStore((state) => state.seed)
  const session = useCurrentSession()
  const setUnsavedChanges = useDemoStore((state) => state.setUnsavedChanges)
  const setConfirmedReportSnapshots = useDemoStore(
    (state) => state.setConfirmedReportSnapshots,
  )

  const dayData = useMemo(() => resolveDayData(seed), [seed])
  const engine = useMemo(
    () => {
      const instance = createDailyReportEngine({ seedReport: dayData.draft })
      if (session?.capabilities.includes('report.edit') && session.storeIds.includes(dayData.draft.storeId)) {
        instance.restoreLocal(session.actorId)
      }
      return instance
    },
    [dayData, session?.actorId],
  )

  const [, setTick] = useState(0)
  const bump = () => {
    if (!engine.saveLocal()) window.alert('未能保存到本机，请检查存储或刷新获取其他页面的更新。')
    setTick((token) => token + 1)
  }

  const [sectionDrafts, setSectionDrafts] = useState<Record<ReportSection, string>>(
    () => toSectionDrafts(engine.getReport()),
  )
  const [selectedSection, setSelectedSection] = useState<ReportSection>('overview')
  const [gapNoteDraft, setGapNoteDraft] = useState<string>(
    () => engine.getReport().gapNote ?? '',
  )
  const [scopeDraft, setScopeDraft] = useState<boolean>(
    () => engine.getReport().limitedScopeConfirmed,
  )
  const [, setPreviewOpen] = useState(false)
  const [takeoverReason, setTakeoverReason] = useState('')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [step, setStep] = useState<'fill' | 'preview' | 'submit'>('fill')
  const stateNow = engine.getReport().state

  useEffect(() => {
    const current = engine.getReport()
    setSectionDrafts(toSectionDrafts(current))
    setGapNoteDraft(current.gapNote ?? '')
    setScopeDraft(current.limitedScopeConfirmed)
    setPreviewOpen(false)
    setTakeoverReason('')
    setSelectedSection('overview')
    setStep('fill')
    setUnsavedChanges(false)
  }, [engine, setUnsavedChanges])

  useEffect(() => {
    if (stateNow === 'submitting' || stateNow === 'submitted' || stateNow === 'submission_unknown' || stateNow === 'failed') {
      setStep('submit')
    } else if (stateNow === 'ready') {
      setStep('submit')
    }
  }, [stateNow])

  useEffect(() => {
    if (session === null) return
    engine.openDailyReport(session, {
      storeId: dayData.draft.storeId,
      businessDate: dayData.draft.businessDate,
      currentBusinessDate: seed.businessDate,
    })
    setTick((token) => token + 1)
  }, [engine, session, dayData.draft.storeId, dayData.draft.businessDate, seed.businessDate])

  useEffect(() => {
    return () => {
      setUnsavedChanges(false)
    }
  }, [setUnsavedChanges])

  if (session === null) {
    return (
      <div className="min-h-full px-10 py-10">
        <ServiceErrorBanner
          code="UNAUTHENTICATED"
          message="当前身份无效或已退出，无法读取店长日报。"
          actions={
            <a className={PRIMARY_BUTTON} href="/governance">
              前往身份选择
            </a>
          }
        />
      </div>
    )
  }

  const report = engine.getReport()
  const store = seed.stores.find((candidate) => candidate.storeId === report.storeId) ?? null
  const storeId = dayData.draft.storeId
  const hasEditCapability = session.capabilities.includes('report.edit')
  const hasStoreScope = session.storeIds.includes(storeId)

  if (!hasStoreScope || !hasEditCapability) {
    const code = hasStoreScope ? 'FORBIDDEN' : 'NOT_FOUND'
    return (
      <div className="min-h-full px-10 py-10">
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-stone-900">
          店长日报
        </h1>
        <div className="mt-6 max-w-3xl">
          <ServiceErrorBanner
            code={code}
            message={
              code === 'NOT_FOUND'
                ? '记录不存在或当前不可查看。'
                : '当前身份没有填写日报的能力。'
            }
            actions={
              <a className={SECONDARY_BUTTON} href="/">
                返回演示首页
              </a>
            }
          />
          <p className="mt-3 text-xs text-stone-500">
            越权与不存在使用同一提示；本页不展示任何日报内容，也不提示被隐藏的数量。
          </p>
        </div>
      </div>
    )
  }

  const state = report.state
  const canEditContent = hasEditCapability && !READONLY_STATES.includes(state)
  const canValidate = canEditContent && (state === 'draft' || state === 'awaiting_confirmation')
  const canConfirm =
    hasEditCapability &&
    session.capabilities.includes('report.confirm') &&
    session.roles.includes('store_manager') &&
    state === 'awaiting_confirmation'
  const canSubmit =
    hasEditCapability &&
    session.capabilities.includes('report.submit') &&
    (state === 'ready' || (state === 'failed' && engine.canRetryCurrent()))
  const canReceipt = hasEditCapability && state === 'submission_unknown'
  const canCorrect = hasEditCapability && (state === 'submitted' || state === 'failed')
  const canTakeover =
    session.roles.includes('store_manager') &&
    !['submitted', 'submitting', 'submission_unknown'].includes(state)

  const confirmation = engine.getCurrentConfirmation()
  const currentSubmission = engine.getCurrentSubmission()
  const lastFailure = engine.getLastFailure()
  const notice = engine.getNotice()
  const activeBranch = engine.getLastBranchKey()
  const idempotencyKey = reportIdempotencyKey(report)

  const syncFormFromReport = () => {
    const current = engine.getReport()
    setSectionDrafts(toSectionDrafts(current))
    setGapNoteDraft(current.gapNote ?? '')
    setScopeDraft(current.limitedScopeConfirmed)
    setUnsavedChanges(false)
  }

  const refreshUnsaved = (
    nextSections: Record<ReportSection, string>,
    nextGapNote: string,
    nextScope: boolean,
  ) => {
    const current = engine.getReport()
    const changed =
      REPORT_SECTION_ORDER.some(
        (section) =>
          nextSections[section] !== (getReportFieldText(current, section) ?? ''),
      ) ||
      nextGapNote !== (current.gapNote ?? '') ||
      nextScope !== current.limitedScopeConfirmed
    setUnsavedChanges(changed, changed ? '日报草稿有未保存修改' : null)
  }

  const onSectionTextChange = (value: string) => {
    const next = { ...sectionDrafts, [selectedSection]: value }
    setSectionDrafts(next)
    refreshUnsaved(next, gapNoteDraft, scopeDraft)
  }

  const onGapNoteChange = (value: string) => {
    setGapNoteDraft(value)
    refreshUnsaved(sectionDrafts, value, scopeDraft)
  }

  const saveSelectedSection = () => {
    const result = engine.editReportDraft(session, {
      section: selectedSection,
      text: sectionDrafts[selectedSection],
    })
    if (result.ok) syncFormFromReport()
    bump()
  }

  const saveGapNote = () => {
    const result = engine.editReportGapNote(session, { text: gapNoteDraft })
    if (result.ok) syncFormFromReport()
    bump()
  }

  const toggleLimitedScope = () => {
    const next = !scopeDraft
    setScopeDraft(next)
    const result = engine.setLimitedScopeConfirmed(session, { confirmed: next })
    if (result.ok) {
      syncFormFromReport()
    } else {
      setScopeDraft(engine.getReport().limitedScopeConfirmed)
    }
    bump()
  }

  const runValidate = () => {
    const result = engine.validateReportDraft(session)
    if (result.ok) syncFormFromReport()
    bump()
  }

  const runConfirm = () => {
    const result = engine.confirmReportSnapshot(session)
    if (result.ok) {
      setConfirmedReportSnapshots([...engine.getConfirmations()])
    }
    bump()
  }

  const runSubmit = (twice: boolean) => {
    if (!engine.localIsCurrent()) {
      window.alert('日报在另一页面已更新，请刷新后核对回执。')
      return
    }
    const first = engine.submitConfirmedReport(session)
    if (twice && first.ok) {
      engine.submitConfirmedReport(session)
    }
    bump()
  }

  const runReceipt = () => {
    engine.queryReportReceipt(session)
    bump()
  }

  const runCorrection = () => {
    const result = engine.createReportCorrection(session)
    if (result.ok) syncFormFromReport()
    setPreviewOpen(false)
    bump()
  }

  const runReset = () => {
    const result = engine.resetToDraft(session)
    if (result.ok) syncFormFromReport()
    setPreviewOpen(false)
    bump()
  }

  const runTakeover = () => {
    const result = engine.takeOverHistoricalReport(session, {
      reason: takeoverReason,
      currentBusinessDate: seed.businessDate,
    })
    if (result.ok) {
      syncFormFromReport()
      setTakeoverReason('')
    }
    bump()
  }

  const runBranch = (key: ReportOutcomeBranchKey) => {
    const result = engine.activateBranch(session, key)
    if (result.ok) syncFormFromReport()
    setPreviewOpen(false)
    bump()
  }

  const sourceOf = (section: ReportSection) => getReportField(report, section)?.source ?? 'manual'
  const fieldFilled = (section: ReportSection) => getReportFieldText(report, section) !== null
  const requiredSections: readonly ReportSection[] = ['overview', 'actions_taken', 'pending_items']
  const missingCount = REPORT_SECTION_ORDER.filter((section) => !fieldFilled(section)).length

  const goValidate = () => {
    runValidate()
    if (engine.getReport().state === 'awaiting_confirmation') setStep('preview')
  }
  const goConfirm = () => {
    runConfirm()
    if (engine.getReport().state === 'ready') setStep('submit')
  }
  const confirmedReset = () => {
    if (window.confirm('确定要重置为预置草稿吗？当前填写与提交记录会被清空。')) runReset()
  }
  const confirmedBranch = (key: ReportOutcomeBranchKey) => {
    if (window.confirm('演练该分支会覆盖当前日报的填写与提交状态，继续吗？')) {
      runBranch(key)
      setDrawerOpen(false)
    }
  }

  const STEPS: readonly { id: 'fill' | 'preview' | 'submit'; label: string }[] = [
    { id: 'fill', label: '① 填写今日内容' },
    { id: 'preview', label: '② 预览并确认' },
    { id: 'submit', label: '③ 提交与回执' },
  ]

  const primaryHint =
    step === 'fill'
      ? canValidate
        ? missingCount > 0
          ? `还有 ${missingCount} 项未填，可先检查看哪些必填缺失`
          : '内容已齐，点击检查进入确认'
        : '当前状态不可编辑'
      : step === 'preview'
        ? canConfirm
          ? '确认后内容锁定，再改一个字需重新确认'
          : state === 'draft'
            ? '内容已被修改，请先回到第①步点“检查”'
            : '当前身份或状态不能确认'
        : canSubmit
          ? '提交后审批在 OA 内完成，这里不会显示“已通过”'
          : state === 'submitted'
            ? '已提交成功，等待 OA 审批'
            : state === 'submission_unknown' ? '请先查询回执' : state === 'failed' ? '请先处理拒绝原因' : '请先完成确认'

  return (
    <div className="flex h-full min-h-0 flex-col px-8 py-5">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">店长日报</h1>
          <p className="mt-1 text-sm text-stone-500">
            {store?.name.replace('合成·', '') ?? report.storeId} · 业务日 {report.businessDate}
            <span className="ml-3 text-stone-400">{APPROVAL_LABELS[report.oaApproval]}</span>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-sm font-medium ${STATE_CHIP_CLASS[state]}`}
          >
            {REPORT_STATE_LABELS[state]}
          </span>
          {canEditContent && <VoiceDraft key={session.actorId + report.reportId} append={(section,text)=>{
            const value = [sectionDrafts[section],text].filter(Boolean).join('\n')
            if (value.length>REPORT_MAX_SECTION_LENGTH || useDemoStore.getState().hasUnsavedChanges) return false
            setStep('fill')
            setSelectedSection(section)
            const next = {...sectionDrafts,[section]:value}
            setSectionDrafts(next)
            refreshUnsaved(next,gapNoteDraft,scopeDraft)
            return true
          }}/>}
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setDrawerOpen(true)}>
            演示与系统记录
          </button>
        </div>
      </header>

      <nav className="mt-4 flex shrink-0 items-center gap-2 border-b border-stone-200 pb-3" aria-label="日报步骤">
        {STEPS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setStep(item.id)}
            className={[
              'rounded-full px-4 py-1.5 text-sm font-medium transition',
              step === item.id
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-500 ring-1 ring-stone-200 hover:text-stone-800',
            ].join(' ')}
          >
            {item.label}
          </button>
        ))}
        <p className="ml-auto max-w-md truncate text-sm text-stone-600">{engine.canRetryCurrent() ? 'OA 明确未接收，可用原确认同键重试。' : REPORT_STATE_GUIDANCE[state]}</p>
      </nav>

      {lastFailure !== null ? (
        <section className="mt-3 shrink-0">
          <ServiceErrorBanner
            code={lastFailure.error}
            message={lastFailure.message}
            requestId={lastFailure.requestId}
            details={lastFailure.details as unknown as Record<string, unknown> | undefined}
            actions={
              lastFailure.error === 'SUBMISSION_UNKNOWN' && canReceipt ? (
                <button type="button" className={PRIMARY_BUTTON} onClick={runReceipt}>
                  先查回执
                </button>
              ) : null
            }
          />
        </section>
      ) : null}
      {notice !== null ? (
        <p className="mt-3 shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-900">
          {notice}
        </p>
      ) : null}

      <section className="mt-4 min-h-0 flex-1">
        {step === 'fill' ? (
          <div className="grid h-full min-h-0 grid-cols-[15rem_minmax(0,1fr)] gap-5">
            <ul className="min-h-0 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-3">
              {REPORT_SECTION_ORDER.map((section) => {
                const filled = fieldFilled(section)
                const active = selectedSection === section
                return (
                  <li key={section}>
                    <button
                      type="button"
                      onClick={() => setSelectedSection(section)}
                      className={[
                        'flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm',
                        active ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100',
                      ].join(' ')}
                    >
                      <span>
                        {REPORT_SECTION_LABELS[section]}
                        {requiredSections.includes(section) ? (
                          <span className={active ? 'ml-1 text-amber-300' : 'ml-1 text-rose-500'}>*</span>
                        ) : null}
                      </span>
                      <span className={filled ? (active ? 'text-emerald-300' : 'text-emerald-600') : active ? 'text-amber-300' : 'text-amber-600'}>
                        {filled ? '✓' : '待填'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="flex min-h-0 flex-col rounded-2xl border border-stone-200 bg-white p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-stone-900">
                  {REPORT_SECTION_LABELS[selectedSection]}
                </h2>
                <span className="text-xs text-stone-400">
                  来源：{SOURCE_LABELS[sourceOf(selectedSection)]}
                  <span className="ml-3 tabular-nums">
                    {sectionDrafts[selectedSection].length} / {REPORT_MAX_SECTION_LENGTH}
                  </span>
                </span>
              </div>
              <textarea
                className="mt-3 min-h-0 w-full flex-1 resize-none rounded-lg border border-stone-300 px-3 py-2 text-sm leading-6 text-stone-900 disabled:bg-stone-50 disabled:text-stone-400"
                value={sectionDrafts[selectedSection]}
                disabled={!canEditContent}
                onChange={(event) => onSectionTextChange(event.target.value)}
                placeholder="可留空；留空表示这一项缺口，系统不会自动填“无”。"
              />
              <div className="mt-3 flex shrink-0 flex-wrap items-center gap-3">
                <button
                  type="button"
                  className={SECONDARY_BUTTON}
                  onClick={saveSelectedSection}
                  disabled={
                    !canEditContent ||
                    sectionDrafts[selectedSection].length > REPORT_MAX_SECTION_LENGTH ||
                    sectionDrafts[selectedSection] === (getReportFieldText(report, selectedSection) ?? '')
                  }
                >
                  保存本项
                </button>
                <details className="text-sm text-stone-600">
                  <summary className="cursor-pointer select-none">
                    今天没有采集数据？填写“范围有限”说明
                  </summary>
                  <div className="mt-2 space-y-2">
                    <textarea
                      className="min-h-16 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 disabled:bg-stone-50"
                      value={gapNoteDraft}
                      disabled={!canEditContent}
                      onChange={(event) => onGapNoteChange(event.target.value)}
                      placeholder="例如：今天录音设备离线，本日报仅基于人工记录"
                    />
                    <div className="flex items-center gap-3">
                      <button type="button" className={SECONDARY_BUTTON} onClick={saveGapNote} disabled={!canEditContent}>
                        保存说明
                      </button>
                      <label className="inline-flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="h-4 w-4"
                          checked={scopeDraft}
                          disabled={!canEditContent}
                          onChange={toggleLimitedScope}
                        />
                        确认本次范围有限
                      </label>
                    </div>
                  </div>
                </details>
              </div>
            </div>
          </div>
        ) : null}

        {step === 'preview' ? (
          <div className="grid h-full min-h-0 grid-cols-2 gap-4">
            <div className="col-span-2 flex items-center justify-between rounded-xl border border-stone-200 bg-white px-5 py-3">
              <p className="text-sm text-stone-700">
                将发送：{store?.name.replace('合成·', '') ?? report.storeId} · {report.businessDate}
                <span className="ml-3 text-stone-400">范围有限：{report.limitedScopeConfirmed ? '已声明' : '未声明'}</span>
              </p>
              <p className="text-xs text-stone-400">
                {confirmation !== null ? '当前版本已确认并锁定' : '尚未确认'}
              </p>
            </div>
            <div className="col-span-2 grid min-h-0 grid-cols-2 gap-3 overflow-y-auto pr-1">
              {REPORT_SECTION_ORDER.map((section) => (
                <article key={section} className="rounded-xl border border-stone-200 bg-white p-4">
                  <h3 className="text-sm font-semibold text-stone-900">{REPORT_SECTION_LABELS[section]}</h3>
                  <p className="mt-1.5 whitespace-pre-line text-sm leading-6 text-stone-700">
                    {getReportFieldText(report, section) ?? '（未填写）'}
                  </p>
                </article>
              ))}
            </div>
          </div>
        ) : null}

        {step === 'submit' ? (
          <div className="grid h-full min-h-0 grid-cols-2 gap-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="text-lg font-semibold text-stone-900">提交结果</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-stone-500">提交结果</dt>
                  <dd className="font-medium text-stone-900">
                    {currentSubmission === null ? '尚未提交' : SUBMISSION_RESULT_LABELS[currentSubmission.result]}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-500">OA 单号</dt>
                  <dd className="text-stone-900">{currentSubmission?.oaRecordId ?? '—'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-500">OA 审批</dt>
                  <dd className="text-stone-900">{APPROVAL_LABELS[report.oaApproval]}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-500">尝试次数</dt>
                  <dd className="tabular-nums text-stone-900">{currentSubmission?.attempt ?? 0}</dd>
                </div>
              </dl>
              <p className="mt-5 border-t border-stone-100 pt-3 text-xs leading-5 text-stone-500">
                本系统只负责把日报送到 OA；审批在 OA 内完成，这里不会显示“审批通过”。
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="text-lg font-semibold text-stone-900">需要时的操作</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className={SECONDARY_BUTTON} onClick={runReceipt} disabled={!canReceipt}>
                  查回执
                </button>
                <button type="button" className={SECONDARY_BUTTON} onClick={runCorrection} disabled={!canCorrect}>
                  创建更正稿
                </button>
              </div>
              <p className="mt-4 text-xs leading-5 text-stone-500">
                提交结果未知时，只能先查回执，不能直接重发，避免产生两张单。
                只有回执明确“未收到”，才会开放重试。
              </p>
            </div>
          </div>
        ) : null}
      </section>

      <footer className="mt-4 flex shrink-0 items-center justify-between gap-4 border-t border-stone-200 pt-4">
        <p className="text-sm text-stone-500">{primaryHint}</p>
        <div className="flex items-center gap-2">
          {step === 'fill' ? (
            <button type="button" className={PRIMARY_BUTTON} onClick={goValidate} disabled={!canValidate}>
              检查并进入下一步
            </button>
          ) : null}
          {step === 'preview' ? (
            <>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setStep('fill')}>
                返回修改
              </button>
              <button type="button" className={PRIMARY_BUTTON} onClick={goConfirm} disabled={!canConfirm}>
                确认这一版
              </button>
            </>
          ) : null}
          {step === 'submit' ? (
            <button type="button" className={PRIMARY_BUTTON} onClick={() => runSubmit(false)} disabled={!canSubmit}>
              {state === 'failed' ? '重试提交' : '提交到 OA'}
            </button>
          ) : null}
        </div>
      </footer>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-stone-950/40" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-stone-200 bg-stone-50 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-stone-900">演示与系统记录</h2>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setDrawerOpen(false)}>
                关闭
              </button>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              以下内容用于路演演示与追溯，不属于店长日常填写流程。
            </p>

            <h3 className="mt-5 text-sm font-semibold text-stone-900">演示：十种提交结果</h3>
            <div className="mt-2 space-y-2">
              {REPORT_OUTCOME_FIXTURES.map((fixture) => (
                <article
                  key={fixture.key}
                  className={`rounded-xl border bg-white p-3 ${activeBranch === fixture.key ? 'border-stone-900' : 'border-stone-200'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-stone-900">{fixture.title}</h4>
                    <button
                      type="button"
                      className={SECONDARY_BUTTON}
                      onClick={() => confirmedBranch(fixture.key)}
                      disabled={!hasEditCapability}
                    >
                      演练
                    </button>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-stone-600">{fixture.whatHappened}</p>
                  <p className="text-xs leading-5 text-stone-400">下一步：{fixture.nextStep}</p>
                </article>
              ))}
            </div>

            <h3 className="mt-6 text-sm font-semibold text-stone-900">接任与历史补填</h3>
            <input
              className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-100"
              value={takeoverReason}
              disabled={!canTakeover}
              onChange={(event) => setTakeoverReason(event.target.value)}
              placeholder="接任或补填原因，例如：接任店长补填上一班"
            />
            <button
              type="button"
              className={`${SECONDARY_BUTTON} mt-2`}
              onClick={runTakeover}
              disabled={!canTakeover || takeoverReason.trim() === ''}
            >
              接手并继续编辑
            </button>

            <h3 className="mt-6 text-sm font-semibold text-stone-900">其他演示操作</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => runSubmit(true)}
                disabled={!canSubmit || state !== 'ready'}
                title="连续触发两次，第二次应命中同一幂等键"
              >
                模拟双击提交
              </button>
              <button type="button" className={SECONDARY_BUTTON} onClick={confirmedReset} disabled={!hasEditCapability}>
                重置为预置草稿
              </button>
            </div>

            <details className="mt-6 rounded-xl border border-stone-200 bg-white p-3 text-xs text-stone-600">
              <summary className="cursor-pointer text-sm font-semibold text-stone-900">系统记录（技术详情）</summary>
              <dl className="mt-2 space-y-1 font-mono text-[11px] leading-5">
                <div>reportId：{report.reportId}</div>
                <div>revision：{report.revision}</div>
                <div>模板：{report.templateVersion}</div>
                <div>confirmationId：{report.confirmationId ?? '—'}</div>
                <div>submissionId：{report.currentSubmissionId ?? '—'}</div>
                <div>idempotencyKey：{idempotencyKey}</div>
                <div>payloadHash：{currentSubmission?.payloadHash ?? confirmation?.payloadHash ?? '—'}</div>
                <div>
                  确认快照 / 提交尝试：{engine.getConfirmations().length} / {engine.getSubmissions().length}
                </div>
              </dl>
            </details>

            <ul className="mt-5 space-y-1 text-xs leading-5 text-stone-400">
              {dayData.notes.map((note) => (
                <li key={note}>· {note}</li>
              ))}
              <li>· 本页只覆盖日报提交与回执；顾客投诉回执属于另一条链路，不在这里处理。</li>
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  )
}

export default DailyReportPage
