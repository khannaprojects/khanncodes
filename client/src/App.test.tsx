import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

import App from './App'
import { AppProviders } from '@/providers/app-providers'

function renderApp(initialEntries = ['/']) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  )
}

describe('App', () => {
  it('renders navigation and dashboard content', () => {
    renderApp()

    expect(screen.getByRole('link', { name: /dashboard/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /settings/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /welcome to your client dashboard/i })).toBeInTheDocument()
  })

  it('toggles theme using the theme switcher', async () => {
    renderApp()

    const button = await screen.findByRole('button', { name: /switch to dark theme/i })
    const user = userEvent.setup()

    expect(document.documentElement.classList.contains('dark')).toBe(false)

    await user.click(button)

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(button).toHaveAttribute('aria-label', 'Switch to light theme')
  })
})
