import { Outlet } from 'react-router-dom'

import { Footer } from './footer'
import { Navigation } from './navigation'
import { Sidebar } from './sidebar'

export function AppLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus-visible:fixed focus-visible:left-1/2 focus-visible:top-4 focus-visible:-translate-x-1/2 focus-visible:rounded-md focus-visible:bg-primary focus-visible:px-4 focus-visible:py-2 focus-visible:text-sm focus-visible:font-semibold focus-visible:text-primary-foreground focus-visible:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
      >
        Skip to main content
      </a>
      <Navigation />
      <div className="flex flex-1 flex-col md:flex-row">
        <Sidebar />
        <main id="main-content" className="flex-1 bg-background">
          <div className="container flex max-w-6xl flex-1 flex-col gap-6 py-8">
            <Outlet />
          </div>
        </main>
      </div>
      <Footer />
    </div>
  )
}
