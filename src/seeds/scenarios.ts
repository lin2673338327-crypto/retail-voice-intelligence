import type { SeedScenarioDefinition, SeedScenarioId } from './types'

export const SCENARIO_IDS: readonly SeedScenarioId[] = [
  'SCN-S03',
  'SCN-MEETING',
  'SCN-TALENT',
  'SCN-DIRECTOR',
  'SCN-EVOLUTION',
  'SCN-DAY',
  'SCN-OPS',
  'SCN-INGEST',
  'SCN-VERSION',
  'SCN-LOUNGE',
  'SCN-PRIVACY',
  'SCN-SHARE',
  'SCN-PERMISSION',
  'SCN-PERSISTENCE',
]

const SCENARIO_DEFINITIONS: readonly SeedScenarioDefinition[] = [
  {
    id: 'SCN-S03',
    title: '顾客反馈逐条核实',
    pageId: 'P-EVENTS',
    description:
      'S03；10条主候选、8条OA背景记录。先无匹配回执，再加载下游8条matched和2条unmatched。后两条仅待核实，不叫漏报。另有员工当前处理、历史转述和未知身份三种材料。',
  },
  {
    id: 'SCN-MEETING',
    title: '会议覆盖与异常',
    pageId: 'P-MEETINGS',
    description:
      'S02长会partial；S04早会142秒；S08主持占比0.91且他人2轮；S10历史均值240秒、检查日810秒；另有180秒、0.85、3轮、不足3场历史及培训反例。',
  },
  {
    id: 'SCN-TALENT',
    title: '人才78/B与不足',
    pageId: 'P-TALENT',
    description:
      '5场、600秒、12轮、5方案、8/10对齐、4/5兑现、16%利润率与4%投诉率；另有2场不足、缺兑现回执、仅正例及证据过期。',
  },
  {
    id: 'SCN-DIRECTOR',
    title: '董事缺数、红线和越界',
    pageId: 'P-DIRECTOR',
    description:
      '合伙人A问S09取数前拒绝；老板问S09利润下滑可查两期指标；S13缺成本partial；违规建议重写两次仍违规blocked；满意度手动豆调研不误拦。',
  },
  {
    id: 'SCN-EVOLUTION',
    title: '反馈与版本演进',
    pageId: 'P-DIRECTOR',
    description:
      '四通道待审提案、重复反馈、目标基线过期、发布失败、v1/v2和回滚；外部执行开始才启动30天观察。原型可明确展示预置结果。',
  },
  {
    id: 'SCN-DAY',
    title: '日报完整生命周期',
    pageId: 'P-DAY',
    description:
      '正常、缺必填、人工补记、跨店、双击刷新、明确拒绝、已接收超时、回执查询、源撤回、退回更正、接任与历史补填各有独立子例。',
  },
  {
    id: 'SCN-OPS',
    title: '采集健康独立故障',
    pageId: 'P-OPS',
    description:
      '上位机正常但USB断；静音帧连续；采集进程停；断网积压；满盘不可恢复gap；分别恢复，不全绿。',
  },
  {
    id: 'SCN-INGEST',
    title: '接入失败与隔离',
    pageId: 'P-INGEST',
    description:
      '授权过期只暂停一个连接；页2失败不推进水位；contract_changed；文本成功媒体失败；重复妙记与hash变化；映射歧义。 SDK支持与程序数据接入为用户确认，原型仅展示SDK接入说明，USB兼容路径保留。',
  },
  {
    id: 'SCN-VERSION',
    title: '默认版本与最终确认',
    pageId: 'P-EVIDENCE',
    description: '低分歧默认版仍待确认；人工版被选后新增ASR不覆盖；并发409；撤回形成change并使引用失效。',
  },
  {
    id: 'SCN-LOUNGE',
    title: '群体样本与去识别',
    pageId: 'P-LOUNGE',
    description: 'S03三个独立录音、两业务日且审核通过；S06两片不足；单日三片不足；同录音切三段不刷样本；无个人字段。',
  },
  {
    id: 'SCN-PRIVACY',
    title: '到期、撤回和请求',
    pageId: 'P-GOVERNANCE',
    description:
      '敏感原声+8天不可用、普通原声+31天不可用；离职立即停模板、+7天模拟清除；撤回后引用重审；legal_hold只模拟受限和复核。',
  },
  {
    id: 'SCN-SHARE',
    title: '私库与共享边界',
    pageId: 'P-KNOWLEDGE',
    description: 'A/B私库隔离；共享中含无权few-shot阻断；接受v1、v2另接受；撤销仅阻新调用，旧会话仍受源权限约束。',
  },
  {
    id: 'SCN-PERMISSION',
    title: '角色与授权矩阵',
    pageId: 'P-GOVERNANCE',
    description: 'HR及HR复合角色、普通老板、店长、管理员无人才权；HQ质量与HQ人才能力分别检查；越店、过期、撤销、自授均拒绝。',
  },
  {
    id: 'SCN-PERSISTENCE',
    title: '完整保存与简化演示的区别',
    pageId: 'P-DEMO',
    description:
      '完整目标要求恢复及并发；原型持久化策略待spec，若会话模式则明确刷新重置，不能宣称跨标签或崩溃恢复通过。',
  },
]

export function isSeedScenarioId(value: string): value is SeedScenarioId {
  return (SCENARIO_IDS as readonly string[]).includes(value)
}

export function getSeedScenarioDefinition(scenarioId: SeedScenarioId): SeedScenarioDefinition {
  const definition = SCENARIO_DEFINITIONS.find((candidate) => candidate.id === scenarioId)
  if (!definition) {
    throw new RangeError(`Unknown scenario: ${scenarioId}`)
  }
  return { ...definition }
}

export function listSeedScenarios(): SeedScenarioDefinition[] {
  return SCENARIO_DEFINITIONS.map((definition) => ({ ...definition }))
}
