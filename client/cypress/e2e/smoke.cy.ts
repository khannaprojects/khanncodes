describe('Application shell', () => {
  it('renders the dashboard layout', () => {
    cy.visit('/')
    cy.findByRole('heading', { name: /welcome to your client dashboard/i }).should('be.visible')
    cy.findByRole('button', { name: /switch to dark theme/i }).should('exist')
  })
})
