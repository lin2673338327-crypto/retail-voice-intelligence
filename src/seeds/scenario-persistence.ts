import type { SeedPersistenceData } from './types'

export function createPersistenceScenarioData(): SeedPersistenceData {
  return {
    mode: 'session_storage',
    sessionStorageKey: 'demo13.demo.state.v1',
    targetRequirement:
      '完整目标：刷新、重开与并发下不重复发日报；保存版本、确认与发送账本。',
    prototypeLimits: [
      '跨标签锁与广播未展开。',
      '崩溃恢复、存储迁移与存储损坏修复未展开。',
      '不能宣称跨标签一致性或崩溃恢复通过。',
    ],
    persisted: ['合成业务对象', '当前场景 generation', '已确认的日报快照'],
    notPersisted: ['L3 详情缓存', '未保存敏感编辑', '解码媒体'],
    refreshNote: '同标签刷新可恢复，跨标签一致性与崩溃恢复未展开。',
    resetNote: '重置只清理本地合成演示数据与当前场景，不删除项目原始录音或文件。',
  }
}
