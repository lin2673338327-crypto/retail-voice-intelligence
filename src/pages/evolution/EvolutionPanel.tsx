import { useEffect, useState } from 'react'
import {
  DataStateBadge,
  GapExplainer,
  PrototypeTag,
  ServiceErrorBanner,
} from '../../components/common'
import { describeStoreScope, ROLE_LABELS } from '../../service'
import {
  EVOLUTION_EXTENSION_SLOT_ID,
  getEvolutionProjection,
  type EvolutionChannelView,
  type EvolutionProjection,
  type EvolutionProposalView,
  type ProposalStateNodeView,
} from '../../service/knowledge-evolution'
import {
  createDemoRequestContext,
  useCurrentSession,
  useDemoStore,
} from '../../stores/useDemoStore'

const PRIMARY_BUTTON =
  'rounded-lg bg-stone-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-stone-800'
const SECONDARY_BUTTON =
  'rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50'
const DISABLED_BUTTON =
  'cursor-not-allowed rounded-lg border border-stone-300 bg-stone-200 px-3.5 py-2 text-sm font-medium text-stone-500'
const CARD_CLASS = 'rounded-2xl border border-stone-200 bg-white p-5'

interface PanelError {
  readonly code: string
  readonly message: string
  readonly requestId: string
  readonly fields: readonly string[]
  readonly details?: Record<string, unknown>
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: EvolutionProjection }
  | { readonly status: 'error'; readonly error: PanelError }

export interface EvolutionPanelProps {
  /** 集成阶段由董事页传入：关闭面板并回到原会话。未传时退回浏览器上一页。 */
  readonly onExit?: () => void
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

function CapabilityChip({ capability, granted }: { capability: string; granted: boolean }) {
  return (
    <span
      className={
        granted
          ? 'inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] text-emerald-800'
          : 'inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[10px] text-rose-800'
      }
    >
      {capability} · {granted ? '已具备' : '缺少'}
    </span>
  )
}

function ChannelCard({ channel }: { channel: EvolutionChannelView }) {
  return (
    <article className="rounded-xl border border-stone-200 bg-white p-4" data-channel={channel.channel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-900">{channel.label}通道</h3>
        <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-600">
          {channel.pendingCount} 条待处理
        </span>
      </div>
      <p className="mt-1 text-[11px] text-stone-500">责任角色：{channel.ownerRole}</p>
      <p className="mt-2 text-xs leading-5 text-stone-600">{channel.description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1">
        <span className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 font-mono text-[10px] text-stone-500">
          {channel.publishCapability}
        </span>
        <span className="text-[10px] text-stone-400">
          {channel.proposalIds.length} 条提案
          {channel.proposalIds.length > 0 ? `：${channel.proposalIds.join('、')}` : ''}
        </span>
      </div>
    </article>
  )
}

function ProposalFlow({ flow }: { flow: readonly ProposalStateNodeView[] }) {
  return (
    <ol className="flex flex-wrap items-center gap-1" aria-label="提案状态流转">
      {flow.map((node, index) => (
        <li key={`${node.state}-${index}`} className="flex items-center gap-1">
          <span
            data-flow-state={node.state}
            data-flow-status={node.status}
            className={
              node.status === 'current'
                ? 'rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900'
                : node.status === 'done'
                  ? 'rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800'
                  : 'rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] text-stone-500'
            }
          >
            {node.label}
          </span>
          {index < flow.length - 1 ? (
            <span className="text-stone-300" aria-hidden="true">
              →
            </span>
          ) : null}
        </li>
      ))}
    </ol>
  )
}

function ProposalCard({ proposal }: { proposal: EvolutionProposalView }) {
  return (
    <article
      className="rounded-xl border border-stone-200 bg-white p-4"
      data-proposal-id={proposal.proposalId}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] text-stone-600">
          {proposal.channelLabel}
        </span>
        <h3 className="text-sm font-semibold text-stone-900">{proposal.targetLabel}</h3>
        <span className="font-mono text-[10px] text-stone-400">{proposal.proposalId}</span>
        {proposal.isPrimary ? (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] text-emerald-800">
            主提案
          </span>
        ) : (
          <span className="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] text-stone-500">
            并入主提案
          </span>
        )}
        {proposal.requiresRebase ? <DataStateBadge state="stale" label="需 rebase 复测" /> : null}
      </div>

      <p className="mt-1 font-mono text-[10px] text-stone-500">
        {proposal.baselineVersion} → {proposal.proposedVersion ?? '待定'}
      </p>
      <p className="mt-2 text-xs leading-5 text-stone-600">{proposal.reason}</p>

      <div className="mt-3">
        <ProposalFlow flow={proposal.flow} />
      </div>

      <dl className="mt-3 grid gap-1 text-[11px] text-stone-500 sm:grid-cols-2">
        <div>当前状态：{proposal.stateLabel}</div>
        <div>审核者：{proposal.reviewerLabel}</div>
        <div>修订次数：{proposal.revision}</div>
        <div>关联反馈：{proposal.feedbackIds.join('、')}</div>
      </dl>

      <div className="mt-3 rounded-lg border border-dashed border-stone-300 bg-stone-50 p-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled
            title={proposal.publish.reason}
            className={DISABLED_BUTTON}
          >
            发布（预置，不实际执行）
          </button>
          {proposal.publish.canApply ? (
            <span className="text-[11px] text-emerald-700">能力校验通过，面板仍不改变状态</span>
          ) : (
            <span className="text-[11px] text-rose-700">
              缺少 {proposal.publish.missingCapabilities.join('、')}
            </span>
          )}
        </div>
        <p className="mt-1 text-[11px] leading-5 text-stone-500">{proposal.publish.reason}</p>
        {proposal.publish.requiresSecondSign ? (
          <p className="mt-1 text-[11px] leading-5 text-stone-500">
            硬红线另需第二签 {proposal.publish.secondSignCapability ?? '—'}，由另一能力身份复核。
          </p>
        ) : null}
      </div>
    </article>
  )
}

function ReadyContent({ data, onExit }: { data: EvolutionProjection; onExit?: () => void }) {
  const exit = () => {
    if (onExit) {
      onExit()
      return
    }
    if (typeof window !== 'undefined') window.history.back()
  }

  return (
    <div className="mt-6 space-y-9">
      <section>
        <SectionHeading index="01" title="四通道各自成线" description="数据 / 知识 / 方法 / 价值观" />
        <p className="mt-2 max-w-3xl text-xs leading-5 text-stone-500">
          反馈只生成提案，不直接改正式资产。同一目标、同一基线只保留一个主提案；通道不同不互相替代。
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {data.channels.map((channel) => (
            <ChannelCard key={channel.channel} channel={channel} />
          ))}
        </div>
      </section>

      <section>
        <SectionHeading
          index="02"
          title="提案状态机"
          description="草稿 / 试跑 / 已批准 / 已应用 · 可驳回"
        />
        <div className={CARD_CLASS + ' mt-3'}>
          <div className="flex flex-wrap items-center gap-2">
            {data.stateMachine.canonicalFlow.map((step, index) => (
              <span key={step.state} className="flex items-center gap-2">
                <span className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs text-stone-700">
                  {step.label}
                </span>
                {index < data.stateMachine.canonicalFlow.length - 1 ? (
                  <span className="text-stone-400" aria-hidden="true">
                    →
                  </span>
                ) : null}
              </span>
            ))}
            <span className="text-stone-400" aria-hidden="true">
              ↘
            </span>
            <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-800">
              已驳回
            </span>
          </div>

          <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {data.stateMachine.states.map((state) => (
              <div
                key={state.state}
                data-proposal-state={state.state}
                className="rounded-lg border border-stone-200 bg-stone-50 p-2"
              >
                <p className="text-xs font-medium text-stone-800">{state.label}</p>
                <p className="mt-0.5 text-[11px] leading-5 text-stone-500">{state.description}</p>
              </div>
            ))}
          </div>

          <details className="mt-3 text-xs text-stone-600">
            <summary className="cursor-pointer select-none font-medium">允许的状态转移</summary>
            <ul className="mt-2 flex flex-wrap gap-2">
              {data.stateMachine.transitions.map((transition) => (
                <li
                  key={`${transition.from}-${transition.to}`}
                  className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-[11px] text-stone-600"
                >
                  {transition.label}
                </li>
              ))}
            </ul>
          </details>
        </div>
      </section>

      <section>
        <SectionHeading
          index="03"
          title="按通道查看提案"
          description="同一目标同一基线只汇总为一个主提案"
        />
        <div className="mt-3 space-y-5">
          {data.channels.map((channel) => {
            const proposals = data.proposals.filter(
              (proposal) => proposal.channel === channel.channel,
            )
            return (
              <div key={channel.channel} data-proposal-channel={channel.channel}>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-sm font-semibold text-stone-900">{channel.label}通道</h3>
                  <span className="text-[11px] text-stone-400">
                    {channel.ownerRole} · 发布能力 {channel.publishCapability}
                  </span>
                </div>
                {proposals.length > 0 ? (
                  <div className="mt-2 grid gap-3 xl:grid-cols-2">
                    {proposals.map((proposal) => (
                      <ProposalCard key={proposal.proposalId} proposal={proposal} />
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-3 py-2 text-xs text-stone-500">
                    该通道当前没有待展示提案；通道仍保留，反馈进入后按同一规则生成提案。
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <SectionHeading index="04" title="归并与主提案" description="按目标 + 基线去重" />
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900">提案分组</h3>
              <PrototypeTag kind="preset" />
            </div>
            <ul className="mt-3 space-y-2">
              {data.groups.map((group) => (
                <li
                  key={group.key}
                  className="rounded-lg border border-stone-200 bg-stone-50 p-3"
                  data-group-key={group.key}
                >
                  <p className="text-xs font-medium text-stone-800">{group.targetLabel}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-stone-500">
                    基线 {group.baselineVersion} · 主提案 {group.primaryProposalId} · 合并{' '}
                    {group.mergedCount} 条
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-stone-400">
                    {group.proposalIds.join('、')}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900">幂等键去重</h3>
              <span className="rounded-full border border-stone-300 bg-stone-50 px-2 py-0.5 font-mono text-[10px] text-stone-500">
                {data.duplicates.idempotencyKey}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['收到反馈', data.duplicates.receivedCount],
                ['唯一键', data.duplicates.uniqueKeyCount],
                ['合并提案', data.duplicates.mergedProposalCount],
                ['去重条数', data.duplicates.dedupedCount],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-stone-200 bg-stone-50 p-2 text-center">
                  <p className="text-lg font-semibold tabular-nums text-stone-900">{value}</p>
                  <p className="text-[10px] text-stone-500">{label}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 font-mono text-[10px] text-stone-400">
              {data.duplicates.receivedFeedbackIds.join('、')}
            </p>
            <p className="mt-2 text-[11px] leading-5 text-stone-500">{data.duplicates.note}</p>
          </div>
        </div>
      </section>

      <section>
        <SectionHeading
          index="05"
          title="基线过期与 rebase"
          description="回到试跑，不直接应用"
        />
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-stone-900">提案 {data.baselineExpired.proposalId}</h3>
              <DataStateBadge state="stale" label={data.baselineExpired.label} />
              <span className="rounded-full border border-orange-300 bg-white px-2 py-0.5 font-mono text-[10px] text-orange-900">
                {data.baselineExpired.expectedError}
              </span>
            </div>
            <p className="mt-2 font-mono text-[11px] text-stone-600">
              提案基线 {data.baselineExpired.baselineVersion} → 当前正式基线{' '}
              {data.baselineExpired.currentVersion}
            </p>
            <p className="mt-2 text-xs leading-5 text-stone-600">
              批准后基线已推进时，提案不能直接应用；状态回到“{data.baselineExpired.backToState === 'testing' ? '试跑' : data.baselineExpired.backToState}”，
              并标记“{data.baselineExpired.label}”。状态转移校验：
              {data.baselineExpired.transitionVerified ? '允许 已批准 → 试跑' : '当前不允许'}。
            </p>
            <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-xs leading-5 text-stone-700">
              {data.baselineExpired.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>

          <GapExplainer
            title="基线过期 · 缺口说明"
            gap={{
              missing: `与当前正式基线 ${data.baselineExpired.currentVersion} 一致的正常、缺数、红线、隔离四组复测结果。`,
              reason: `提案基于旧基线 ${data.baselineExpired.baselineVersion}；直接应用会把旧结论带到新口径上。`,
              reasonKind: 'uncollected',
              owner: '方法所有者按新基线 rebase 并复测，规则审核复核。',
              workaround: '提案回到试跑并标“需 rebase 复测”；只改版本号不算完成 rebase。',
            }}
          />
        </div>
      </section>

      <section>
        <SectionHeading
          index="06"
          title="应用失败与正式版"
          description="失败不覆盖已发布版本"
        />
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <ServiceErrorBanner
            code={data.applyFailure.errorCode}
            title="预置应用失败结果"
            message={data.applyFailure.note}
            details={{
              skillVersionId: data.applyFailure.skillVersionId,
              officialVersion: data.applyFailure.officialVersion,
              failedState: data.applyFailure.failedState,
            }}
            actions={
              <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
                正式版保持 {data.applyFailure.officialVersion}
              </span>
            }
          />
          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900">正式版不变</h3>
              <PrototypeTag kind="preset" />
            </div>
            <dl className="mt-3 space-y-1 text-xs leading-5 text-stone-600">
              <div className="flex justify-between gap-3">
                <dt>Skill</dt>
                <dd className="font-mono text-stone-900">{data.applyFailure.skillVersionId}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>正式版</dt>
                <dd className="font-mono text-emerald-800">{data.applyFailure.officialVersion}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>候选停留</dt>
                <dd className="font-mono text-amber-800">{data.applyFailure.failedState}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>正式版未变</dt>
                <dd>{data.applyFailure.officialVersionUnchanged ? '是' : '否'}</dd>
              </div>
            </dl>
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] leading-5 text-amber-900">
              {data.applyFailure.explanation}
            </p>
          </div>
        </div>
      </section>

      <section>
        <SectionHeading index="07" title="硬红线双签" description="发布能力 + 第二签，缺一不可" />
        <div className={CARD_CLASS + ' mt-3'}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-stone-900">{data.dualSign.hardRedlineProposalId}</h3>
            {data.dualSign.canApply ? (
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">
                双签能力齐备
              </span>
            ) : (
              <DataStateBadge state="failed" label="双签未齐备" />
            )}
          </div>
          <p className="mt-2 text-xs leading-5 text-stone-600">{data.dualSign.rule}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {data.dualSign.requiredCapabilities.map((capability) => (
              <CapabilityChip
                key={capability}
                capability={capability}
                granted={
                  capability === 'values.publish'
                    ? data.dualSign.canPublish
                    : data.dualSign.canSecondSign
                }
              />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" disabled className={DISABLED_BUTTON} title={data.dualSign.identityNote}>
              提交双签发布（预置，不实际执行）
            </button>
            <span className="text-[11px] leading-5 text-stone-500">{data.dualSign.identityNote}</span>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-stone-400">
            不允许管理员默认权代签；能力未齐备时按钮保持不可用并说明缺少项。
          </p>
        </div>
      </section>

      <section>
        <SectionHeading index="08" title="回滚与版本使用" description="回滚只改指针，不改历史" />
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className={CARD_CLASS}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900">回滚指针</h3>
              <PrototypeTag kind="preset" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-amber-900">
                {data.rollback.rollbackFrom}
              </span>
              <span className="text-stone-400" aria-hidden="true">
                →
              </span>
              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-900">
                {data.rollback.rollbackTo}
              </span>
            </div>
            <dl className="mt-3 space-y-1 text-xs leading-5 text-stone-600">
              <div className="flex justify-between gap-3">
                <dt>当前指针</dt>
                <dd className="font-mono text-stone-900">{data.rollback.currentPointer}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>回滚目标</dt>
                <dd className="font-mono text-stone-900">{data.rollback.rollbackTarget}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>旧答案保留</dt>
                <dd className="font-mono text-stone-900">{data.rollback.oldAnswersKeepVersion}</dd>
              </div>
            </dl>
            <p className="mt-2 rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] leading-5 text-stone-500">
              {data.rollback.note}
            </p>
          </div>

          <div className={CARD_CLASS}>
            <h3 className="text-sm font-semibold text-stone-900">新调用与旧会话</h3>
            <dl className="mt-3 space-y-1 text-xs leading-5 text-stone-600">
              <div className="flex justify-between gap-3">
                <dt>已发布版本</dt>
                <dd className="font-mono text-stone-900">{data.versionUsage.publishedVersion}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>候选版本</dt>
                <dd className="font-mono text-stone-900">
                  {data.versionUsage.candidateVersion} · {data.versionUsage.candidateState}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>新调用使用</dt>
                <dd className="font-mono text-stone-900">{data.versionUsage.newCallsUse}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>旧会话使用</dt>
                <dd className="font-mono text-stone-900">{data.versionUsage.oldSessionsUse}</dd>
              </div>
            </dl>
            <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] leading-5 text-amber-900">
              {data.versionUsage.note}
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400">
              {data.extensionSlotId} · 与董事页衔接
            </p>
            <h2 className="mt-1 text-base font-semibold text-stone-900">
              回到董事会话，核对红线与版本
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-stone-500">{data.directorLink.note}</p>
            <p className="mt-1 font-mono text-[11px] text-stone-400">
              {data.directorLink.pageId} · 红线 {data.directorLink.redlineVersion} · Skill{' '}
              {data.directorLink.skillVersion} · 口径 {data.directorLink.metricVersion}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={PRIMARY_BUTTON} onClick={exit}>
              返回董事会话
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-xs leading-5 text-stone-500">
        <p className="font-medium text-stone-700">诚实性说明</p>
        <p className="mt-1">{data.observationRule}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-4">
          <li>四通道提案、发布、基线过期、应用失败与回滚均为预置结果，面板不实际改变任何资产状态。</li>
          <li>预置通过状态只用于讲解发布门槛，真实回归不在本期原型执行。</li>
          <li>解释器能力不在本期原型范围；本面板只展示受控演进规则与版本指针含义。</li>
        </ul>
      </section>
    </div>
  )
}

export function EvolutionPanel({ onExit }: EvolutionPanelProps) {
  const seed = useDemoStore((state) => state.seed)
  const actorId = useDemoStore((state) => state.actorId)
  const session = useCurrentSession()
  const [reloadToken, setReloadToken] = useState(0)
  const [loadState, setLoadState] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    setLoadState({ status: 'loading' })
    const ctx = createDemoRequestContext()

    void getEvolutionProjection(ctx)
      .then((result) => {
        if (cancelled) return
        if (result.ok) {
          setLoadState({ status: 'ready', data: result.data })
          return
        }
        setLoadState({
          status: 'error',
          error: {
            code: result.error,
            message: result.message,
            requestId: result.requestId,
            fields: result.details?.fields ?? [],
            details: result.details as unknown as Record<string, unknown> | undefined,
          },
        })
      })
      .catch(() => {
        if (cancelled) return
        setLoadState({
          status: 'error',
          error: {
            code: 'DEPENDENCY_MISSING',
            message: '演进面板读取失败，请重试。',
            requestId: ctx.requestId,
            fields: [],
          },
        })
      })

    return () => {
      cancelled = true
    }
  }, [actorId, seed.generation, seed.scenarioId, reloadToken])

  const exit = () => {
    if (onExit) {
      onExit()
      return
    }
    if (typeof window !== 'undefined') window.history.back()
  }

  const principalName = session?.principal.displayName ?? '身份不可用'
  const roleLabel =
    session === null ? '—' : session.roles.map((role) => ROLE_LABELS[role]).join(' / ')
  const storeScopeLabel =
    session === null ? '—' : describeStoreScope(session.principal, seed.stores)
  const clockLabel = `${seed.clock.slice(0, 10)} ${seed.clock.slice(11, 16)}`

  return (
    <section className="min-h-full" data-director-slot={EVOLUTION_EXTENSION_SLOT_ID}>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-stone-400">
            反馈与演进
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-stone-900">
            四通道反馈与演进
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-500">
            数据、知识、方法、价值观四类反馈各自成提案；同目标同基线只保留一个主提案。
            发布只影响新调用，回滚只改指针，硬红线必须双签。
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PrototypeTag kind="preset" />
            <span className="rounded-full border border-dashed border-stone-300 bg-stone-50 px-2 py-0.5 font-mono text-[10px] text-stone-500">
              Tab 位 {EVOLUTION_EXTENSION_SLOT_ID}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={exit}>
            返回董事会话
          </button>
          <div className="rounded-xl border border-stone-200 bg-white px-3 py-2 text-[11px] leading-5 text-stone-500">
            <p>
              当前身份 <span className="font-medium text-stone-900">{principalName}</span>
            </p>
            <p>角色 {roleLabel}</p>
            <p>门店范围 {storeScopeLabel}</p>
            <p className="tabular-nums">
              模拟时间 {clockLabel} · 业务日 {seed.businessDate}
            </p>
          </div>
        </div>
      </header>

      {loadState.status === 'loading' ? (
        <section className="mt-6" aria-busy="true" aria-live="polite">
          <p className="text-sm text-stone-500">正在读取当前身份可见的四通道提案与演进规则…</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <div
                key={index}
                className="h-40 animate-pulse rounded-2xl border border-stone-200 bg-stone-100"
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
              <>
                <button
                  type="button"
                  className={PRIMARY_BUTTON}
                  onClick={() => setReloadToken((token) => token + 1)}
                >
                  重试读取
                </button>
                <button type="button" className={SECONDARY_BUTTON} onClick={exit}>
                  返回董事会话
                </button>
              </>
            }
          />
          <p className="mt-3 text-xs leading-5 text-stone-500">
            无权身份只看到统一不可访问提示；本面板不显示任何提案、通道或反馈的条数。
          </p>
        </div>
      ) : null}

      {loadState.status === 'ready' ? (
        <ReadyContent data={loadState.data} onExit={onExit} />
      ) : null}
    </section>
  )
}

export default EvolutionPanel
