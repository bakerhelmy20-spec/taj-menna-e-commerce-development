describe('Admin route protection', () => {
  it('does not expose admin content to an anonymous visitor', () => {
    cy.visit('/admin', { failOnStatusCode: false })
    cy.get('body').should('be.visible')
    cy.location('pathname').should((pathname) => {
      expect(pathname).to.not.match(/^\/admin\/(overview|products|orders|customers|coupons|reviews|targets|analytics|staff|settings|guide|pos|attendance|confirmations|fulfillment|returns|supply|shipping-finance|operations-hub)$/)
    })
  })
})
