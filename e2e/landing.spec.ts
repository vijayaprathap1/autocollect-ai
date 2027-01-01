import { test, expect } from "@playwright/test";

test.describe("service homepage", () => {
  test("explains the service and offers a free review by email", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "under your firm’s name",
    );
    await expect(
      page
        .getByRole("link", { name: "Get a free review of one client" })
        .first(),
    ).toHaveAttribute("href", /^mailto:.+subject=Free%20review/);
    await expect(page.getByText(/^Example data\./)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "One simple price" }),
    ).toBeVisible();
  });

  test("keeps the software page unlinked and sign in in the footer", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('a[href^="/software"]')).toHaveCount(0);
    await expect(page.locator('a[href="/signup"]')).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(1);
    await page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "Sign in" })
      .click();
    await expect(page).toHaveURL(/\/login$/);
  });

  test("avoids wording that does not describe the service", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // textContent also covers the closed FAQ answers.
    const text = await page.locator("#root").textContent();
    expect(text).not.toMatch(/collections?\b|collector|debt|recovery/i);
  });

  test("fits a phone screen without sideways scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe("software page", () => {
  test("explains the product and leads anonymous visitors to sign up", async ({
    page,
  }) => {
    await page.goto("/software");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Stop chasing invoices.",
    );
    await expect(
      page.getByRole("heading", { name: "The default sequence" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Growth" })).toBeVisible();

    await page.getByRole("link", { name: "Start free" }).first().click();
    await expect(page).toHaveURL(/\/signup$/);
  });

  test("is kept out of search results", async ({ page }) => {
    await page.goto("/software");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex",
    );
  });

  test("navigation reaches pricing and sign in", async ({ page }) => {
    await page.goto("/software");
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Pricing" })
      .click();
    await expect(page).toHaveURL(/#pricing$/);
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Sign in" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Sign in to your workspace" }),
    ).toBeVisible();
  });

  test("mobile menu opens and links to sign up", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/software");
    await page.getByRole("button", { name: "Open menu" }).click();
    await page
      .locator("#mobile-menu")
      .getByRole("link", { name: "Start free" })
      .click();
    await expect(page).toHaveURL(/\/signup$/);
  });
});

test.describe("legal pages", () => {
  test("terms and privacy are reachable from the homepage footer", async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "Privacy" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Privacy Policy" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Who we share it with/ }),
    ).toBeVisible();

    await page
      .getByRole("navigation", { name: "Footer" })
      .getByRole("link", { name: "Terms" })
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Terms of Service" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Governing law/ }),
    ).toBeVisible();
  });

  test("security and DPA pages are reachable from the footer and link to each other", async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByRole("navigation", { name: "Footer" })
      .locator('a[href="/security"]')
      .click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Security" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Reporting a vulnerability/ }),
    ).toBeVisible();

    await page
      .getByRole("article")
      .getByRole("link", { name: "Data Processing Agreement" })
      .first()
      .click();
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Data Processing Agreement",
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /Sub-processors/ }),
    ).toBeVisible();

    const txt = await page.request.get("/.well-known/security.txt");
    expect(txt.status()).toBe(200);
    expect(await txt.text()).toContain("Contact: mailto:");
  });

  test("signup links to the terms it asks people to accept", async ({
    page,
  }) => {
    await page.goto("/signup");
    await page.getByRole("link", { name: "Terms of Service" }).click();
    await expect(page).toHaveURL(/\/terms$/);
  });
});
