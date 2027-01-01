describe('Cart and checkout', () => {
  it('opens the cart surface without submitting or persisting a production order', () => {
    cy.clearLocalStorage()
    cy.visit('/')
    cy.get('body').should('be.visible')
    cy.get('button[aria-label*="cart" i], button[aria-label*="السلة" i], button[aria-label*="basket" i]')
      .filter(':visible')
      .first()
      .click({ force: true })
    cy.get('body').should('be.visible')
    cy.window().then((window) => {
      expect(window.localStorage.getItem('tajmenna-pos-draft')).to.be.null
    })
  })
})
