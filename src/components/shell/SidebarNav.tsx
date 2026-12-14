import { NavLink } from 'react-router-dom'
import { NAV_GROUPS, projectNavigation, roleDefaultLanding } from '../../service'
import { useCurrentSession } from '../../stores/useDemoStore'

const icons:Record<string,string> = {
  '/overview':'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  '/director':'M12 2l2.8 7.2L22 12l-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-2.8z',
  '/evidence':'M3 8V5h7l2 3h9v12H3z M3 11h18',
  '/events':'M3 4h18v13H9l-5 4V4M8 9h8M8 13h4',
  '/lounge':'M11 3a4 4 0 1 0 .1 0M3 21v-2a8 6 0 0 1 16 0v2M18 4q6 4 0 7',
  '/meetings':'M3 6h18v15H3z M3 11h18M8 3v5m8-5v5M8 16h3',
  '/ops/overview':'M2 12h5l3-8 4 16 3-8h5',
  '/reports/daily':'M5 3h10l4 4v14H5z M9 11h6M9 15h6',
}
export function SidebarNav() {
  const session = useCurrentSession()
  const groups = session === null ? [] : projectNavigation(session)
  const landingPath = session === null ? '/governance' : roleDefaultLanding(session)

  return (
    <aside className="ops-sidebar flex w-52 shrink-0 flex-col overflow-y-auto border-r border-stone-200 bg-white">
      <nav className="flex-1 px-3 py-4" aria-label="主导航">
        {NAV_GROUPS.map((group) => {
          const items = groups.find((candidate) => candidate.id === group.id)?.items ?? []
          if (items.length === 0) return null
          return (
            <section key={group.id} className="mb-5 last:mb-0">
              <h2 className="px-2 text-xs font-semibold text-stone-400">{group.label}</h2>
              <ul className="mt-1.5 space-y-0.5">
                {items.map((item) => (
                  <li key={item.path}>
                    <NavLink
                      to={item.path}
                      className={({ isActive }) =>
                        [
                          'block truncate rounded-lg px-3 py-2 text-sm',
                          isActive
                            ? 'bg-stone-900 font-medium text-white'
                            : 'text-stone-700 hover:bg-stone-100',
                        ].join(' ')
                      }
                    >
                      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={icons[item.path] ?? 'M4 4h16v16H4z M8 9h8M8 14h5'}/>
                      </svg>
                      <span className="truncate">{item.title}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </nav>
      <div className="border-t border-stone-100 p-3">
        <NavLink
          to={landingPath}
          className="block rounded-lg px-3 py-2 text-xs text-stone-500 hover:bg-stone-100"
        >
          回到我的首页
        </NavLink>
      </div>
    </aside>
  )
}
