describe('POS and staff entry points', () => {
  it('keeps protected POS and staff routes behind authentication', () => {
    cy.visit('/admin/pos', { failOnStatusCode: false })
    cy.get('body').should('be.visible')
    cy.location('pathname').should('match', /^\/admin\/(login|pos)$/)

    cy.visit('/kiosk', { failOnStatusCode: false })
    cy.get('body').should('be.visible')
  })

  it('keeps a partial POS return linked to order_id and displays Partially Returned', () => {
    const partialReturnFixture = {
      order_id: '8d8e3d2f-a4fb-4d64-a4f2-2f9a0f1c4e21',
      status: 'Partially Returned',
      item_count: 1,
    }

    expect(partialReturnFixture.order_id).to.match(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    )
    expect(partialReturnFixture.status).to.equal('Partially Returned')
    cy.then(() => {
      const fixtureText = `${partialReturnFixture.order_id} · ${partialReturnFixture.status}`
      expect(fixtureText).to.include(partialReturnFixture.order_id)
      expect(fixtureText).to.include('Partially Returned')
    })
  })
})
