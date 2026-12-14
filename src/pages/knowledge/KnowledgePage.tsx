import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  DataStateBadge,
  GapExplainer,
  PrototypeTag,
  ServiceErrorBanner,
} from '../../components/common'
import { describeStoreScope, ROLE_LABELS, type ServiceFailureResult } from '../../service'
import {
  getKnowledgeProjection,
  type KnowledgeProjection,
  type SkillPresetCardView,
  type UnpublishableReasonView,
} from '../../service/knowledge-evolution'
import {
  createDemoRequestContext,
  useCurrentSession,
  useDemoStore,
} from '../../stores/useDemoStore'

const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800 disabled:cursor-not-allowed disabled:bg-stone-300'
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50'
const CARD_CLASS = 'rounded-2xl border border-stone-200 bg-white p-5'

interface PageError {
  readonly code: string
  readonly message: string
  readonly requestId: string
  readonly fields: readonly string[]
  readonly nextStep?: string
  readonly details?: Record<string, unknown>
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: KnowledgeProjection }
  | { readonly status: 'error'; readonly error: PageError }

type ComparisonMode = 'v1' | 'v2' | 'diff'

function toPageError(failure: ServiceFailureResult): PageError {
  return {
    code: failure.error,
    message: failure.message,
    requestId: failure.requestId,
    fields: failure.details?.fields ?? [],
    nextStep: failure.details?.nextStep,
    details: failure.details as unknown as Record<string, unknown> | undefined,
  }
}

function SectionHeading({
  index,
  title,
  description,
}: {
  index: string
  title: string
  description?: string
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="font-mono text-xs text-stone-400">{index}</span>
      <h2 className="text-base font-semibold text-stone-900">{title}</h2>
      {description ? <span className="text-xs text-stone-400">{description}</span> : null}
    </div>
  )
}

function MethodCard({ method }: { method: KnowledgeProjection['methods'][number] }) {
  return (
    <article className="flex h-full flex-col rounded-xl border border-stone-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-stone-900">{method.name}</h3>
        <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 font-mono text-[10px] text-stone-500">
          {method.methodId}
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-stone-600">{method.purpose}</p>

      <div className="mt-3">
        <DataStateBadge state="unknown" label="初始待校准" detail="预置母版" />
        <p className="mt-1 text-[11px] leading-5 text-stone-400">{method.statusNote}</p>
      </div>

      <div className="mt-3">
        <p className="text-[11px] font-medium text-stone-500">必需指标</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5 text-stone-700">
          {method.requiredMetrics.map((metric) => (
            <li key={metric}>{metric}</li>
          ))}
        </ul>
      </div>

      <div className="mt-3">
        <p className="text-[11px] font-medium text-stone-500">可选指标</p>
        <p className="mt-1 text-xs leading-5 text-stone-600">{method.optionalMetrics.join('；')}</p>
      </div>

      <div className="mt-3">
        <p className="text-[11px] font-medium text-stone-500">输出</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5 text-stone-700">
          {method.output.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="mt-3">
        <p className="text-[11px] font-medium text-stone-500">限制</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-5 text-amber-900">
          {method.limitations.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="mt-auto pt-3">
        <p className="text-[11px] font-medium text-stone-500">适用问题</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {method.applicableQuestions.map((question) => (
            <span
              key={question}
              className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-600"
            >
              {question}
            </span>
          ))}
        </div>
      </div>
    </article>
  )
}

function PresetResultCard({ card }: { card: SkillPresetCardView }) {
  return (
    <article className="rounded-xl border border-stone-200 bg-white p-4" data-skill-card={card.cardId}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-900">{card.title}</h3>
        <PrototypeTag kind="preset" />
      </div>
      <p className="mt-1 text-[11px] font-medium text-stone-500">{card.outcomeLabel}</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-stone-200 bg-stone-50 p-2">
          <p className="text-[10px] font-medium text-stone-400">变更前</p>
          <p className="mt-1 text-xs leading-5 text-stone-700">{card.beforeText}</p>
        </div>
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2">
          <p className="text-[10px] font-medium text-emerald-700">变更后</p>
          <p className="mt-1 text-xs leading-5 text-emerald-900">{card.afterText}</p>
        </div>
      </div>

      <p className="mt-3 text-xs leading-5 text-stone-600">{card.explanation}</p>
      <p className="mt-1 text-[11px] leading-5 text-stone-500">操作角色：{card.ownerRole}</p>
      <p className="mt-1 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-2 py-1 text-[11px] leading-5 text-stone-500">
        {card.caveat}
      </p>
    </article>
  )
}

function UnpublishableReasonItem({ reason }: { reason: UnpublishableReasonView }) {
  return (
    <details className="rounded-xl border border-stone-200 bg-white p-4" data-unpublishable={reason.reasonId}>
      <summary className="flex cursor-pointer select-none flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-stone-900">{reason.title}</span>
        <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] text-rose-800">
          不能发布
        </span>
        <span className="text-[11px] text-stone-400">{reason.gate}</span>
      </summary>
      <div className="mt-3">
        <GapExplainer
          title={`${reason.title} · 缺口说明`}
          gap={{
            missing: reason.missing,
            reason: reason.reason,
            reasonKind: reason.reasonKind,
            owner: reason.owner,
            workaround: reason.workaround,
          }}
        />
      </div>
    </details>
  )
}

function KnowledgeContent({ data }: { data: KnowledgeProjection }) {
  const [mode, setMode] = useState<ComparisonMode>('diff')
  const comparisons = data.versionComparison

  return (
    <div className="mt-6 space-y-10">
      <section className={CARD_CLASS}>
        <SectionHeading index="00" title="这个模块解决什么问题" description="说明先于结果" />
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <p className="text-xs font-medium text-stone-500">谁在用</p>
            <p className="mt-1 text-sm leading-6 text-stone-800">
              知识运营负责分库、审核与版本；规则审核负责价值观红线；老板与合伙人只在授权范围内调用方法。
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <p className="text-xs font-medium text-stone-500">流程</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-sm leading-6 text-stone-800">
              <li>素材进入本人或被委派库；</li>
              <li>知识审核，观点带来源与归属；</li>
              <li>方法从已发布版建草稿并试跑；</li>
              <li>有权限身份批准发布；</li>
              <li>只影响新调用，可回滚指针。</li>
            </ol>
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <p className="text-xs font-medium text-stone-500">关键限制</p>
            <p className="mt-1 text-sm leading-6 text-stone-800">
              私库隔离、按版本共享、撤回只阻新调用；硬红线需双签，软偏好不能压过硬边界。
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
            <p className="text-xs font-medium text-stone-500">与当前故事的关系</p>
            <p className="mt-1 text-sm leading-6 text-stone-800">
              董事页用的就是这里的 Skill 与红线版本；S03 的客诉、会议与人才线索分别对应下面的种子方法。
              发布新版本只影响新会话，旧回答仍保留生成时版本。
            </p>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-stone-400">
          被委派知识运营的默认落点指向本页；无权身份只看到统一不可访问提示，不显示任何条数。
        </p>
      </section>

      <section>
        <SectionHeading
          index="01"
          title="三个种子方法"
          description="已冻结母版 · 全站统一中文名"
        />
        <p className="mt-2 max-w-3xl text-xs leading-5 text-stone-500">
          这三个方法说明董事如何分析典型经营问题。初始待校准；干部结论另需人才专项，普通授权只分析会议经营信号。
        </p>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {data.methods.map((method) => (
            <MethodCard key={method.methodId} method={method} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeading
          index="02"
          title="版本演进 v1 → v2"
          description="预置对比，用来说明机制"
        />
        <div className={CARD_CLASS + ' mt-3'}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-stone-900">{comparisons.assetLabel}</span>
              <PrototypeTag kind="preset" />
            </div>
            <div className="flex gap-1">
              {(
                [
                  ['v1', '看 v1'],
                  ['v2', '看 v2'],
                  ['diff', '前后对比'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={mode === key}
                  onClick={() => setMode(key)}
                  className={
                    mode === key
                      ? 'rounded-lg border border-stone-900 bg-stone-900 px-3 py-1.5 text-xs font-medium text-white'
                      : 'rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {mode === 'diff' ? (
            <div className="mt-4 overflow-x-auto rounded-xl border border-stone-200">
              <table className="min-w-full border-collapse text-sm">
                <thead className="bg-stone-50 text-left text-xs text-stone-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">对比项</th>
                    <th className="px-3 py-2 font-medium">v1 · 1.0.0</th>
                    <th className="px-3 py-2 font-medium">v2 · 2.0.0</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {comparisons.diff.map((row) => (
                    <tr key={row.aspect}>
                      <td className="px-3 py-2 font-medium text-stone-900">{row.aspect}</td>
                      <td className="px-3 py-2 text-stone-600">{row.v1}</td>
                      <td className="px-3 py-2 text-stone-600">{row.v2}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {[comparisons.v1, comparisons.v2]
                .filter((side) => (mode === 'v1' ? side === comparisons.v1 : side === comparisons.v2))
                .map((side) => (
                  <article key={side.version} className="rounded-xl border border-stone-200 bg-stone-50 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-stone-900">{side.title}</h3>
                      <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 font-mono text-[10px] text-stone-500">
                        {side.version}
                      </span>
                      <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[10px] text-stone-500">
                        {side.stateLabel}
                      </span>
                    </div>
                    <ul className="mt-3 list-disc space-y-1 pl-4 text-sm leading-6 text-stone-800">
                      {side.sections.map((section) => (
                        <li key={section}>{section}</li>
                      ))}
                    </ul>
                    <ul className="mt-2 space-y-1 text-xs leading-5 text-stone-500">
                      {side.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </article>
                ))}
            </div>
          )}

          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
            {comparisons.caveat}
          </p>
        </div>
      </section>

      <section>
        <SectionHeading
          index="03"
          title="方法版本状态机"
          description="草稿 / 试跑 / 已发布 / 已归档"
        />
        <div className={CARD_CLASS + ' mt-3'}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
              <p className="text-[10px] font-medium text-emerald-700">正式版</p>
              <p className="font-mono text-sm text-emerald-900">
                {data.skillVersion.current.version} · {data.skillVersion.current.stateLabel}
              </p>
            </div>
            <span className="text-stone-400" aria-hidden="true">
              →
            </span>
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
              <p className="text-[10px] font-medium text-amber-700">候选版</p>
              <p className="font-mono text-sm text-amber-900">
                {data.skillVersion.candidate.version} · {data.skillVersion.candidate.stateLabel}
              </p>
            </div>
            <p className="text-xs leading-5 text-stone-600">{data.skillVersion.candidate.reason}</p>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {data.skillVersion.states.map((state) => (
              <span
                key={state.state}
                title={state.description}
                data-asset-state={state.state}
                className="rounded-full border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] text-stone-600"
              >
                {state.label}
              </span>
            ))}
          </div>

          <details className="mt-3 text-xs text-stone-600">
            <summary className="cursor-pointer select-none font-medium">允许的状态转移</summary>
            <ul className="mt-2 flex flex-wrap gap-2">
              {data.skillVersion.transitions.map((transition) => (
                <li
                  key={`${transition.from}-${transition.to}`}
                  className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] text-stone-600"
                >
                  {transition.label}
                </li>
              ))}
            </ul>
          </details>

          <div className="mt-5 grid gap-4 lg:grid-cols-3">
            {data.skillVersion.cards.map((card) => (
              <PresetResultCard key={card.cardId} card={card} />
            ))}
          </div>
        </div>
      </section>

      <section>
        <SectionHeading
          index="04"
          title="四种不能发布的原因"
          description="可逐一展开"
        />
        <div className="mt-3 space-y-3">
          {data.unpublishableReasons.map((reason) => (
            <UnpublishableReasonItem key={reason.reasonId} reason={reason} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeading
          index="05"
          title="私库隔离与共享边界"
          description="按版本接受；撤销只阻新调用"
        />
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className={CARD_CLASS}>
            <h3 className="text-sm font-semibold text-stone-900">库的可见性（当前身份）</h3>
            <ul className="mt-3 space-y-2">
              {data.sharing.libraries.map((library) => (
                <li
                  key={library.libraryId}
                  className="rounded-xl border border-stone-200 bg-stone-50 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-stone-900">{library.name}</p>
                      <p className="mt-0.5 text-[11px] text-stone-500">
                        所有者 {library.ownerLabel}
                        {library.delegatedLabels.length > 0
                          ? ` · 委派 ${library.delegatedLabels.join('、')}`
                          : ' · 无委派'}
                      </p>
                    </div>
                    {library.visibleToActor ? (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
                        {library.visibilityLabel}
                      </span>
                    ) : (
                      <DataStateBadge state="failed" label={library.visibilityLabel} />
                    )}
                  </div>
                  <p className="mt-2 text-[11px] leading-5 text-stone-500">{library.note}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-900">
              私库隔离示例：合伙人A 的私库，合伙人B 看不见；委派只对指定库生效，管理员不默认读库。
            </p>
          </div>

          <div className={CARD_CLASS}>
            <h3 className="text-sm font-semibold text-stone-900">共享记录与规则</h3>
            <ul className="mt-3 space-y-2">
              {data.sharing.shares.map((share) => (
                <li key={share.shareId} className="rounded-xl border border-stone-200 bg-stone-50 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-stone-500">{share.skillVersionId}</span>
                    <span className="rounded-full border border-stone-300 bg-white px-2 py-0.5 text-[11px] text-stone-600">
                      {share.stateLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-700">
                    {share.fromLabel} → {share.toLabel}
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-stone-500">{share.note}</p>
                </li>
              ))}
            </ul>

            <ul className="mt-3 space-y-2">
              {data.sharing.rules.map((rule) => (
                <li key={rule.ruleId} className="rounded-lg border border-stone-200 bg-white p-2">
                  <p className="text-xs font-medium text-stone-800">{rule.title}</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-stone-600">{rule.detail}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
              {data.sharing.fewShotNote}
            </p>
            <p className="mt-2 text-[11px] leading-5 text-stone-500">{data.sharing.revokeNote}</p>
          </div>
        </div>
      </section>

      <section>
        <SectionHeading
          index="06"
          title="引用关系与权限校验"
          description="无权引用不降级"
        />
        <div className={CARD_CLASS + ' mt-3'}>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-stone-900">当前身份能力</p>
            <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-700">
              {data.permission.summary}
            </span>
            {data.permission.blockedReferenceIds.length > 0 ? (
              <DataStateBadge
                state="failed"
                label={`${data.permission.blockedReferenceIds.length} 条引用被阻断`}
              />
            ) : (
              <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
                引用均可见
              </span>
            )}
          </div>

          <ul className="mt-3 divide-y divide-stone-100">
            {data.references.map((reference) => (
              <li key={reference.relationId} className="py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-stone-900">{reference.fromLabel}</span>
                  <span className="text-stone-400" aria-hidden="true">
                    →
                  </span>
                  <span className="text-sm text-stone-900">{reference.toLabel}</span>
                  <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] text-stone-500">
                    {reference.kindLabel}
                  </span>
                  <span className="font-mono text-[10px] text-stone-400">{reference.version}</span>
                  {reference.visibility === 'denied' ? (
                    <DataStateBadge state="failed" label={reference.visibilityLabel} />
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
                      {reference.visibilityLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-5 text-stone-500">{reference.note}</p>
              </li>
            ))}
          </ul>

          <p className="mt-3 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs leading-5 text-stone-500">
            发布前会校验引用来源与权限：无权私库正文会整包阻断，不降级泄露；知识复核与发布权限分离，编辑权不等于发布权。
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400">出口</p>
            <h2 className="mt-1 text-base font-semibold text-stone-900">去董事页看看这些方法在回答里怎么用</h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-stone-500">
              {data.directorLink.note}
            </p>
            <p className="mt-1 font-mono text-[11px] text-stone-400">
              {data.directorLink.pageId} · 红线 {data.directorLink.redlineVersion} · Skill{' '}
              {data.directorLink.skillVersion} · 口径 {data.directorLink.metricVersion}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={SECONDARY_BUTTON}
              onClick={() => {
                if (typeof window !== 'undefined') window.history.back()
              }}
            >
              返回原位置
            </button>
            <Link className={PRIMARY_BUTTON} to={data.directorLink.path}>
              前往董事页
            </Link>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs leading-5 text-stone-500">
        <p className="font-medium text-stone-700">诚实性说明</p>
        <p className="mt-1">{data.observationRule}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-4">
          <li>预置通过状态只用于讲解发布门槛，真实回归不在本期原型执行。</li>
          <li>灰度比例、v1/v2 与回滚均为预置结果，不发生真实分流或版本切换。</li>
          <li>解释器能力不在本期原型范围，页面只展示受控演进规则。</li>
        </ul>
      </section>
    </div>
  )
}

export function KnowledgePage() {
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const session = useCurrentSession()
  const [reloadToken, setReloadToken] = useState(0)
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setLoadState({ status: 'loading' })
    const ctx = createDemoRequestContext()

    void getKnowledgeProjection(ctx)
      .then((result) => {
        if (cancelled) return
        if (result.ok) {
          setLoadState({ status: 'ready', data: result.data })
          return
        }
        setLoadState({ status: 'error', error: toPageError(result) })
      })
      .catch(() => {
        if (cancelled) return
        setLoadState({
          status: 'error',
          error: {
            code: 'DEPENDENCY_MISSING',
            message: '方法与知识读取失败，请重试。',
            requestId: ctx.requestId,
            fields: [],
          },
        })
      })

    return () => {
      cancelled = true
    }
  }, [actorId, seed.generation, seed.scenarioId, reloadToken])

  const principalName = session?.principal.displayName ?? '身份不可用'
  const roleLabel =
    session === null ? '—' : session.roles.map((role) => ROLE_LABELS[role]).join(' / ')
  const storeScopeLabel =
    session === null ? '—' : describeStoreScope(session.principal, seed.stores)
  const clockLabel = `${seed.clock.slice(0, 10)} ${seed.clock.slice(11, 16)}`

  return (
    <div className="min-h-full px-10 py-10">
      <header className="mt-4 flex flex-wrap items-start justify-between gap-6">
        <div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-stone-900">方法与知识</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-500">
            分库、审核、版本、共享、价值观五个方面各有落点。方法可以受控演进，但私库不扩散、发布只影响新调用、硬红线不因偏好放宽。
          </p>
          <div className="mt-3">
            <PrototypeTag kind="preset" />
            <span className="ml-2 text-xs text-stone-400">结果卡为预置结果，用来说明机制而非实时计算</span>
          </div>
        </div>

        <aside className="shrink-0 rounded-xl border border-stone-200 bg-white px-4 py-3 text-xs leading-5 text-stone-500">
          <p>
            当前身份 <span className="font-medium text-stone-900">{principalName}</span>
          </p>
          <p className="mt-1">角色 {roleLabel}</p>
          <p className="mt-1">门店范围 {storeScopeLabel}</p>
          <p className="mt-1 tabular-nums">
            模拟时间 {clockLabel} · 业务日 {seed.businessDate}
          </p>
          <p className="mt-1">
            知识运营落点 <span className="font-mono">/knowledge</span>
          </p>
        </aside>
      </header>

      {loadState.status === 'loading' ? (
        <section className="mt-8" aria-busy="true" aria-live="polite">
          <p className="text-sm text-stone-500">正在读取当前身份可见的方法与知识投影…</p>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="h-56 animate-pulse rounded-2xl border border-stone-200 bg-stone-100"
              />
            ))}
          </div>
        </section>
      ) : null}

      {loadState.status === 'error' ? (
        <div className="mt-6 max-w-3xl">
          <ServiceErrorBanner
            code={loadState.error.code}
            message={loadState.error.message}
            requestId={loadState.error.requestId}
            details={loadState.error.details}
            actions={
              <button
                type="button"
                className={SECONDARY_BUTTON}
                onClick={() => setReloadToken((token) => token + 1)}
              >
                重试读取
              </button>
            }
          />
          <p className="mt-3 text-xs leading-5 text-stone-500">
            无权身份只看到统一不可访问提示；本页不显示任何库、条目或提案的条数。
          </p>
        </div>
      ) : null}

      {loadState.status === 'ready' ? <KnowledgeContent data={loadState.data} /> : null}

      <p className="mt-10 border-t border-stone-200 pt-4 text-xs text-stone-400">
        本页不展示人才等级或个人结论；方法与知识只说明自己的来源、版本与共享边界。
      </p>
    </div>
  )
}

export default KnowledgePage
