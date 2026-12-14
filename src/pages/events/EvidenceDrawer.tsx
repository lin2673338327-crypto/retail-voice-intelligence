import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { DataStateBadge, PrototypeTag, ServiceErrorBanner } from '../../components/common'
import type { Id } from '../../domain'
import type { ServiceFailureResult } from '../../service'
import {
  applyEventReviewAction,
  getEvidenceDrawer,
  requestEvidenceRange,
  reviseTranscript,
  simulateTranscriptReload,
  DOWNSTREAM_RECEIPT_NOTICE,
  SIMULATED_PLAYBACK_NOTICE,
  type EvidenceDrawerView,
  type EventReviewAction,
  type TranscriptVersionView,
} from '../../service/s03-events'
import { createDemoRequestContext } from '../../stores/useDemoStore'

export interface EvidenceDrawerProps {
  open: boolean
  eventId: Id | null
  onClose: () => void
  onChanged: () => void
}

function formatMs(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function formatDateTime(iso: string): string {
  return iso.replace('T', ' ').replace(/(\+\d{2}:\d{2}|Z)$/, '')
}

interface VersionCardProps {
  title: string
  version: TranscriptVersionView | null
  canChoose: boolean
  busy: boolean
  emptyHint: string
  onChoose: (transcriptId: Id) => void
}

function VersionCard({ title, version, canChoose, busy, emptyHint, onChoose }: VersionCardProps) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-stone-800">{title}</h3>
        {version !== null && (
          <span className="font-mono text-[10px] text-stone-400">{version.transcriptId}</span>
        )}
      </div>
      {version === null ? (
        <p className="mt-2 rounded-lg border border-dashed border-stone-300 bg-stone-50 px-2.5 py-3 text-[11px] leading-5 text-stone-500">
          {emptyHint}
        </p>
      ) : (
        <>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
            <span className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5">
              {version.label}
            </span>
            <span>{version.sourceLabel}</span>
            <span>· {version.engineVersion}</span>
            <span>· {version.lineCount} 句</span>
          </p>
          <p
            className={[
              'mt-2 max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border px-2.5 py-2 text-[11px] leading-5',
              version.isChosen
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : 'border-stone-200 bg-stone-50 text-stone-700',
            ].join(' ')}
          >
            {version.transcriptText}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span
              className={
                version.isChosen
                  ? 'text-[11px] font-medium text-emerald-800'
                  : 'text-[11px] text-stone-500'
              }
            >
              {version.statusLabel}
            </span>
            <button
              type="button"
              disabled={!canChoose || busy || version.isChosen}
              onClick={() => onChoose(version.transcriptId)}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {version.isChosen ? '已绑定确认版' : '选定为确认版'}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export function EvidenceDrawer({ open, eventId, onClose, onChanged }: EvidenceDrawerProps) {
  const [data, setData] = useState<EvidenceDrawerView | null>(null)
  const [failure, setFailure] = useState<ServiceFailureResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [dataToken, setDataToken] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [selectedLineId, setSelectedLineId] = useState<Id | null>(null)
  const [positionMs, setPositionMs] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [visibleLineIds, setVisibleLineIds] = useState<readonly Id[] | null>(null)
  const [rangeNote, setRangeNote] = useState<string | null>(null)
  const [reviseText, setReviseText] = useState('')
  const [reviseReason, setReviseReason] = useState('')
  const [reviseError, setReviseError] = useState<string | null>(null)
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [suspendOwner, setSuspendOwner] = useState('')
  const [suspendDate, setSuspendDate] = useState('')
  const [withdrawArmed, setWithdrawArmed] = useState(false)
  const activeEventRef = useRef<Id | null>(null)

  useEffect(() => {
    if (!open || eventId === null) {
      activeEventRef.current = null
      setData(null)
      setFailure(null)
      setNotice(null)
      setLoading(false)
      setPlaying(false)
      setSuspendOpen(false)
      setWithdrawArmed(false)
      return
    }
    let cancelled = false
    setLoading(true)
    void (async () => {
      const result = await getEvidenceDrawer(createDemoRequestContext(), { eventId })
      if (cancelled) return
      if (result.ok) {
        setData(result.data)
        setFailure(null)
        if (activeEventRef.current !== result.data.eventId) {
          activeEventRef.current = result.data.eventId
          const anchor =
            result.data.lines.find((line) => line.lineId === result.data.anchorLineId) ??
            result.data.lines[0] ??
            null
          setSelectedLineId(anchor?.lineId ?? null)
          setPositionMs(anchor?.fromMs ?? 0)
          setVisibleLineIds(null)
          setRangeNote(null)
          setNotice(null)
          setReviseText(anchor?.text ?? '')
          setReviseReason('')
          setReviseError(null)
          setSuspendOpen(false)
          setWithdrawArmed(false)
        }
      } else {
        setData(null)
        setFailure(result)
      }
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [open, eventId, dataToken])

  useEffect(() => {
    if (!open) return
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  const duration = data?.durationMs ?? 0

  useEffect(() => {
    if (!open || !playing || duration <= 0) return
    const timer = window.setInterval(() => {
      setPositionMs((previous) => Math.min(previous + 1000, duration))
    }, 500)
    return () => window.clearInterval(timer)
  }, [open, playing, duration])

  useEffect(() => {
    if (playing && duration > 0 && positionMs >= duration) setPlaying(false)
  }, [playing, positionMs, duration])

  const lines = data?.lines ?? []
  const activeLine = useMemo(() => {
    if (lines.length === 0) return null
    return (
      lines.find((line) => positionMs >= line.fromMs && positionMs < line.toMs) ??
      (positionMs >= duration ? lines[lines.length - 1] : lines[0])
    )
  }, [lines, positionMs, duration])
  const selectedLine = lines.find((line) => line.lineId === selectedLineId) ?? activeLine
  const visibleLines =
    visibleLineIds === null ? lines : lines.filter((line) => visibleLineIds.includes(line.lineId))

  const refreshData = () => {
    setDataToken((token) => token + 1)
  }

  const runReview = async (
    action: EventReviewAction,
    extra: { transcriptId?: Id; ownerId?: string; nextReviewAt?: string } = {},
  ) => {
    if (data === null) return
    setBusy(action)
    setFailure(null)
    const result = await applyEventReviewAction(createDemoRequestContext(), {
      eventId: data.eventId,
      action,
      expectedRevision: data.eventRevision,
      transcriptId: extra.transcriptId,
      ownerId: extra.ownerId,
      nextReviewAt: extra.nextReviewAt,
    })
    setBusy(null)
    if (result.ok) {
      setNotice(result.data.message)
      setSuspendOpen(false)
      setWithdrawArmed(false)
      onChanged()
      refreshData()
    } else {
      setFailure(result)
    }
  }

  const handleContext = async (seconds: 15 | 30) => {
    if (data === null || selectedLine === null) return
    setBusy(`context-${seconds}`)
    setFailure(null)
    const result = await requestEvidenceRange(createDemoRequestContext(), {
      eventId: data.eventId,
      fromMs: selectedLine.fromMs,
      toMs: selectedLine.toMs,
      contextSeconds: seconds,
    })
    setBusy(null)
    if (result.ok) {
      setVisibleLineIds(result.data.lines.map((line) => line.lineId))
      setRangeNote(
        `已展开前后 ${seconds} 秒上下文：${formatMs(result.data.fromMs)}–${formatMs(result.data.toMs)}${
          result.data.clampedFrom || result.data.clampedTo ? '（边界已夹紧）' : ''
        }。`,
      )
    } else {
      setFailure(result)
    }
  }

  const submitRevision = async () => {
    if (data === null) return
    if (reviseText.trim() === '' || reviseReason.trim() === '') {
      setReviseError('请填写更正文本与修订原因。')
      return
    }
    setReviseError(null)
    setBusy('revise')
    setFailure(null)
    const result = await reviseTranscript(createDemoRequestContext(), {
      eventId: data.eventId,
      text: reviseText,
      reason: reviseReason,
      expectedRevision: data.eventRevision,
    })
    setBusy(null)
    if (result.ok) {
      setNotice(
        `已新建人工修订版 ${result.data.transcript.transcriptId}，并绑定为确认版；原版未被覆盖。`,
      )
      setReviseReason('')
      onChanged()
      refreshData()
    } else {
      setFailure(result)
    }
  }

  const handleReloadTranscripts = async () => {
    if (data === null) return
    setBusy('reload-transcripts')
    setFailure(null)
    const result = await simulateTranscriptReload(createDemoRequestContext(), {
      eventId: data.eventId,
      expectedRevision: data.eventRevision,
    })
    setBusy(null)
    if (result.ok) {
      setNotice(result.data.message)
      onChanged()
      refreshData()
    } else {
      setFailure(result)
    }
  }

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-stone-950/40"
        aria-hidden="true"
        onMouseDown={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`证据抽屉 ${eventId ?? ''}`}
        className="relative flex h-full w-full max-w-3xl flex-col border-l border-stone-200 bg-stone-50 shadow-2xl"
      >
        <header className="shrink-0 border-b border-stone-200 bg-white px-5 py-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium tracking-[0.2em] text-stone-400">
                证据与核实
              </p>
              <h2 className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold text-stone-900">
                查看记录与依据
                <span className="font-mono text-xs font-normal text-stone-500">
                  {data?.eventId ?? eventId}
                </span>
                {data !== null && (
                  <span className="rounded-full border border-stone-300 bg-stone-100 px-2 py-0.5 text-[11px] font-normal text-stone-700">
                    {data.reviewStatusLabel} · rev {data.eventRevision}
                  </span>
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭证据抽屉"
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-sm text-stone-600 hover:bg-stone-50"
            >
              ✕
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
            <PrototypeTag kind="replay" />
            <span className="rounded border border-dashed border-stone-300 bg-stone-50 px-2 py-0.5 font-medium text-stone-700">
              {SIMULATED_PLAYBACK_NOTICE}
            </span>
            <span className="rounded border border-stone-200 bg-white px-2 py-0.5">
              {DOWNSTREAM_RECEIPT_NOTICE}
            </span>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {loading && data === null && (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
              正在校验权限并加载依据…
            </div>
          )}

          {failure !== null && (
            <ServiceErrorBanner
              className="mb-3"
              code={failure.error}
              message={failure.message}
              requestId={failure.requestId}
              details={failure.details as Record<string, unknown> | undefined}
              actions={
                failure.error === 'VERSION_CONFLICT' ? (
                  <button
                    type="button"
                    className="rounded-lg border border-current px-2.5 py-1 text-xs font-medium"
                    onClick={() => {
                      setFailure(null)
                      refreshData()
                    }}
                  >
                    载入最新版本对比（保留未保存内容）
                  </button>
                ) : undefined
              }
            />
          )}

          {notice !== null && (
            <p className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-5 text-emerald-900">
              {notice}
            </p>
          )}

          {data !== null && data.mode === 'projection_only' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-stone-200 bg-white p-4">
                <h3 className="text-sm font-semibold text-stone-900">审核后的经营投影</h3>
                <p className="mt-2 text-sm leading-6 text-stone-800">
                  {data.summary ?? '暂无可用经营投影'}
                </p>
                {data.summary === null && (
                  <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs leading-5 text-amber-900">
                    该记录尚无已审核投影。这是缺口，不表示当天没有发生。
                  </p>
                )}
                <p className="mt-2 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-[11px] leading-5 text-stone-600">
                  当前身份只可查看 L2 经营投影。原件正文、双源转写、分数与模拟回放仅总部质量专项可看；权限边界在抽屉内同样成立。
                </p>
              </div>
              <div className="rounded-xl border border-stone-200 bg-white p-4 text-xs leading-6 text-stone-600">
                <p className="font-semibold text-stone-800">对外口径</p>
                <p className="mt-1">{DOWNSTREAM_RECEIPT_NOTICE}。</p>
                <p className="mt-1">
                  系统只呈现审核后的投影；无法定位具体对象时显示缺口说明，不用“今日无事件”代替。
                </p>
              </div>
            </div>
          )}

          {data !== null && data.mode === 'original' && (
            <div className="space-y-3.5">
              <div className="grid gap-2.5 md:grid-cols-2">
                <VersionCard
                  title="默认展示版"
                  version={data.defaultTranscript}
                  canChoose={data.permissions.canReview}
                  busy={busy !== null}
                  emptyHint="默认展示版尚未就绪。"
                  onChoose={(transcriptId) => void runReview('select_transcript', { transcriptId })}
                />
                <VersionCard
                  title="人工确认版"
                  version={data.manualTranscript ?? data.chosenTranscript}
                  canChoose={data.permissions.canReview}
                  busy={busy !== null}
                  emptyHint="尚未创建人工确认版。默认展示版不等于最终确认版，新建修订不会覆盖原版。"
                  onChoose={(transcriptId) => void runReview('select_transcript', { transcriptId })}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] leading-5 text-amber-950">
                  <DataStateBadge
                    state="unknown"
                    label={data.lowDivergence.confirmed ? '已选定' : '待确认'}
                    detail={data.lowDivergence.label}
                  />
                  <span>{data.lowDivergence.note}</span>
                </div>
                <PrototypeTag kind="preset" />
              </div>

              <section className="rounded-xl border border-stone-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-stone-900">复核动作</h3>
                  <span className="text-[11px] text-stone-500">
                    状态机：pending → in_review → confirmed / rejected / insufficient_evidence → reopened
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.legalActions.startReview && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void runReview('start_review')}
                      className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      进入复核
                    </button>
                  )}
                  {data.legalActions.confirm && (
                    <button
                      type="button"
                      disabled={busy !== null || data.chosenTranscriptId === null}
                      title={
                        data.chosenTranscriptId === null
                          ? '确认前必须选定要绑定的转写版本'
                          : undefined
                      }
                      onClick={() => void runReview('confirm')}
                      className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:bg-stone-300"
                    >
                      确认
                    </button>
                  )}
                  {data.legalActions.reject && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void runReview('reject')}
                      className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-900 disabled:opacity-50"
                    >
                      驳回
                    </button>
                  )}
                  {data.legalActions.suspend && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => setSuspendOpen((value) => !value)}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900 disabled:opacity-50"
                    >
                      挂起为资料不足
                    </button>
                  )}
                  {data.legalActions.reopen && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void runReview('reopen')}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 disabled:opacity-50"
                    >
                      重新打开
                    </button>
                  )}
                  {data.legalActions.withdraw && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => {
                        if (!withdrawArmed) {
                          setWithdrawArmed(true)
                          return
                        }
                        void runReview('withdraw')
                      }}
                      className="rounded-lg border border-orange-400 bg-orange-50 px-3 py-1.5 text-xs font-medium text-orange-950 disabled:opacity-50"
                    >
                      {withdrawArmed ? '再次点击确认撤回' : '撤回已发布投影'}
                    </button>
                  )}
                  {withdrawArmed && (
                    <button
                      type="button"
                      onClick={() => setWithdrawArmed(false)}
                      className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-600"
                    >
                      取消撤回
                    </button>
                  )}
                </div>
                {!data.permissions.canReview && (
                  <p className="mt-2 rounded border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] leading-5 text-stone-600">
                    当前身份没有复核权限，不能确认、驳回、挂起或撤回；只可查看授权范围内的依据投影。
                  </p>
                )}
                {data.legalActions.confirm && data.chosenTranscriptId === null && (
                  <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-5 text-amber-900">
                    确认前请先选定默认展示版或人工修订版作为确认版；确认会与事件版本一起绑定。
                  </p>
                )}

                {suspendOpen && (
                  <div className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5">
                    <p className="text-[11px] font-medium text-amber-950">
                      挂起为“资料不足”必须填写负责人与复查时间，缺失会被服务端拦截。
                    </p>
                    <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                      <label className="text-[11px] text-stone-600">
                        <span className="mb-0.5 block font-medium text-stone-700">负责人</span>
                        <input
                          value={suspendOwner}
                          onChange={(event) => setSuspendOwner(event.target.value)}
                          placeholder="姓名或工号"
                          className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                        />
                      </label>
                      <label className="text-[11px] text-stone-600">
                        <span className="mb-0.5 block font-medium text-stone-700">复查时间</span>
                        <input
                          type="date"
                          value={suspendDate}
                          onChange={(event) => setSuspendDate(event.target.value)}
                          className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() =>
                        void runReview('suspend', {
                          ownerId: suspendOwner,
                          nextReviewAt: suspendDate,
                        })
                      }
                      className="mt-1.5 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                    >
                      提交挂起
                    </button>
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-stone-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-stone-900">模拟回放与选句</h3>
                  <span className="text-[11px] font-medium text-stone-500">
                    {SIMULATED_PLAYBACK_NOTICE}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!playing && positionMs >= duration) setPositionMs(0)
                      setPlaying((value) => !value)
                    }}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800"
                  >
                    {playing ? '暂停模拟回放' : '开始模拟回放'}
                  </button>
                  <span className="font-mono text-xs tabular-nums text-stone-600">
                    {formatMs(positionMs)} / {formatMs(duration)}
                  </span>
                  <button
                    type="button"
                    disabled={busy !== null || selectedLine === null}
                    onClick={() => void handleContext(15)}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 disabled:opacity-50"
                  >
                    前后 15 秒
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || selectedLine === null}
                    onClick={() => void handleContext(30)}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 disabled:opacity-50"
                  >
                    前后 30 秒
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVisibleLineIds(null)
                      setRangeNote(null)
                    }}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] text-stone-600"
                  >
                    查看全部句
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={duration}
                  step={1000}
                  value={positionMs}
                  aria-label="模拟回放进度"
                  onChange={(event) => {
                    setPositionMs(Number(event.target.value))
                    setPlaying(false)
                  }}
                  className="mt-2 w-full accent-stone-900"
                />
                {rangeNote !== null && (
                  <p className="mt-1 text-[11px] leading-5 text-stone-500">{rangeNote}</p>
                )}
                <p className="mt-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-[11px] leading-5 text-stone-700">
                  当前句：
                  {activeLine === null
                    ? '—'
                    : `${formatMs(activeLine.fromMs)}–${formatMs(activeLine.toMs)} · ${activeLine.text}`}
                </p>
                <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1">
                  {visibleLines.map((line) => {
                    const selected = selectedLine?.lineId === line.lineId
                    const active = activeLine?.lineId === line.lineId
                    return (
                      <li key={line.lineId}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLineId(line.lineId)
                            setPositionMs(line.fromMs)
                            setPlaying(false)
                          }}
                          className={[
                            'w-full rounded-lg border px-2.5 py-1.5 text-left transition',
                            selected
                              ? 'border-stone-900 bg-white shadow-sm'
                              : active
                                ? 'border-stone-300 bg-stone-50'
                                : 'border-transparent bg-stone-50/60 hover:border-stone-200 hover:bg-white',
                          ].join(' ')}
                        >
                          <span className="flex flex-wrap items-center gap-1.5 text-[10px] text-stone-500">
                            <span className="font-mono">
                              {formatMs(line.fromMs)}–{formatMs(line.toMs)}
                            </span>
                            {line.isAnchor && (
                              <span className="rounded border border-amber-300 bg-amber-50 px-1 text-[10px] text-amber-900">
                                锚点句
                              </span>
                            )}
                            <span>ASR {line.asrScore ?? '未提供'}</span>
                            <span>身份 {line.identityScore ?? '未提供'}</span>
                          </span>
                          <span className="mt-0.5 block text-xs leading-5 text-stone-800">
                            {line.text}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <section className="rounded-xl border border-stone-200 bg-white p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-stone-900">转写质量分数</h3>
                  <PrototypeTag kind="preset" />
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {data.scores.map((score) => (
                    <div key={score.key} className="rounded-lg border border-stone-200 bg-stone-50 p-2.5">
                      <p className="text-[11px] font-medium text-stone-600">{score.label}</p>
                      <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-stone-900">
                        {score.valueText}
                      </p>
                      {score.nullReason !== null && (
                        <p className="mt-0.5 text-[10px] leading-4 text-amber-800">
                          {score.nullReason}
                        </p>
                      )}
                      <p className="mt-1 text-[10px] leading-4 text-stone-400">{score.note}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-xl border border-stone-200 bg-white p-3.5">
                <h3 className="text-sm font-semibold text-stone-900">人工修订</h3>
                <p className="mt-0.5 text-[11px] leading-5 text-stone-500">
                  新建人工版本，原版不可覆盖；保存后选定为确认版，并与事件版本绑定。
                </p>
                <label className="mt-2 block text-[11px] text-stone-600">
                  <span className="mb-0.5 block font-medium text-stone-700">更正文本</span>
                  <textarea
                    value={reviseText}
                    onChange={(event) => setReviseText(event.target.value)}
                    rows={3}
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs leading-5 text-stone-900"
                  />
                </label>
                <label className="mt-1.5 block text-[11px] text-stone-600">
                  <span className="mb-0.5 block font-medium text-stone-700">修订原因</span>
                  <input
                    value={reviseReason}
                    onChange={(event) => setReviseReason(event.target.value)}
                    placeholder="例如：锚点句有一处同音错字"
                    className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900"
                  />
                </label>
                {reviseError !== null && (
                  <p className="mt-1 text-[11px] text-rose-800">{reviseError}</p>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy !== null || !data.permissions.canRevise}
                    onClick={() => void submitRevision()}
                    className="rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:bg-stone-300"
                  >
                    保存人工修订并绑定
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleReloadTranscripts()}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 disabled:opacity-50"
                  >
                    模拟重新拉取转写
                  </button>
                  <span className="self-center text-[11px] leading-5 text-stone-500">
                    重新拉取只新增默认版，不静默替换已确认版。
                  </span>
                </div>
              </section>

              <section className="grid gap-2.5 md:grid-cols-2">
                <div className="rounded-xl border border-stone-200 bg-white p-3.5 text-[11px] leading-5 text-stone-600">
                  <h3 className="text-xs font-semibold text-stone-800">留存与到期</h3>
                  <p className="mt-1">
                    音频留存至 {formatDateTime(data.retention.audioRetentionUntil)}；转写文本留存至{' '}
                    {formatDateTime(data.retention.textRetentionUntil)}。
                  </p>
                  {(data.retention.audioExpired || data.retention.textExpired) && (
                    <p className="mt-1 rounded border border-orange-300 bg-orange-50 px-2 py-1 text-orange-900">
                      {data.retention.audioExpired ? '音频留存已到期，仅可查看转写。' : ''}
                      {data.retention.textExpired ? '转写文本留存已到期。' : ''}
                    </p>
                  )}
                  <p className="mt-1 text-stone-500">{data.retention.note}</p>
                </div>
                <div
                  className={
                    data.withdrawal.withdrawn
                      ? 'rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-[11px] leading-5 text-rose-950'
                      : 'rounded-xl border border-stone-200 bg-white p-3.5 text-[11px] leading-5 text-stone-600'
                  }
                >
                  <h3 className="text-xs font-semibold">撤回与下游引用</h3>
                  <p className="mt-1">{data.withdrawal.downstreamEffect}</p>
                  {data.withdrawal.change !== null && (
                    <p className="mt-1 font-mono text-[10px]">
                      {data.withdrawal.change.changeId} · withdrawn · rev{' '}
                      {data.withdrawal.change.revision} · {data.withdrawal.change.reasonCode}
                    </p>
                  )}
                </div>
              </section>

              {data.receipt !== null && (
                <div className="rounded-xl border border-stone-200 bg-white p-3.5 text-[11px] leading-5 text-stone-600">
                  <h3 className="text-xs font-semibold text-stone-800">下游逐条回执</h3>
                  <p className="mt-1">
                    {data.receipt.matchStatusLabel} · {data.receipt.reportStatusLabel} ·{' '}
                    {data.receipt.comparabilityLabel} · 版本 rev {data.receipt.receiptVersion}
                  </p>
                  <p className="mt-0.5">
                    覆盖 {formatDateTime(data.receipt.coverageStart)} →{' '}
                    {formatDateTime(data.receipt.coverageEnd)} · {data.receipt.externalReference}
                  </p>
                  <p className="mt-1 text-stone-500">{data.receipt.reason}</p>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  )
}

export default EvidenceDrawer
