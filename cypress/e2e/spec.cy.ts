describe("فحص شامل للمتجر ولوحة الأدمن", () => {
  Cypress.on("uncaught:exception", () => false);

  it("1. فحص الصفحة الرئيسية والصور والروابط الداخلية", () => {
    cy.visit("/");
    cy.get("body").should("be.visible");

    cy.get("img").each(($img) => {
      const image = $img[0] as HTMLImageElement;
      if (image.complete) {
        expect(image.naturalWidth).to.be.greaterThan(0);
      }
    });

    const visitedLinks = new Set<string>();
    cy.get('a[href^="/"]').each(($a) => {
      const href = $a.attr("href");
      if (href && !visitedLinks.has(href) && !href.startsWith("/admin")) {
        visitedLinks.add(href);
        cy.request({ url: href, failOnStatusCode: false }).then((res) => {
          expect(res.status, `فحص الرابط ${href}`).to.be.lessThan(500);
        });
      }
    });
  });

  it("2. تسجيل دخول الأدمن وفحص صفحات وتبويبات وأزرار لوحة التحكم", () => {
    cy.visit("/admin");

    cy.env(["ADMIN_EMAIL", "ADMIN_PASSWORD"]).then(({ ADMIN_EMAIL, ADMIN_PASSWORD }) => {
      cy.get('input[type="email"], input[name*="email" i], input[placeholder*="@"]')
        .first()
        .should("be.visible")
        .clear()
        .type(ADMIN_EMAIL);

      cy.get('input[type="password"], input[name*="password" i]')
        .first()
        .should("be.visible")
        .clear()
        .type(ADMIN_PASSWORD, { log: false });

      cy.get('button[type="submit"], button')
        .filter(":visible")
        .first()
        .click({ force: true });
    });

    cy.wait(3000);
    cy.get("body").should("be.visible");

    // فحص عدد الأزرار والتبويبات الظاهرة والتأكد من صلاحيتها
    cy.get("button:visible, [role='tab']:visible").should("have.length.greaterThan", 0);

    // ضغط آمن على التبويبات والأزرار غير الخطيرة مع إغلاق أي مودال أو درج يفتح
    const clickedLabels = new Set<string>();

    function clickNextSafeButton() {
      cy.get("body").then(($body) => {
        const candidates = $body
          .find("button:visible, [role='tab']:visible")
          .toArray()
          .filter((el) => {
            const $el = Cypress.$(el);
            const text = ($el.text() || "").trim();
            const ariaLabel = ($el.attr("aria-label") || "").trim();
            const key = `${text}__${ariaLabel}`;

            if (!key || clickedLabels.has(key)) return false;
            if ($el.is(":disabled")) return false;
            if (/حذف|مسح|إلغاء|خروج|تأكيد|إرسال|حفظ|delete|remove|logout|sign out|confirm|save|submit/i.test(text)) {
              return false;
            }
            return true;
          });

        if (candidates.length === 0) return;

        const target = candidates[0];
        const text = (Cypress.$(target).text() || "").trim();
        const ariaLabel = (Cypress.$(target).attr("aria-label") || "").trim();
        clickedLabels.add(`${text}__${ariaLabel}`);

        cy.wrap(target).click({ force: true });
        cy.wait(400);
        cy.get("body").type("{esc}", { force: true });
        cy.wait(250);
        cy.get("body").should("be.visible");

        clickNextSafeButton();
      });
    }

    clickNextSafeButton();

    // فحص أي روابط فرعية داخل /admin
    cy.get("body").then(($body) => {
      const adminLinks = new Set<string>();
      $body.find('a[href^="/admin"]').each((_, link) => {
        const href = Cypress.$(link).attr("href");
        if (href && !adminLinks.has(href)) {
          adminLinks.add(href);
        }
      });

      adminLinks.forEach((href) => {
        cy.visit(href, { failOnStatusCode: false });
        cy.get("body").should("be.visible");
      });
    });
  });
});