describe('Storefront', () => {
  beforeEach(() => {
    cy.visit('/')
  })

  it('renders the main page', () => {
    cy.get('body').should('be.visible')
    cy.get('header').should('exist')
  })

  it('loads product images without broken local assets', () => {
    cy.get('img').each(($img) => {
      const image = $img[0] as HTMLImageElement
      if (image.complete) {
        expect(image.naturalWidth).to.be.greaterThan(0)
      }
    })
  })
})
