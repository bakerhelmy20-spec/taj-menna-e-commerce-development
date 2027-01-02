describe('Admin route protection', () => {
  it('does not expose sensitive admin UI to an anonymous visitor', () => {
    cy.visit('/admin/login', { failOnStatusCode: false })
    cy.get('body').should('be.visible')
    cy.get('input[type="password"]').should('exist')
    cy.get('.admin-layout').should('not.exist')
  })

  it('rejects unauthenticated admin API requests', () => {
    cy.request({
      method: 'POST',
      url: '/api/admin/kiosk',
      failOnStatusCode: false,
      body: {},
    }).its('status').should('eq', 401)

    cy.request({
      method: 'POST',
      url: '/api/admin/upload-image',
      failOnStatusCode: false,
      body: {},
    }).its('status').should('eq', 401)
  })
})
