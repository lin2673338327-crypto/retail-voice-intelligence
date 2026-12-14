import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { DataStateBadge } from '../../components/common'
import {
  loadIngest,
  type IngestCaseView,
  type IngestConnectionView,
  type IngestDuplicateView,
  type IngestJobView,
  type IngestProjection,
  type IngestRecordingView,
  type IngestRetryPolicy,
  type IngestSourceView,
} from '../../service/ops'
import {
  ExplainerPageLayout,
  opsButtonClass,
  opsCardClass,
  opsMutedTextClass,
  opsPillClass,
  opsPrimaryButtonClass,
  opsSectionTitleClass,
  opsSubCardClass,
  OpsStoreFilter,
  useOpsFilters,
  type ExplainerMeta,
} from './ExplainerPageLayout'

const META: ExplainerMeta = {
  pageId: 'P-INGEST',
  title: '录音资料处理进度',
  groupLabel: '现场运维',
  spec: 'Spec 05',
  ticket: '工单 13',
  problem:
    '说明两条接入通道（Wave SDK 私有链路、录音豆·飞书妙记）的资料处理进度，以及授权过期、分页失败、文本/媒体分离、契约变化、重复与映射歧义等失败如何隔离、何时重试。',
  audience:
    '现场运维与总部专项查看连接水位、处理阶段与失败隔离；连接所有者负责重新授权；其他角色不代他人同步。',
  flow: [
    '先看来源与连接：授权是否有效、扫描停在哪一页、水位是否推进。',
    '再看失败预置卡：失败只影响对应连接或阶段，不会整体回退。',
    '按重试策略判断能否重试；鉴权失败不进入重试队列。',
    '映射歧义与重复材料保持隔离，等待人工判断。',
  ],
  limits: [
    '授权过期只暂停一条连接，其他连接继续扫描。',
    '分页失败不推进水位；文本成功、媒体失败时结果为 partial_ready。',
    '鉴权类失败不重试，必须由连接所有者本人重新授权。',
    '重复 checksum 不自动合并；映射歧义保持隔离，不猜测归属。',
  ],
  storyRelation:
    'SCN-INGEST 提供六类失败与重试策略；SCN-OPS 解释采集端故障。两者分开：资料处理失败不等于设备采集失败，反之亦然。',
}

const AUTH_TONE: Readonly<Record<string, string>> = {
  authorized: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  expired: 'border-amber-300 bg-amber-50 text-amber-900',
  revoked: 'border-rose-300 bg-rose-50 text-rose-900',
  insufficient_scope: 'border-orange-300 bg-orange-50 text-orange-900',
  unknown: 'border-violet-300 bg-violet-50 text-violet-900',
}

function CountStat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className={opsSubCardClass}>
      <p className="text-[11px] text-stone-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-stone-900">{value}</p>
      <p className="mt-0.5 text-[10px] text-stone-400">{note}</p>
    </div>
  )
}

function SourceCard({ source }: { source: IngestSourceView }) {
  return (
    <article className={opsCardClass}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-stone-900">{source.label}</h3>
        <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
          {source.key}
        </span>
      </div>
      <p className="mt-1 text-[11px] text-stone-500">负责人：{source.owner}</p>
      <p className="mt-2 text-xs leading-5 text-stone-600">{source.note}</p>
    </article>
  )
}

function ConnectionCard({ connection }: { connection: IngestConnectionView }) {
  return (
    <article className={opsSubCardClass + ' bg-white'}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] text-stone-400">{connection.connectionId}</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">
            连接所有者：{connection.ownerName}
          </p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            外部账号 <span className="font-mono">{connection.externalOwnerId}</span>
          </p>
        </div>
        <span
          className={
            opsPillClass + ' ' + (AUTH_TONE[connection.authStatus] ?? 'border-stone-300 bg-stone-50 text-stone-600')
          }
        >
          {connection.authStatusLabel}
        </span>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] leading-5 text-stone-600">
        <div>
          <dt className="text-stone-400">授权范围</dt>
          <dd className="text-stone-800">{connection.scopeNames.join('、') || '未声明'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">到期</dt>
          <dd className="text-stone-800">{connection.expiresAtLabel ?? '长期'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">扫描水位</dt>
          <dd className="text-stone-800">{connection.watermarkLabel ?? '尚未建立'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">下一页</dt>
          <dd className="text-stone-800">
            {connection.nextPage === null ? '无' : `第 ${connection.nextPage} 页`}
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-[11px] leading-5 text-stone-600">{connection.note}</p>
    </article>
  )
}

function RetryDemo({
  caseData,
  policy,
}: {
  caseData: IngestCaseView
  policy: IngestRetryPolicy
}) {
  const [attempt, setAttempt] = useState(0)
  const [succeeded, setSucceeded] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const runRetry = () => {
    if (!caseData.retryable || succeeded || attempt >= policy.extraMaxRetries) return
    const next = attempt + 1
    setAttempt(next)
    if (next >= policy.extraMaxRetries) {
      setSucceeded(true)
      setNotice(`演示：第 ${next} 次阶段重试成功；达到额外上限 ${policy.extraMaxRetries} 次后不再追加。`)
    } else {
      const backoff = policy.backoffSeconds[next - 1]
      setNotice(
        `演示：第 ${next} 次阶段重试未成功，按策略退避 ${backoff === undefined ? '—' : backoff} 秒后继续。`,
      )
    }
  }

  const reset = () => {
    setAttempt(0)
    setSucceeded(false)
    setNotice(null)
  }

  return (
    <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-stone-800">
          重试演示 · {caseData.failureLabel}
        </p>
        <span
          className={
            opsPillClass +
            (caseData.retryable
              ? ' border-sky-300 bg-sky-50 text-sky-900'
              : ' border-rose-300 bg-rose-50 text-rose-900')
          }
        >
          {caseData.retryable ? '允许阶段重试' : '不进入重试队列'}
        </span>
      </div>
      <p className="mt-1 text-[11px] leading-5 text-stone-600">{caseData.expectedEffect}</p>
      {caseData.retryable ? (
        <>
          <p className="mt-1 text-[11px] leading-5 text-stone-600">
            已额外尝试 {attempt} / {policy.extraMaxRetries} 次；退避计划{' '}
            {policy.backoffSeconds.join(' / ')} 秒。
          </p>
          {notice === null ? null : (
            <p
              className={
                'mt-1 rounded border px-2 py-1 text-[11px] leading-5 ' +
                (succeeded
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-900')
              }
            >
              {notice}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={opsPrimaryButtonClass}
              disabled={succeeded || attempt >= policy.extraMaxRetries}
              onClick={runRetry}
            >
              {succeeded ? '演示重试已完成' : '执行一次阶段重试（演示）'}
            </button>
            <button type="button" className={opsButtonClass} onClick={reset}>
              重置演示
            </button>
          </div>
        </>
      ) : (
        <p className="mt-2 rounded border border-stone-300 bg-white px-2 py-1.5 text-[11px] leading-5 text-stone-700">
          本类失败不提供重试按钮：鉴权类需连接所有者本人重新授权；映射歧义与重复材料需人工判断。这里不放置任何可点击的假重试动作。
        </p>
      )}
    </div>
  )
}

function CaseCard({ caseData, policy }: { caseData: IngestCaseView; policy: IngestRetryPolicy }) {
  const isAuth = caseData.failureKind === 'auth_expired'
  const isAmbiguous = caseData.failureKind === 'mapping_ambiguous'
  const isPartial = caseData.failureKind === 'text_media_split'
  return (
    <article data-ingest-case={caseData.caseId} className={opsCardClass}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] text-stone-400">{caseData.caseId}</p>
          <p className="mt-1 text-sm font-semibold text-stone-900">{caseData.title}</p>
          <p className="mt-0.5 text-[11px] text-stone-500">
            {caseData.sourceLabel}
            {caseData.watermarkLabel === null ? '' : ` · 水位 ${caseData.watermarkLabel}`}
          </p>
        </div>
        <span
          className={
            opsPillClass +
            (caseData.retryable
              ? ' border-sky-300 bg-sky-50 text-sky-900'
              : ' border-stone-300 bg-stone-50 text-stone-600')
          }
        >
          {caseData.retryable ? '可阶段重试' : '不自动重试'}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-stone-700">{caseData.expectedEffect}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
        <span>预期错误：{caseData.expectedErrorLabel ?? '无错误码（隔离处理）'}</span>
        {caseData.jobStateLabel === null ? null : (
          <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
            Job {caseData.jobStateLabel}
          </span>
        )}
        {isPartial ? (
          <DataStateBadge
            state="insufficient"
            label="partial_ready"
            detail="文本已就绪 / 媒体未就绪"
          />
        ) : null}
      </div>
      <p className="mt-1 text-[11px] leading-5 text-stone-500">{caseData.note}</p>
      {isAuth ? (
        <p className="mt-2 rounded border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] leading-5 text-amber-900">
          授权过期只暂停这一条连接；重试队列不处理鉴权失败，等待连接所有者本人重新授权后恢复扫描。
        </p>
      ) : null}
      {isAmbiguous ? (
        <p className="mt-2 rounded border border-violet-300 bg-violet-50 px-2 py-1.5 text-[11px] leading-5 text-violet-900">
          映射歧义保持隔离：不猜测归属、不自动合并；先人工映射，再决定是否重新处理。
        </p>
      ) : null}
      <div className="mt-3">
        <RetryDemo caseData={caseData} policy={policy} />
      </div>
    </article>
  )
}

function JobRow({ job }: { job: IngestJobView }) {
  return (
    <div className={opsSubCardClass + ' bg-white'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-stone-900">
          {job.stageLabel} · {job.sourceLabel}
        </p>
        <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-700'}>
          {job.stateLabel}
        </span>
      </div>
      <p className="mt-1 font-mono text-[10px] text-stone-400">{job.jobId}</p>
      <dl className="mt-1 grid gap-x-3 gap-y-0.5 text-[11px] leading-5 text-stone-600 sm:grid-cols-2">
        <div>尝试：{job.attemptLabel}</div>
        <div>错误：{job.errorLabel ?? '无'}</div>
        <div>映射：{job.mappingLabel}</div>
        <div>就绪：{job.readinessLabel ?? '未知'}</div>
        <div>下一次：{job.retryAtLabel ?? '无计划'}</div>
        <div>重试：{job.retryNote}</div>
      </dl>
      <p className="mt-1 text-[10px] text-stone-500">
        状态机允许的下一步：{job.allowedNextLabels.join(' / ')}
      </p>
    </div>
  )
}

function RecordingRow({ recording }: { recording: IngestRecordingView }) {
  return (
    <div className={opsSubCardClass + ' bg-white'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[10px] text-stone-500">{recording.recordingId}</p>
        {recording.readiness === 'partial_ready' ? (
          <DataStateBadge state="insufficient" label="partial_ready" detail="并非完整就绪" />
        ) : (
          <span className={opsPillClass + ' border-stone-300 bg-stone-50 text-stone-600'}>
            {recording.readinessLabel}
          </span>
        )}
      </div>
      <p className="mt-1 text-[11px] leading-5 text-stone-600">
        音频 {recording.audioReady ? '就绪' : '未就绪'} · 文本{' '}
        {recording.textReady ? '就绪' : '未就绪'} · 通道 {recording.channel}
      </p>
      <p className="mt-0.5 text-[10px] text-stone-400">
        外部记录 {recording.externalRecordId ?? '无'} · checksum {recording.checksum}
      </p>
    </div>
  )
}

function DuplicateRow({ duplicate }: { duplicate: IngestDuplicateView }) {
  return (
    <div className={opsSubCardClass + ' bg-white'}>
      <p className="text-sm font-medium text-stone-900">
        外部记录 <span className="font-mono text-xs">{duplicate.externalRecordId}</span>
      </p>
      <p className="mt-1 text-[11px] leading-5 text-stone-600">{duplicate.note}</p>
      <ul className="mt-1 space-y-0.5 text-[10px] text-stone-500">
        {duplicate.recordingIds.map((recordingId, index) => (
          <li key={recordingId} className="font-mono">
            {recordingId} · {duplicate.checksums[index]}
          </li>
        ))}
      </ul>
    </div>
  )
}

function IngestContent({ data }: { data: IngestProjection }) {
  const retryableCases = data.cases.filter((caseData) => caseData.retryable)
  const [demoCaseId, setDemoCaseId] = useState<string | null>(
    retryableCases[0]?.caseId ?? null,
  )
  const demoCase = data.cases.find((caseData) => caseData.caseId === demoCaseId) ?? null

  return (
    <div className="space-y-6">
      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>两条接入通道</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {data.sources.map((source) => (
            <SourceCard key={source.key} source={source} />
          ))}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <CountStat label="失败/隔离案例" value={data.failureCount} note="六类预置" />
          <CountStat label="partial_ready" value={data.partialReadyCount} note="文本就绪、媒体未就绪" />
          <CountStat label="阻塞 Job" value={data.blockedCount} note="等待人工或授权" />
          <CountStat label="材料记录" value={data.recordings.length} note="含重复与部分就绪" />
        </div>
      </section>

      <section className={opsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={opsSectionTitleClass}>连接与水位</h2>
          <span className={opsMutedTextClass}>授权过期只暂停一条连接，其他连接继续扫描</span>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {data.connections.map((connection) => (
            <ConnectionCard key={connection.connectionId} connection={connection} />
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold text-stone-900">失败预置卡与重试策略</h2>
        <p className="text-xs leading-5 text-stone-500">
          每张卡只描述对应连接或阶段的失败；在下方选择一张可重试卡进行演示。鉴权卡不提供任何重试按钮。
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          {data.cases.map((caseData) => (
            <CaseCard key={caseData.caseId} caseData={caseData} policy={data.retryPolicy} />
          ))}
        </div>
      </section>

      <section className={opsCardClass}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={opsSectionTitleClass}>重试演示控制台</h2>
          <span className={opsMutedTextClass}>
            额外最多 {data.retryPolicy.extraMaxRetries} 次 · 退避{' '}
            {data.retryPolicy.backoffSeconds.join(' / ')} 秒
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {retryableCases.length === 0 ? (
            <p className="text-xs leading-5 text-stone-600">
              当前没有可重试的案例；鉴权、映射歧义与重复材料均不进入自动重试。
            </p>
          ) : (
            retryableCases.map((caseData) => (
              <button
                key={caseData.caseId}
                type="button"
                aria-pressed={demoCaseId === caseData.caseId}
                className={demoCaseId === caseData.caseId ? opsPrimaryButtonClass : opsButtonClass}
                onClick={() => setDemoCaseId(caseData.caseId)}
              >
                {caseData.failureLabel}
              </button>
            ))
          )}
        </div>
        {demoCase === null ? null : (
          <div className="mt-3">
            <RetryDemo key={demoCase.caseId} caseData={demoCase} policy={data.retryPolicy} />
          </div>
        )}
        <p className="mt-2 text-[11px] leading-5 text-stone-500">{data.retryPolicy.note}</p>
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>处理中的 Job</h2>
        {data.jobs.length === 0 ? (
          <p className="mt-2 text-xs leading-5 text-stone-600">
            当前没有处理中的 Job；这不代表没有资料，需同时核对连接水位与材料记录。
          </p>
        ) : (
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {data.jobs.map((job) => (
              <JobRow key={job.jobId} job={job} />
            ))}
          </div>
        )}
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>材料就绪状态</h2>
        {data.recordings.length === 0 ? (
          <p className="mt-2 text-xs leading-5 text-stone-600">
            当前没有可展示的材料记录；未取得记录不等于材料为 0，需检查连接授权与扫描窗口。
          </p>
        ) : (
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {data.recordings.map((recording) => (
              <RecordingRow key={recording.recordingId} recording={recording} />
            ))}
          </div>
        )}
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>重复妙记与 checksum</h2>
        {data.duplicates.length === 0 ? (
          <p className="mt-2 text-xs leading-5 text-stone-600">当前没有检测到同外部记录的重复材料。</p>
        ) : (
          <div className="mt-2 grid gap-2 md:grid-cols-2">
            {data.duplicates.map((duplicate) => (
              <DuplicateRow key={duplicate.externalRecordId} duplicate={duplicate} />
            ))}
          </div>
        )}
        <p className="mt-2 text-[11px] leading-5 text-stone-500">
          同一外部记录出现不同 checksum 时不自动合并，保留两份等待人工判断。
        </p>
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>录音豆三条规则</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {data.beanRules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </section>

      <section className={opsCardClass}>
        <h2 className={opsSectionTitleClass}>说明与下一步</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-stone-700">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link className={opsButtonClass} to="/ops/devices">
            设备与人员归属
          </Link>
          <Link className={opsButtonClass} to="/ops/overview">
            回到采集覆盖摘要
          </Link>
          <Link className={opsButtonClass} to="/ops/inspections">
            交接班检查
          </Link>
        </div>
      </section>
    </div>
  )
}

export function IngestPage() {
  const { storeId, businessDate } = useOpsFilters()
  const query = useMemo(() => ({ storeId, businessDate }), [storeId, businessDate])
  return (
    <ExplainerPageLayout
      meta={META}
      load={loadIngest}
      query={query}
      filterSlot={<OpsStoreFilter />}
    >
      {(data) => <IngestContent data={data} />}
    </ExplainerPageLayout>
  )
}

export default IngestPage
