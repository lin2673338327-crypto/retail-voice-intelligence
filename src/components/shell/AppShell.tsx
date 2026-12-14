import { useEffect } from 'react'
import { Outlet, useNavigate, useSearchParams } from 'react-router-dom'
import { scenarioLabelFor, useDemoStore } from '../../stores/useDemoStore'
import { ConfirmDialog } from './ConfirmDialog'
import { SidebarNav } from './SidebarNav'
import { TopDemoBar } from './TopDemoBar'

export function AppShell() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const seed = useDemoStore((state) => state.seed)
  const hasUnsavedChanges = useDemoStore((state) => state.hasUnsavedChanges)
  const unsavedLabel = useDemoStore((state) => state.unsavedLabel)
  const pendingConfirmation = useDemoStore((state) => state.pendingConfirmation)
  const confirmPending = useDemoStore((state) => state.confirmPending)
  const cancelPending = useDemoStore((state) => state.cancelPending)
  const searchKey = searchParams.toString()

  useEffect(() => {
    if (searchKey === '') return
    const params = new URLSearchParams(searchKey)
    const scenario = params.get('scenario')
    if (scenario === null) return
    const input = {
      storeId: params.get('storeId'),
      businessDate: params.get('businessDate'),
    }
    const state = useDemoStore.getState()
    if (state.seed.scenarioId === scenario) {
      state.applyDeepLinkFilters(input)
    } else {
      state.applyScenarioFromDeepLink(scenario, input)
    }
  }, [searchKey])

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const isScenarioSwitch = pendingConfirmation?.kind === 'switch-scenario'
  const pendingScenarioLabel =
    pendingConfirmation?.kind === 'switch-scenario'
      ? scenarioLabelFor(pendingConfirmation.scenarioId)
      : null

  const handleConfirm = () => {
    const outcome = confirmPending()
    if (outcome !== null) navigate(outcome.entry.href, { replace: true })
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-stone-100 text-stone-900">
      <TopDemoBar />
      <div className="flex min-h-0 flex-1">
        <SidebarNav />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-stone-50">
          <Outlet />
        </main>
      </div>

      <ConfirmDialog
        open={pendingConfirmation !== null}
        tone="danger"
        title={isScenarioSwitch ? '切换场景会丢弃未保存更改' : '重置演示数据？'}
        description={
          isScenarioSwitch
            ? `当前有未保存内容「${unsavedLabel ?? '未命名改动'}」。切换到「${pendingScenarioLabel ?? ''}」会加载该场景起点，并丢弃当前未保存内容。`
            : `将把当前场景「${scenarioLabelFor(seed.scenarioId)}」的合成业务数据、模拟时钟与筛选重置到起点，并清除当前会话快照与未保存内容。已存本机的日报需在日报页单独重置。`
        }
        confirmLabel={isScenarioSwitch ? '丢弃并切换' : '重置演示'}
        cancelLabel="取消"
        onConfirm={handleConfirm}
        onCancel={cancelPending}
      />
    </div>
  )
}
