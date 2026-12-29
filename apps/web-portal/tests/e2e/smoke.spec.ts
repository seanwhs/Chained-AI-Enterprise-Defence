import { expect, test } from "@playwright/test";

test.describe("Chained AI Defense Academy — core learner journeys", () => {
  test("home page renders with registry-driven stats", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Chained AI Defense Academy/);
    await expect(page.getByRole("heading", { level: 1, name: /Chained AI & Enterprise Defense/ })).toBeVisible();
    await expect(page.getByText("57 controls")).toBeVisible();
  });

  test("case study expands stage eight with control chips", async ({ page }) => {
    await page.goto("/case-study");
    await page.getByRole("button", { name: "8", exact: true }).click();
    await expect(page.getByText("CTRL-MCP-001").first()).toBeVisible();
    await expect(page.getByText("Defensive architecture")).toBeVisible();
  });

  test("tools page lints the synthetic MCP sample end to end", async ({ page }) => {
    await page.goto("/tools");
    await page.getByRole("button", { name: "Load synthetic sample" }).click();
    await page.getByRole("button", { name: "Run assessment" }).click();
    await expect(page.getByText("MCP-AUTH-001")).toBeVisible();
    await expect(page.getByText("FAIL").first()).toBeVisible();
  });

  test("simulator shows baseline exposure and assumptions", async ({ page }) => {
    await page.goto("/simulator");
    await expect(page.getByText("Exposure score", { exact: true })).toBeVisible();
    await expect(page.getByText("Entry components")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Documented assumptions" })).toBeVisible();
  });

  test("soc lab loads the synthetic dataset", async ({ page }) => {
    await page.goto("/soc");
    await expect(page.getByText("457 / 457 events")).toBeVisible();
    await expect(page.getByText("Guided investigation into anomalous SAML assertions")).toBeVisible();
  });

  test("game renders level one with deploy options", async ({ page }) => {
    await page.goto("/game");
    await expect(page.getByText("Level 1/8")).toBeVisible();
    await expect(page.getByRole("button", { name: "Deploy & check" })).toBeDisabled();
    await page.getByText("CTRL-", { exact: false }).first().click();
    await expect(page.getByRole("button", { name: "Deploy & check" })).toBeEnabled();
  });

  test("references page lists the registry register", async ({ page }) => {
    await page.goto("/references");
    await expect(page.getByText("[REF-001]").first()).toBeVisible();
    await expect(page.getByText("Zero trust", { exact: false }).first()).toBeVisible();
  });
});
