import type { ComponentType } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { DesktopOnlyGate } from './components/DesktopOnlyGate'
import { AppShell } from './components/shell/AppShell'
import { RouteGuard } from './components/shell/RouteGuard'
import { HomePage } from './pages/HomePage'
import { DailyReportPage } from './pages/daily-report/DailyReportPage'
import { DirectorPage } from './pages/director/DirectorPage'
import { EvidenceGovernancePage } from './pages/evidence/EvidenceGovernancePage'
import { EventsPage } from './pages/events/EventsPage'
import { KnowledgePage } from './pages/knowledge/KnowledgePage'
import { LoungePage } from './pages/lounge/LoungePage'
import { MeetingsPage } from './pages/meetings/MeetingsPage'
import { DevicesPage } from './pages/ops/DevicesPage'
import { GovernancePage } from './pages/ops/GovernancePage'
import { IngestPage } from './pages/ops/IngestPage'
import { OpsOverviewPage } from './pages/ops/OpsOverviewPage'
import { SopPage } from './pages/ops/SopPage'
import { TalentPage } from './pages/talent/TalentPage'
import { roleDefaultLanding, SHELL_ROUTES } from './service'
import { useCurrentSession } from './stores/useDemoStore'

const PAGE_COMPONENTS: Readonly<Record<string, ComponentType | undefined>> = {
  '/overview': HomePage,
  '/ops/overview': OpsOverviewPage,
  '/ops/devices': DevicesPage,
  '/ops/inspections': SopPage,
  '/ops/ingest': IngestPage,
  '/evidence': EvidenceGovernancePage,
  '/events': EventsPage,
  '/lounge': LoungePage,
  '/reports/daily': DailyReportPage,
  '/meetings': MeetingsPage,
  '/talent': TalentPage,
  '/knowledge': KnowledgePage,
  '/director': DirectorPage,
  '/governance': GovernancePage,
}

function RoutePage({ path }: { path: string }) {
  const Page = PAGE_COMPONENTS[path]
  if (Page === undefined) {
    return <main className="px-10 py-12 text-sm text-stone-500">该页面尚未注册。</main>
  }
  return <Page />
}

function LandingRedirect() {
  const session = useCurrentSession()
  if (session === null) return <Navigate to="/governance" replace />
  return <Navigate to={roleDefaultLanding(session)} replace />
}

function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-6">
      <div className="text-center">
        <p className="text-xs font-medium tracking-[0.2em] text-stone-400">404</p>
        <h1 className="mt-3 text-2xl font-semibold text-stone-900">页面不存在</h1>
        <Link className="mt-5 inline-block text-sm text-stone-600 underline underline-offset-4" to="/">
          返回演示首页
        </Link>
      </div>
    </main>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <DesktopOnlyGate>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<LandingRedirect />} />
            {SHELL_ROUTES.map((route) => (
              <Route
                key={route.path}
                path={route.path.slice(1)}
                element={
                  <RouteGuard path={route.path}>
                    <RoutePage path={route.path} />
                  </RouteGuard>
                }
              />
            ))}
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </DesktopOnlyGate>
    </BrowserRouter>
  )
}
