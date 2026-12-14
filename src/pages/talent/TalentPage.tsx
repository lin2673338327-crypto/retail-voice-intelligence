import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  DataStateBadge,
  GapExplainer,
  PrototypeTag,
  ServiceErrorBanner,
} from '../../components/common'
import type { Grade, TalentReviewState } from '../../domain'
import {
  TALENT_ACCESS_DENIED_MESSAGE,
  TALENT_DENIAL_DEMOS,
  TALENT_GRADE_BOUNDARY_SAMPLES,
  TALENT_REVIEW_STATE_LABELS,
  TALENT_REVIEW_TRANSITIONS,
  TALENT_ZERO_VS_NULL_SAMPLES,
  evaluateTalentAccess,
  explainTalentDenial,
  formatScore,
  loadTalentPage,
  submitTalentReview,
  type TalentAccessEvaluation,
  type TalentCalculation,
  type TalentCaseProjection,
  type TalentCaseSummary,
  type TalentDenialDemo,
  type TalentEvidenceProjection,
  type TalentInputRow,
  type TalentResultInputProjection,
  type TalentReviewActionInput,
  type TalentPageProjection,
  type TalentReviewProjection,
  type TalentReviewRecord,
  type TalentReviewStateContext,
} from '../../service/talent'
import { createDemoRequestContext, useDemoStore } from '../../stores/useDemoStore'

const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300'
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:text-stone-400'
const GRADE_OPTIONS: readonly Grade[] = ['A', 'B', 'C', 'D']

const DEMO_GROUP_LABELS: Readonly<Record<TalentDenialDemo['group'], string>> = {
  identity: '身份拒绝',
  boundary: '边界拒绝',
}

function SectionHeading({ index, label, hint }: { index: string; label: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-sm font-semibold text-stone-900">
        <span className="mr-2 text-xs font-medium tracking-[0.2em] text-stone-400">{index}</span>
        {label}
      </h3>
      {hint ? <p className="text-xs text-stone-500">{hint}</p> : null}
    </div>
  )
}

interface CaseListProps {
  cases: readonly TalentCaseSummary[]
  selectedId: string | null
  onSelect: (caseId: string) => void
}

function CaseList({ cases, selectedId, onSelect }: CaseListProps) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1">
      {cases.map((item) => {
        const active = item.caseId === selectedId
        return (
          <button
            key={item.caseId}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(item.caseId)}
            className={[
              'min-w-[15rem] shrink-0 rounded-xl border px-4 py-2.5 text-left transition',
              active
                ? 'border-stone-900 bg-white shadow-sm'
                : 'border-stone-200 bg-white/60 hover:bg-white',
            ].join(' ')}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium text-stone-900">{item.kindLabel}</span>
              {item.badgeState === null ? (
                <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
                  完整
                </span>
              ) : (
                <DataStateBadge state={item.badgeState} label={item.badgeLabel ?? undefined} />
              )}
            </div>
            <p className="mt-2 text-xs text-stone-500">
              {item.employeeName} · {item.storeName}
            </p>
            <p className="mt-1 text-xs tabular-nums text-stone-500">
              结论 {item.gradeLabel} · 复核 {item.reviewStateLabel}
            </p>
          </button>
        )
      })}
    </div>
  )
}

function EligibilitySection({ calculation }: { calculation: TalentCalculation }) {
  const { eligibility } = calculation
  return (
    <section className="mt-8">
      <SectionHeading index="01" label="资格门槛" hint={eligibility.summary} />
      <ul className="mt-3 grid gap-2 md:grid-cols-3">
        {eligibility.criteria.map((criterion) => (
          <li
            key={criterion.key}
            className={[
              'rounded-lg border px-3 py-2 text-sm',
              criterion.passed
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-rose-200 bg-rose-50/50',
            ].join(' ')}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-stone-900">{criterion.label}</span>
              <span className={criterion.passed ? 'text-emerald-700' : 'text-rose-700'}>
                {criterion.passed ? '✓ 通过' : '✕ 未过'}
              </span>
            </div>
            <p className="mt-1 text-xs text-stone-600">
              实际 {criterion.actual} · 要求 {criterion.threshold}
            </p>
            <p className="mt-1 text-[11px] leading-5 text-stone-500">{criterion.note}</p>
          </li>
        ))}
      </ul>
      {eligibility.gap !== null ? (
        <div className="mt-3">
          <GapExplainer title="为什么不出分" gap={eligibility.gap} />
        </div>
      ) : null}
    </section>
  )
}

function InputsSection({ rows }: { rows: readonly TalentInputRow[] }) {
  return (
    <section className="mt-8">
      <SectionHeading index="02" label="原始输入" hint="仅展示当前身份有权读取的逐项输入" />
      <div className="mt-3 overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-xs text-stone-500">
              <th className="px-4 py-2 text-left font-medium">维度</th>
              <th className="px-4 py-2 text-left font-medium">原值</th>
              <th className="px-4 py-2 text-left font-medium">说明</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="border-b border-stone-100 last:border-0">
                <td className="px-4 py-2 text-stone-600">{row.label}</td>
                <td className="px-4 py-2 tabular-nums text-stone-900">{row.value}</td>
                <td className="px-4 py-2 text-xs text-stone-500">{row.note ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function CalculationSection({ calculation }: { calculation: TalentCalculation }) {
  return (
    <section className="mt-8">
      <SectionHeading
        index="03"
        label="纯公式复算"
        hint={`公式版本 ${calculation.formulaVersion}`}
      />
      <div className="mt-3 overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-xs text-stone-500">
              <th className="px-3 py-2 text-left font-medium">项</th>
              <th className="px-3 py-2 text-left font-medium">算式</th>
              <th className="px-3 py-2 text-right font-medium">值</th>
            </tr>
          </thead>
          <tbody>
            {calculation.steps.map((step) => (
              <tr key={step.key} className="border-b border-stone-100 last:border-0">
                <td className="px-3 py-2 font-medium text-stone-900">{step.label}</td>
                <td className="px-3 py-2">
                  <p className="font-mono text-xs leading-5 text-stone-700">{step.expression}</p>
                  {step.nullReason !== null ? (
                    <p className="mt-1 text-[11px] text-rose-700">{step.nullReason}</p>
                  ) : null}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-stone-900">
                  {step.displayValue}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {calculation.nullReasons.length > 0 ? (
        <ul className="mt-3 space-y-1 text-xs text-rose-700">
          {calculation.nullReasons.map((reason) => (
            <li key={reason}>· {reason}</li>
          ))}
        </ul>
      ) : null}

      {calculation.gradeBasis !== null ? (
        <p className="mt-3 rounded-lg bg-stone-100 px-3 py-2 text-xs leading-5 text-stone-700">
          {calculation.gradeBasis}；最终结论 {formatScore(calculation.final)} /{' '}
          {calculation.suggestedGrade ?? '—'}。
        </p>
      ) : null}

      {calculation.verification !== null ? (
        <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-stone-900">
              复算校验：{calculation.verification.summary}
            </p>
            <span
              className={[
                'rounded-full border px-2 py-0.5 text-xs font-medium',
                calculation.verification.allPassed
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900',
              ].join(' ')}
            >
              {calculation.verification.allPassed ? '全部一致' : '存在差异'}
            </span>
          </div>
          <ul className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            {calculation.verification.checks.map((check) => (
              <li
                key={check.key}
                className="flex items-center justify-between gap-2 rounded-lg border border-stone-100 px-2 py-1.5"
              >
                <span className="text-stone-600">
                  {check.label} · 期望 {check.expected} / 实算 {check.actual}
                </span>
                <span
                  className={check.passed ? 'text-emerald-700' : 'text-rose-700'}
                  aria-label={check.passed ? '一致' : '不一致'}
                >
                  {check.passed ? '✓' : '✕'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-3 text-xs text-stone-500">
          {calculation.dataState === 'insufficient_evidence'
            ? '资格不足，不参与复算校验；不以旧等级或其它样例替代。'
            : '资料不完整，暂不参与复算校验；未知项不补 0。'}
        </p>
      )}
    </section>
  )
}

function ResultInputsSection({
  resultInputs,
}: {
  resultInputs: readonly TalentResultInputProjection[]
}) {
  return (
    <section className="mt-8">
      <SectionHeading index="04" label="结果输入与 0 / null" hint="0 是完整观测，null 是未知；两者不同" />
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {resultInputs.map((input) => (
          <article
            key={input.key}
            className="rounded-xl border border-stone-200 bg-white px-4 py-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-stone-900">{input.label}</p>
              {input.dataState !== null ? (
                <DataStateBadge state={input.dataState} detail={input.metricStatus} />
              ) : (
                <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-xs text-stone-600">
                  已取得
                </span>
              )}
            </div>
            <p className="mt-2 text-sm tabular-nums text-stone-900">
              原值 {input.valueLabel} · 得分 {input.scoreLabel}
            </p>
            <p className="mt-1 font-mono text-xs leading-5 text-stone-600">{input.expression}</p>
            <p className="mt-1 text-[11px] leading-5 text-stone-500">{input.note}</p>
          </article>
        ))}
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {TALENT_ZERO_VS_NULL_SAMPLES.map((sample) => (
          <div
            key={sample.key}
            className="rounded-lg bg-stone-100 px-3 py-2 text-xs leading-5 text-stone-600"
          >
            <p className="font-medium text-stone-900">{sample.title}</p>
            <p className="mt-1">
              {sample.valueLabel} → {sample.scoreLabel}；{sample.description}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}

function GradeBoundarySection() {
  return (
    <section className="mt-8">
      <SectionHeading index="05" label="档位边界" hint="按未四舍五入值判定，展示保留一位小数" />
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {TALENT_GRADE_BOUNDARY_SAMPLES.map((sample) => (
          <div
            key={sample.score}
            className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs"
          >
            <p className="font-mono text-sm tabular-nums text-stone-900">
              {sample.score} → {sample.grade}
            </p>
            <p className="mt-1 text-[11px] leading-5 text-stone-500">{sample.note}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

function EvidenceSection({ evidence }: { evidence: TalentEvidenceProjection }) {
  return (
    <section className="mt-8">
      <SectionHeading
        index="06"
        label="证据与反例"
        hint={`不同会议证据 ${evidence.distinctMeetingCount} 条`}
      />
      {evidence.accessible ? (
        <div className="mt-3 rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs font-medium text-stone-500">支持证据</p>
          {evidence.support.length === 0 ? (
            <p className="mt-1 text-sm text-stone-500">暂无可展开的证据。</p>
          ) : (
            <ul className="mt-2 space-y-1 text-sm text-stone-700">
              {evidence.support.map((item) => (
                <li key={item.meetingId}>· {item.label}</li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-stone-500">反向依据：{evidence.counterMessage}</p>
          <p className="mt-1 text-[11px] leading-5 text-stone-400">{evidence.ruleNote}</p>
        </div>
      ) : (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 text-xs leading-5 text-amber-900">
          {evidence.lockedReason}
        </p>
      )}
    </section>
  )
}

type ReviewFeedback =
  | { readonly ok: true; readonly record: TalentReviewRecord }
  | {
      readonly ok: false
      readonly code: string
      readonly message: string
      readonly requestId: string
    }

interface ReviewSectionProps {
  calculation: TalentCalculation
  review: TalentReviewProjection
  evidence: TalentEvidenceProjection
}

function ReviewSection({ calculation, review, evidence }: ReviewSectionProps) {
  const [targetState, setTargetState] = useState<TalentReviewState>(
    review.allowedNextStates[0] ?? 'needs_reassessment',
  )
  const [reason, setReason] = useState('')
  const [evidenceIds, setEvidenceIds] = useState<string[]>(() =>
    evidence.support.slice(0, 3).map((item) => item.meetingId),
  )
  const [gradeOverride, setGradeOverride] = useState<Grade | ''>('')
  const [feedback, setFeedback] = useState<ReviewFeedback | null>(null)

  const hasGrade = calculation.suggestedGrade !== null
  const distinctEvidence = new Set(evidenceIds).size
  const evidenceCountOk =
    distinctEvidence >= review.minEvidence && distinctEvidence <= review.maxEvidence
  const blocked = review.evidenceExpired || (targetState === 'reviewed' && !hasGrade)

  const clearFeedback = () => setFeedback(null)

  const changeTarget = (next: TalentReviewState) => {
    clearFeedback()
    setTargetState(next)
  }

  const toggleEvidence = (meetingId: string) => {
    clearFeedback()
    setEvidenceIds((current) =>
      current.includes(meetingId)
        ? current.filter((id) => id !== meetingId)
        : [...current, meetingId],
    )
  }

  const submit = () => {
    const context: TalentReviewStateContext = {
      currentState: review.effectiveState,
      originalScore: review.preset?.originalScore ?? calculation.final,
      originalGrade: review.preset?.originalGrade ?? calculation.suggestedGrade,
      suggestedGrade: calculation.suggestedGrade,
      evidenceExpired: review.evidenceExpired,
      currentRevision: review.preset?.revision ?? 0,
    }
    const action: TalentReviewActionInput = {
      targetState,
      reason,
      evidenceMeetingIds: evidenceIds,
      confirmedGrade: gradeOverride === '' ? undefined : gradeOverride,
    }
    const result = submitTalentReview(createDemoRequestContext(), context, action)
    if (result.ok) {
      setFeedback({ ok: true, record: result.data })
    } else {
      setFeedback({
        ok: false,
        code: result.error,
        message: result.message,
        requestId: result.requestId,
      })
    }
  }

  return (
    <section className="mt-8">
      <SectionHeading
        index="07"
        label="人工复核"
        hint={`状态机当前 ${review.stateLabel} · 证据有效期至 ${review.evidenceExpiresAt.slice(0, 10)}`}
      />

      {review.suspensionReason !== null ? (
        <p className="mt-3 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs leading-5 text-orange-900">
          {review.suspensionReason}
        </p>
      ) : null}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-stone-900">预置复核记录</p>
            {review.preset !== null ? <PrototypeTag kind="preset" /> : null}
          </div>
          {review.preset !== null ? (
            <dl className="mt-3 space-y-1.5 text-xs leading-5 text-stone-600">
              <div className="flex justify-between gap-2">
                <dt>原建议</dt>
                <dd className="tabular-nums text-stone-900">
                  {formatScore(review.preset.originalScore)} / {review.preset.originalGrade ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>确认结果</dt>
                <dd className="tabular-nums text-stone-900">
                  {formatScore(review.preset.confirmedScore)} /{' '}
                  {review.preset.confirmedGrade ?? '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>原状态 → 现状态</dt>
                <dd className="text-stone-900">
                  {TALENT_REVIEW_STATE_LABELS[review.preset.originalState]} →{' '}
                  {TALENT_REVIEW_STATE_LABELS[review.preset.currentState]}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>操作者 / 时间</dt>
                <dd className="text-stone-900">
                  {review.preset.operatorId} · {review.preset.decidedAt.slice(0, 16).replace('T', ' ')}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt>证据</dt>
                <dd className="text-right text-stone-900">
                  {review.preset.evidenceMeetingIds.join('、') || '—'}
                </dd>
              </div>
              <div className="border-t border-stone-100 pt-2 text-[11px] leading-5 text-stone-500">
                {review.preset.reason}
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-xs leading-5 text-stone-500">
              当前没有可展示的预置复核记录。
            </p>
          )}
          <p className="mt-3 border-t border-stone-100 pt-2 text-[11px] leading-5 text-stone-500">
            {review.note}
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-sm font-medium text-stone-900">状态流转约束</p>
          <ul className="mt-2 space-y-1 text-xs leading-5 text-stone-600">
            {(Object.keys(TALENT_REVIEW_TRANSITIONS) as TalentReviewState[]).map((state) => (
              <li key={state}>
                <span
                  className={state === review.effectiveState ? 'font-medium text-stone-900' : ''}
                >
                  {TALENT_REVIEW_STATE_LABELS[state]}
                </span>
                {' → '}
                {TALENT_REVIEW_TRANSITIONS[state].length > 0
                  ? TALENT_REVIEW_TRANSITIONS[state]
                      .map((next) => TALENT_REVIEW_STATE_LABELS[next])
                      .join(' / ')
                  : '无'}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-5 text-stone-500">
            允许的下一步：
            {review.allowedNextStates.map((state) => TALENT_REVIEW_STATE_LABELS[state]).join(' / ') ||
              '无'}
            。转「已复核」必须携带 {review.minEvidence}～{review.maxEvidence} 条来自不同会议的证据。
          </p>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-stone-200 bg-white p-4">
        <label
          className="block text-xs font-medium text-stone-500"
          htmlFor="talent-review-target"
        >
          目标状态
        </label>
        <select
          id="talent-review-target"
          value={targetState}
          disabled={review.evidenceExpired}
          onChange={(event) => changeTarget(event.target.value as TalentReviewState)}
          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 disabled:bg-stone-100"
        >
          {review.allowedNextStates.map((state) => (
            <option key={state} value={state}>
              {TALENT_REVIEW_STATE_LABELS[state]}
            </option>
          ))}
        </select>

        <div className="mt-3">
          <p className="text-xs font-medium text-stone-500">
            关联证据（{distinctEvidence} 条，要求 {review.minEvidence}～{review.maxEvidence} 条不同会议）
          </p>
          {evidence.accessible && evidence.support.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {evidence.support.map((item) => {
                const checked = evidenceIds.includes(item.meetingId)
                return (
                  <label
                    key={item.meetingId}
                    className={[
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs',
                      checked
                        ? 'border-stone-900 bg-stone-900 text-white'
                        : 'border-stone-300 text-stone-600',
                    ].join(' ')}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      onChange={() => toggleEvidence(item.meetingId)}
                    />
                    {item.label}
                  </label>
                )
              })}
            </div>
          ) : (
            <p className="mt-1 text-xs leading-5 text-amber-800">
              {evidence.lockedReason ?? '当前没有可关联的证据。'}
            </p>
          )}
          {targetState === 'reviewed' && !evidenceCountOk ? (
            <p className="mt-1 text-[11px] text-rose-700">
              转「已复核」需选择 {review.minEvidence}～{review.maxEvidence} 条不同会议证据；提交时也会再次校验。
            </p>
          ) : null}
        </div>

        {hasGrade ? (
          <div className="mt-3">
            <label
              className="block text-xs font-medium text-stone-500"
              htmlFor="talent-review-grade"
            >
              人工调级（可选，不改则沿用建议档）
            </label>
            <select
              id="talent-review-grade"
              value={gradeOverride}
              onChange={(event) => {
                clearFeedback()
                setGradeOverride(event.target.value as Grade | '')
              }}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
            >
              <option value="">沿用建议 {calculation.suggestedGrade}</option>
              {GRADE_OPTIONS.map((grade) => (
                <option key={grade} value={grade}>
                  {grade} 档
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="mt-3">
          <label
            className="block text-xs font-medium text-stone-500"
            htmlFor="talent-review-reason"
          >
            理由 / 重审原因
          </label>
          <textarea
            id="talent-review-reason"
            value={reason}
            rows={2}
            onChange={(event) => {
              clearFeedback()
              setReason(event.target.value)
            }}
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
            placeholder="转待重审或人工调级时必填"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={PRIMARY_BUTTON} onClick={submit} disabled={blocked}>
            提交复核
          </button>
          {blocked ? (
            <span className="text-[11px] text-stone-500">
              {review.evidenceExpired
                ? '证据已过期，评级暂停，不能继续确认或调级。'
                : '当前没有可复核的建议等级。'}
            </span>
          ) : null}
        </div>

        {feedback !== null ? (
          feedback.ok ? (
            <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-900">
              <p className="text-sm font-medium">已生成复核记录（演示，不写入种子）</p>
              <p className="mt-1">
                {TALENT_REVIEW_STATE_LABELS[feedback.record.originalState]} →{' '}
                {TALENT_REVIEW_STATE_LABELS[feedback.record.currentState]} · 确认{' '}
                {formatScore(feedback.record.confirmedScore)} /{' '}
                {feedback.record.confirmedGrade ?? '—'} · 版本 {feedback.record.revision}
              </p>
              <p className="mt-1">
                操作者 {feedback.record.operatorId} · 证据{' '}
                {feedback.record.evidenceMeetingIds.join('、') || '—'} ·{' '}
                {feedback.record.decidedAt.slice(0, 16).replace('T', ' ')}
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <ServiceErrorBanner
                code={feedback.code}
                message={feedback.message}
                requestId={feedback.requestId}
              />
            </div>
          )
        ) : null}
      </div>
    </section>
  )
}

function CaseDetail({ selected }: { selected: TalentCaseProjection }) {
  const [tab, setTab] = useState<'review' | 'calc' | 'rules'>('review')
  const TABS = [
    ['review', '结论与复核'],
    ['calc', '资格与算分'],
    ['rules', '规则参考'],
  ] as const
  return (
    <section className="mt-4 flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 rounded-xl border border-stone-200 bg-white px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-stone-900">
              {selected.employeeName} · {selected.storeName}
              <span className="ml-3 text-sm font-normal text-stone-500">{selected.periodLabel}</span>
            </h2>
            <p className="mt-0.5 truncate text-sm text-stone-500">{selected.note}</p>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-3xl font-semibold tabular-nums text-stone-900">
              {formatScore(selected.calculation.final)}
              <span className="ml-2 text-xl text-stone-500">{selected.calculation.suggestedGrade ?? '—'}</span>
            </p>
            {selected.badgeState === null ? (
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
                资料完整
              </span>
            ) : (
              <DataStateBadge state={selected.badgeState} label={selected.badgeLabel ?? undefined} />
            )}
            <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-xs text-stone-700">
              复核：{selected.review.stateLabel}
            </span>
          </div>
        </div>
      </div>

      <nav className="mt-3 flex shrink-0 gap-2" aria-label="人才详情切换">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={[
              'rounded-full px-4 py-1.5 text-sm font-medium transition',
              tab === id
                ? 'bg-stone-900 text-white'
                : 'bg-white text-stone-500 ring-1 ring-stone-200 hover:text-stone-800',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {tab === 'review' ? (
          <>
            <EvidenceSection evidence={selected.evidence} />
            <ReviewSection
              key={selected.caseId}
              calculation={selected.calculation}
              review={selected.review}
              evidence={selected.evidence}
            />
          </>
        ) : null}
        {tab === 'calc' ? (
          <>
            <EligibilitySection calculation={selected.calculation} />
            <CalculationSection calculation={selected.calculation} />
            <InputsSection rows={selected.inputs} />
          </>
        ) : null}
        {tab === 'rules' ? (
          <>
            <ResultInputsSection resultInputs={selected.resultInputs} />
            <GradeBoundarySection />
          </>
        ) : null}
      </div>
    </section>
  )
}

interface DenialDemosPanelProps {
  demos: readonly TalentDenialDemo[]
  selectedDemoId: string | null
  onSelect: (demoId: string) => void
  evaluation: TalentAccessEvaluation | null
}

function DenialDemosPanel({
  demos,
  selectedDemoId,
  onSelect,
  evaluation,
}: DenialDemosPanelProps) {
  const selected = demos.find((demo) => demo.id === selectedDemoId) ?? null
  const explanation = explainTalentDenial(evaluation?.reason ?? null)

  return (
    <section className="mt-8 rounded-xl border border-stone-200 bg-stone-50/60 p-4">
      <SectionHeading index="R" label="四条拒绝路径演示" hint="逐条验证统一拒绝提示" />
      <div className="mt-3 space-y-3">
        {(['identity', 'boundary'] as const).map((group) => (
          <div key={group}>
            <p className="text-xs font-medium text-stone-500">{DEMO_GROUP_LABELS[group]}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {demos
                .filter((demo) => demo.group === group)
                .map((demo) => (
                  <button
                    key={demo.id}
                    type="button"
                    aria-pressed={selectedDemoId === demo.id}
                    onClick={() => onSelect(demo.id)}
                    className={[
                      'rounded-lg border px-3 py-1.5 text-xs transition',
                      selectedDemoId === demo.id
                        ? 'border-stone-900 bg-white font-medium text-stone-900'
                        : 'border-stone-300 bg-white/70 text-stone-600 hover:bg-white',
                    ].join(' ')}
                  >
                    {demo.label}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>

      {selected === null ? (
        <p className="mt-3 text-xs text-stone-400">选择一条路径，验证返回结果。</p>
      ) : (
        <div className="mt-4 rounded-lg border border-stone-200 bg-white p-3">
          <p className="text-sm font-medium text-stone-900">
            {selected.label} · {selected.actorId}
          </p>
          <p className="mt-1 text-xs text-stone-500">{selected.summary}</p>
          {evaluation?.failure != null ? (
            <div className="mt-3">
              <ServiceErrorBanner
                code={evaluation.failure.error}
                message={evaluation.failure.message}
                requestId={evaluation.failure.requestId}
                title="统一拒绝提示"
              />
              <p className="mt-2 text-[11px] leading-5 text-stone-500">
                固定提示「{TALENT_ACCESS_DENIED_MESSAGE}」不随对象变化；此处只解释角色与授权层面的原因。
              </p>
              <div className="mt-2 rounded-lg bg-stone-50 p-3 text-xs leading-6 text-stone-600">
                <p className="font-medium text-stone-900">{explanation.title}</p>
                <p className="mt-1">{explanation.whyHidden}</p>
                <p className="mt-1">需要：{explanation.needed}</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-stone-500">未取得拒绝结果；请重试。</p>
          )}
        </div>
      )}
    </section>
  )
}

interface DeniedViewProps {
  evaluation: TalentAccessEvaluation
  demos: readonly TalentDenialDemo[]
  selectedDemoId: string | null
  onSelectDemo: (demoId: string) => void
  demoEvaluation: TalentAccessEvaluation | null
  onLoadScenario: () => void
  onSwitchTo: (actorId: string) => void
  onRetry: () => void
}

function DeniedView({
  evaluation,
  demos,
  selectedDemoId,
  onSelectDemo,
  demoEvaluation,
  onLoadScenario,
  onSwitchTo,
  onRetry,
}: DeniedViewProps) {
  const explanation = explainTalentDenial(evaluation.reason)
  const session = evaluation.session

  return (
    <section className="mt-8 max-w-4xl">
      {evaluation.failure !== null ? (
        <ServiceErrorBanner
          code={evaluation.failure.error}
          message={evaluation.failure.message}
          requestId={evaluation.failure.requestId}
          title="统一拒绝提示"
        />
      ) : null}
      <p className="mt-2 text-xs text-stone-500">
        任意拒绝路径都只返回同一句提示「{TALENT_ACCESS_DENIED_MESSAGE}」，不展示对象标题、数量、等级或是否存在。
      </p>

      <div className="mt-4 rounded-xl border border-stone-200 bg-white p-4">
        <p className="text-sm font-semibold text-stone-900">{explanation.title}</p>
        <p className="mt-2 text-sm leading-6 text-stone-600">{explanation.whyHidden}</p>
        <p className="mt-2 text-sm leading-6 text-stone-600">需要：{explanation.needed}</p>
        <p className="mt-2 text-xs leading-5 text-stone-500">{explanation.switchHint}</p>
        {session !== null ? (
          <p className="mt-2 text-xs text-stone-500">
            当前身份 {session.principal.displayName} · 角色{' '}
            {evaluation.roleLabels.join(' / ') || '—'} · 能力{' '}
            {evaluation.capabilityLabels.join(' / ') || '—'}
          </p>
        ) : (
          <p className="mt-2 text-xs text-stone-500">当前会话无法解析出有效身份。</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={PRIMARY_BUTTON} onClick={onLoadScenario}>
            载入人才专项场景（U-HQ-T）
          </button>
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => onSwitchTo('U-HQ-T')}
          >
            切换为总部人才专项
          </button>
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => onSwitchTo('U-FOUNDER-HQ')}
          >
            切换为老板兼总部专项
          </button>
          <button type="button" className={SECONDARY_BUTTON} onClick={onRetry}>
            重试
          </button>
        </div>
      </div>

      <DenialDemosPanel
        demos={demos}
        selectedDemoId={selectedDemoId}
        onSelect={onSelectDemo}
        evaluation={demoEvaluation}
      />
    </section>
  )
}

interface ReadyViewProps {
  data: TalentPageProjection
  selectedCaseId: string | null
  onSelectCase: (caseId: string) => void
  demos: readonly TalentDenialDemo[]
  selectedDemoId: string | null
  onSelectDemo: (demoId: string) => void
  demoEvaluation: TalentAccessEvaluation | null
  onLoadScenario: () => void
  onSwitchTo: (actorId: string) => void
}

function ReadyView({
  data,
  selectedCaseId,
  onSelectCase,
  demos,
  selectedDemoId,
  onSelectDemo,
  demoEvaluation,
  onLoadScenario,
  onSwitchTo,
}: ReadyViewProps) {
  if (!data.scenarioActive) {
    return (
      <section className="mt-8 max-w-3xl">
        {data.scenarioGap !== null ? (
          <GapExplainer title="场景未激活" gap={data.scenarioGap} />
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={PRIMARY_BUTTON} onClick={onLoadScenario}>
            载入人才专项场景（U-HQ-T）
          </button>
          <button
            type="button"
            className={SECONDARY_BUTTON}
            onClick={() => onSwitchTo('U-FOUNDER-HQ')}
          >
            切换为老板兼总部专项
          </button>
        </div>
        <DenialDemosPanel
          demos={demos}
          selectedDemoId={selectedDemoId}
          onSelect={onSelectDemo}
          evaluation={demoEvaluation}
        />
      </section>
    )
  }

  const selected = data.selected

  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col">
      <section className="shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-stone-900">选择要复核的人</h2>
          <span className="text-xs text-stone-400">{data.cases.length} 个样例</span>
        </div>
        <div className="mt-2">
          <CaseList
            cases={data.cases}
            selectedId={selectedCaseId}
            onSelect={onSelectCase}
          />
        </div>
      </section>

      {selected !== null ? (
        <CaseDetail selected={selected} />
      ) : (
        <p className="mt-8 text-sm text-stone-500">当前范围内没有可展示的样例。</p>
      )}

      <details className="mt-3 shrink-0 text-sm text-stone-600">
        <summary className="cursor-pointer select-none text-xs text-stone-500">演示：权限拒绝路径</summary>
        <div className="max-h-72 overflow-y-auto">
          <DenialDemosPanel
            demos={demos}
            selectedDemoId={selectedDemoId}
            onSelect={onSelectDemo}
            evaluation={demoEvaluation}
          />
        </div>
      </details>
    </div>
  )
}

export function TalentPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const switchIdentity = useDemoStore((state) => state.switchIdentity)
  const requestScenarioSwitch = useDemoStore((state) => state.requestScenarioSwitch)

  const [caseId, setCaseId] = useState<string | null>(null)
  const [demoId, setDemoId] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    setCaseId(null)
    setDemoId(null)
  }, [actorId, seed.scenarioId])

  const loadResult = useMemo(() => {
    void reloadToken
    return loadTalentPage({
      seed,
      ctx: createDemoRequestContext(),
      query: { caseId },
    })
  }, [seed, actorId, caseId, reloadToken])

  const selectedDemo =
    demoId === null
      ? null
      : (TALENT_DENIAL_DEMOS.find((demo) => demo.id === demoId) ?? null)

  const demoEvaluation = useMemo(() => {
    if (selectedDemo === null) return null
    return evaluateTalentAccess(
      seed,
      createDemoRequestContext({ actorId: selectedDemo.actorId }),
      selectedDemo.request,
    )
  }, [seed, selectedDemo])

  useEffect(() => {
    if (loadResult.status === 'ready' && caseId !== null && loadResult.data.selected === null) {
      setCaseId(null)
    }
  }, [loadResult, caseId])

  const retry = () => setReloadToken((token) => token + 1)

  const loadTalentScenario = () => {
    const outcome = requestScenarioSwitch('SCN-TALENT')
    if (outcome !== null) {
      navigate(`${outcome.entry.path}${outcome.entry.search}`)
    }
  }

  const switchTo = (nextActorId: string) => {
    const outcome = switchIdentity(nextActorId, location.pathname)
    if (outcome.shouldNavigate) navigate(outcome.landingPath)
  }

  return (
    <div className="flex h-full min-h-0 flex-col px-8 py-5">
      <header className="flex shrink-0 items-end justify-between gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">人才复核</h1>
          <p className="mt-1 text-sm text-stone-500">
            仅总部人才专项可查看；其他身份统一提示“{TALENT_ACCESS_DENIED_MESSAGE}”。
          </p>
        </div>
        {loadResult.status === 'ready' ? (
          <p className="text-xs text-stone-400">当前身份：{loadResult.data.access.actorName}</p>
        ) : null}
      </header>

      {loadResult.status === 'error' ? (
        <section className="mt-8 max-w-3xl">
          <ServiceErrorBanner
            code={loadResult.failure.error}
            message={loadResult.failure.message}
            requestId={loadResult.failure.requestId}
            details={
              loadResult.failure.details as unknown as Record<string, unknown> | undefined
            }
            actions={
              <button type="button" className={PRIMARY_BUTTON} onClick={retry}>
                重试
              </button>
            }
          />
        </section>
      ) : null}

      {loadResult.status === 'denied' ? (
        <DeniedView
          evaluation={loadResult.access}
          demos={TALENT_DENIAL_DEMOS}
          selectedDemoId={demoId}
          onSelectDemo={setDemoId}
          demoEvaluation={demoEvaluation}
          onLoadScenario={loadTalentScenario}
          onSwitchTo={switchTo}
          onRetry={retry}
        />
      ) : null}

      {loadResult.status === 'ready' ? (
        <ReadyView
          data={loadResult.data}
          selectedCaseId={caseId}
          onSelectCase={setCaseId}
          demos={TALENT_DENIAL_DEMOS}
          selectedDemoId={demoId}
          onSelectDemo={setDemoId}
          demoEvaluation={demoEvaluation}
          onLoadScenario={loadTalentScenario}
          onSwitchTo={switchTo}
        />
      ) : null}

    </div>
  )
}

export default TalentPage
