import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { evaluateRouteAccess, findShellRoute, roleDefaultLanding } from '../../service'
import { getAccessDeniedPresentation, useCurrentSession } from '../../stores/useDemoStore'

function AccessDeniedView() {
  const navigate = useNavigate()
  const session = useCurrentSession()
  const presentation = getAccessDeniedPresentation()
  const landingPath = session === null ? '/governance' : roleDefaultLanding(session)

  return (
    <div className="flex min-h-full items-center justify-center px-8 py-16">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-medium tracking-[0.2em] text-stone-400">访问受限</p>
        <h1 className="mt-3 text-xl font-semibold text-stone-900">{presentation.view.title}</h1>
        <p className="mt-4 text-sm leading-6 text-stone-600">{presentation.guidance}</p>
        <p className="mt-2 text-xs leading-5 text-stone-400">
          为避免泄露业务信息，当前不区分「不存在」与「无权限」。
        </p>
        <div className="mt-7 flex justify-center gap-3">
          <button
            type="button"
            className="rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
            onClick={() => navigate(landingPath, { replace: true })}
          >
            回到我的落点
          </button>
          <button
            type="button"
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            onClick={() => navigate(-1)}
          >
            返回上一页
          </button>
        </div>
      </div>
    </div>
  )
}

export function RouteGuard({ path, children }: { path: string; children: ReactNode }) {
  const session = useCurrentSession()
  const route = findShellRoute(path)

  if (route === undefined) return <>{children}</>

  if (session === null || !evaluateRouteAccess(session, route).allowed) {
    return <AccessDeniedView />
  }

  return <>{children}</>
}
