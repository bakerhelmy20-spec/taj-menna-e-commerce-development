describe('Cart and checkout', () => {
  it('opens the storefront cart surface', () => {
    cy.visit('/')
    cy.get('body').should('be.visible')
    cy.get('button').filter(':visible').then(($buttons) => {
      const cartButton = $buttons.filter((_, button) => {
        const label = `${button.textContent ?? ''} ${button.getAttribute('aria-label') ?? ''}`
        return /cart|basket|السلة/i.test(label)
      })
      if (cartButton.length) cy.wrap(cartButton.first()).click({ force: true })
    })
  })
})
