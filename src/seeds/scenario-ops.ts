import type { Alert, DataGap, DeviceHealth, Observation } from '../domain/models'
import type { ObservationState } from '../domain/enums'
import type { SeedOpsCase, SeedOpsData } from './types'

const OBSERVED_AT = '2026-12-04T11:58:00+08:00'

function observation(
  domain: string,
  state: ObservationState,
  value: number | null = null,
  reasonCode: string | null = null,
): Observation {
  return {
    domain,
    state,
    observedAt: state === 'unknown' ? null : OBSERVED_AT,
    source: 'mock_probe',
    value,
    reasonCode,
  }
}

function healthy(domain: string): Observation {
  return observation(domain, 'healthy', 1)
}

function health(deviceId: string, patch: Partial<DeviceHealth>): DeviceHealth {
  return {
    deviceId,
    host: healthy('host'),
    usb: healthy('usb'),
    process: healthy('process'),
    audioFrames: healthy('audioFrames'),
    upload: healthy('upload'),
    asr: healthy('asr'),
    vad: 'silent',
    vadObservedAt: OBSERVED_AT,
    lastFrameAt: '2026-12-04T11:59:50+08:00',
    frameCount: 3600,
    backlogCount: 0,
    cacheFreeBytes: 8000000000,
    batteryPct: null,
    activeAccessPath: 'wave_sdk',
    sdkInput: healthy('sdkInput'),
    ...patch,
  }
}

function gap(
  gapId: string,
  storeId: string,
  deviceId: string,
  domain: string,
  reasonCode: string,
  recoverable: boolean,
  endAt: string | null,
  sourceRef: string,
): DataGap {
  return {
    gapId,
    storeId,
    deviceId,
    startAt: '2026-12-04T09:00:00+08:00',
    endAt,
    domain,
    reasonCode,
    recoverable,
    sourceRef,
  }
}

function createCases(): SeedOpsCase[] {
  return [
    {
      caseId: 'ops-usb-disconnected',
      title: '上位机正常但 USB 断',
      storeId: 'S01',
      deviceId: 'S01-FRONT-01',
      health: health('S01-FRONT-01', {
        usb: observation('usb', 'failed', null, 'USB_DISCONNECTED'),
        activeAccessPath: 'usb_audio',
        sdkInput: observation('sdkInput', 'unknown', null, 'USB_PATH_SELECTED'),
      }),
      gaps: [
        gap('GAP-S01-USB', 'S01', 'S01-FRONT-01', 'audio', 'USB_DISCONNECTED', true, null, 'DEV-S01-FRONT-01'),
      ],
      expectedSignals: ['上位机正常', 'USB 失败', '当前路径 usb_audio'],
      note: 'USB 断但上位机仍正常，不能整体标绿。',
    },
    {
      caseId: 'ops-continuous-silence',
      title: '静音帧连续',
      storeId: 'S02',
      deviceId: 'S02-LOUNGE-01',
      health: health('S02-LOUNGE-01', {
        vad: 'silent',
        frameCount: 21600,
        audioFrames: observation('audioFrames', 'healthy', 21600),
      }),
      gaps: [],
      expectedSignals: ['静音不等于断流', '帧持续到达'],
      note: '静音帧连续表示在现场但无人说话，不能当成采集故障。',
    },
    {
      caseId: 'ops-process-stopped',
      title: '采集进程停',
      storeId: 'S03',
      deviceId: 'S03-FRONT-01',
      health: health('S03-FRONT-01', {
        process: observation('process', 'failed', null, 'PROCESS_EXITED'),
        audioFrames: observation('audioFrames', 'stale', 0, 'NO_PROCESS'),
        lastFrameAt: null,
        frameCount: null,
        activeAccessPath: null,
      }),
      gaps: [
        gap('GAP-S03-PROCESS', 'S03', 'S03-FRONT-01', 'capture', 'PROCESS_EXITED', true, null, 'DEV-S03-FRONT-01'),
      ],
      expectedSignals: ['进程失败', '无新帧'],
      note: '采集进程停止是可恢复故障，恢复前不产生新录音。',
    },
    {
      caseId: 'ops-offline-backlog',
      title: '断网积压',
      storeId: 'S04',
      deviceId: 'S04-BEAN-01',
      health: health('S04-BEAN-01', {
        upload: observation('upload', 'stale', 1200, 'NETWORK_OFFLINE'),
        backlogCount: 1200,
        activeAccessPath: 'feishu_minutes',
      }),
      gaps: [
        gap('GAP-S04-UPLOAD', 'S04', 'S04-BEAN-01', 'upload', 'NETWORK_OFFLINE', true, null, 'DEV-S04-BEAN-01'),
      ],
      expectedSignals: ['积压 1200', '断网恢复后可补'],
      note: '断网导致上传积压，网络恢复后按积压量补偿。',
    },
    {
      caseId: 'ops-disk-full',
      title: '满盘不可恢复 gap',
      storeId: 'S05',
      deviceId: 'S05-FRONT-01',
      health: health('S05-FRONT-01', {
        audioFrames: observation('audioFrames', 'failed', null, 'DISK_FULL'),
        cacheFreeBytes: 0,
      }),
      gaps: [
        gap('GAP-S05-DISK', 'S05', 'S05-FRONT-01', 'audio', 'DISK_FULL', false, null, 'DEV-S05-FRONT-01'),
      ],
      expectedSignals: ['磁盘 0 字节', 'gap 不可恢复'],
      note: '满盘造成的音频缺口不可恢复，只登记缺口，不伪造录音。',
    },
    {
      caseId: 'ops-partial-recovery',
      title: '分别恢复后不全绿',
      storeId: 'S06',
      deviceId: 'S06-FRONT-01',
      health: health('S06-FRONT-01', {
        upload: observation('upload', 'stale', 30, 'UPLOAD_RECOVERING'),
        backlogCount: 30,
      }),
      gaps: [
        gap('GAP-S06-UPLOAD', 'S06', 'S06-FRONT-01', 'upload', 'UPLOAD_RECOVERING', true, null, 'DEV-S06-FRONT-01'),
      ],
      expectedSignals: ['USB 已恢复', '上传仍在追赶'],
      note: '分别恢复后仍有 30 条积压，不能宣称全部恢复。',
    },
  ]
}

function createAlerts(): Alert[] {
  return [
    {
      alertId: 'AL-S01-USB',
      deviceId: 'S01-FRONT-01',
      domain: 'usb',
      state: 'open',
      occurrences: 3,
      firstSeenAt: '2026-12-04T09:00:00+08:00',
      lastSeenAt: OBSERVED_AT,
      acknowledgedBy: null,
      recoveryObservationAt: null,
      escalationLevel: 1,
      revision: 1,
    },
    {
      alertId: 'AL-S03-PROCESS',
      deviceId: 'S03-FRONT-01',
      domain: 'process',
      state: 'open',
      occurrences: 1,
      firstSeenAt: '2026-12-04T10:20:00+08:00',
      lastSeenAt: OBSERVED_AT,
      acknowledgedBy: null,
      recoveryObservationAt: null,
      escalationLevel: 2,
      revision: 1,
    },
    {
      alertId: 'AL-S05-DISK',
      deviceId: 'S05-FRONT-01',
      domain: 'audio',
      state: 'acknowledged',
      occurrences: 1,
      firstSeenAt: '2026-12-04T08:15:00+08:00',
      lastSeenAt: OBSERVED_AT,
      acknowledgedBy: 'U-OPS',
      recoveryObservationAt: null,
      escalationLevel: 2,
      revision: 2,
    },
  ]
}

export function createOpsScenarioData(): SeedOpsData {
  return {
    cases: createCases(),
    alerts: createAlerts(),
    notes: [
      '六类独立故障：USB 断、连续静音、进程停、断网积压、满盘不可恢复、部分恢复。',
      '静音与断流分开显示；认领告警不等于恢复。',
      '恢复按故障分别验证，不全绿。',
    ],
  }
}
