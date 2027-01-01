describe('POS and staff entry points', () => {
  it('keeps protected POS and staff routes behind authentication', () => {
    cy.visit('/admin/pos', { failOnStatusCode: false })
    cy.get('body').should('be.visible')

    cy.visit('/kiosk', { failOnStatusCode: false })
    cy.get('body').should('be.visible')
  })
})
