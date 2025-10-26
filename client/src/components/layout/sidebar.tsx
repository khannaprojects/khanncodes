import { NavLink } from 'react-router-dom'

import { cn } from '@/lib/utils'
import { navigationLinks } from './navigation'

const secondaryLinks = [
  { to: '/reports', label: 'Reports', disabled: true },
  { to: '/billing', label: 'Billing', disabled: true },
]

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r bg-muted/30 p-4 md:block">
      <nav aria-label="Sidebar" className="space-y-6 text-sm">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Main</p>
          <div className="space-y-1">
            {navigationLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'block rounded-md px-3 py-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2',
                    isActive ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Coming soon</p>
          <div className="space-y-1">
            {secondaryLinks.map((item) => (
              <span
                key={item.to}
                className="block cursor-not-allowed rounded-md px-3 py-2 text-muted-foreground/70"
                aria-disabled="true"
              >
                {item.label}
              </span>
            ))}
          </div>
        </div>
      </nav>
    </aside>
  )
}
