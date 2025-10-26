describe('Authentication flow', () => {
  const user = {
    id: 'user-1',
    name: 'Grace Hopper',
    email: 'grace@example.com',
  }

  beforeEach(() => {
    cy.intercept('GET', '**/auth/session', { statusCode: 200, body: { user, csrfToken: 'csrf-token' } }).as('sessionAuthenticated')
    cy.intercept({ method: 'GET', url: '**/auth/session', times: 1 }, { statusCode: 401, body: { message: 'Unauthorized' } }).as(
      'sessionUnauthenticated',
    )
    cy.intercept('POST', '**/auth/login', (req) => {
      expect(req.body).to.deep.equal({ email: 'grace@example.com', password: 'supersecret' })
      req.reply({ statusCode: 200, body: { user, csrfToken: 'csrf-token' } })
    }).as('login')
    cy.intercept('POST', '**/auth/refresh', { statusCode: 200, body: { user, csrfToken: 'csrf-token' } }).as('refresh')
    cy.intercept('POST', '**/auth/logout', (req) => {
      expect(req.headers['x-csrf-token']).to.equal('csrf-token')
      req.reply({ statusCode: 200, body: { message: 'signed out' } })
    }).as('logout')
  })

  it('signs in, persists a session, and signs out', () => {
    cy.visit('/')

    cy.wait('@sessionUnauthenticated')
    cy.url().should('include', '/login')

    cy.findByLabelText(/email/i).type('grace@example.com')
    cy.findByLabelText(/password/i).type('supersecret')
    cy.findByRole('button', { name: /sign in/i }).click()

    cy.wait('@login')

    cy.url().should('eq', `${Cypress.config().baseUrl}/`)
    cy.findByRole('heading', { name: /welcome to your client dashboard/i }).should('be.visible')

    cy.reload()
    cy.wait('@sessionAuthenticated')
    cy.findByRole('heading', { name: /welcome to your client dashboard/i }).should('be.visible')

    cy.findByRole('button', { name: /grace hopper/i }).click()
    cy.findByRole('button', { name: /sign out/i }).click()

    cy.wait('@logout')
    cy.url().should('include', '/login')
    cy.findByRole('heading', { name: /welcome back/i }).should('be.visible')
  })
})
