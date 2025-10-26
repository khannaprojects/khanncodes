import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'

import App from './App'
import { AppProviders } from '@/providers/app-providers'
import { useAuthStore } from '@/store/auth-store'

type Session = {
  user: {
    id: string
    name: string
    email: string
  }
  csrfToken: string
}

const mockGetSession = vi.fn<[], Promise<Session>>()
const mockLogin = vi.fn<[{ email: string; password: string }], Promise<Session>>()
const mockSignup = vi.fn()
const mockLogout = vi.fn()
const mockRequestPasswordReset = vi.fn()
const mockUpdateProfile = vi.fn()
const mockChangePassword = vi.fn()
const mockRefreshSession = vi.fn()

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}))

vi.mock('@/lib/auth-service', () => ({
  authService: {
    getSession: mockGetSession,
    login: mockLogin,
    signup: mockSignup,
    logout: mockLogout,
    requestPasswordReset: mockRequestPasswordReset,
    updateProfile: mockUpdateProfile,
    changePassword: mockChangePassword,
    refreshSession: mockRefreshSession,
  },
}))

function renderApp(initialEntries: string[] = ['/']) {
  return render(
    <AppProviders>
      <MemoryRouter initialEntries={initialEntries}>
        <App />
      </MemoryRouter>
    </AppProviders>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  useAuthStore.setState({ user: null, csrfToken: null, status: 'idle' })
})

describe('App', () => {
  it('renders the dashboard when a session is restored', async () => {
    mockGetSession.mockResolvedValueOnce({
      user: { id: '1', name: 'Ada Lovelace', email: 'ada@example.com' },
      csrfToken: 'csrf-token',
    })

    renderApp()

    expect(await screen.findByRole('heading', { name: /welcome to your client dashboard/i })).toBeInTheDocument()
  })

  it('redirects to login when the user is unauthenticated', async () => {
    mockGetSession.mockRejectedValueOnce(new Error('Unauthorized'))

    renderApp(['/settings'])

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeEnabled()
  })

  it('allows a user to sign in and access protected routes', async () => {
    mockGetSession.mockRejectedValueOnce(new Error('Unauthorized'))
    mockLogin.mockResolvedValueOnce({
      user: { id: '42', name: 'Grace Hopper', email: 'grace@example.com' },
      csrfToken: 'csrf-42',
    })

    renderApp(['/login'])

    const emailInput = await screen.findByLabelText(/email/i)
    const passwordInput = screen.getByLabelText(/password/i)
    const submitButton = screen.getByRole('button', { name: /sign in/i })

    const user = userEvent.setup()

    await user.type(emailInput, 'grace@example.com')
    await user.type(passwordInput, 'supersecret')
    await user.click(submitButton)

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({ email: 'grace@example.com', password: 'supersecret' })
    })

    expect(await screen.findByRole('heading', { name: /welcome to your client dashboard/i })).toBeInTheDocument()
  })
})
