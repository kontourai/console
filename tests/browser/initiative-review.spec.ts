import { test, expect } from "@playwright/test";

test("local review keeps summaries separate and never connects to a stored hub", async ({page}) => {
  const calls: string[] = [];
  page.on("request", req => { if (["fetch", "eventsource", "xhr"].includes(req.resourceType())) calls.push(req.url()); });
  await page.addInitScript(() => localStorage.setItem("kontour.console.connection.v1", JSON.stringify({hubUrl: "https://example.org/"})));
  await page.route("**/review.json", route => route.fulfill({ json: {
    schema: "kontour.initiatives/1", observedAt: 100, refreshBy: 101,
    projects: [
      { name: "Orchard", phase: "monitored", next: "Confirm dates.", href: "https://example.org/tasks",
        checks: [{label: "Delivery", state: "pass"}, {label: "Dates", state: "missing"}] },
      { name: "Field test", phase: "rehearsal", next: "Check the sample.", href: "https://example.org/", checks: [] }
    ],
  }}));
  await page.goto("/review");
  await expect(page.getByText("1 of 2 checks passed at review")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Refresh due");
  await page.locator("summary").click();
  await expect(page.getByRole("listitem").first()).toContainText("Dates");
  await page.getByRole("button", { name: "Open checks" }).click();
  await expect(page.getByRole("link")).toHaveAttribute("href", "https://example.org/tasks");
  await page.getByRole("button", { name: "All", exact: true }).click();
  await page.getByRole("button", { name: /Field test/ }).click();
  await expect(page.getByRole("article", {name: "Field test"})).toBeVisible();
  await page.getByRole("button", { name: "Rehearsals" }).click();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("heading", { name: "Field test" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(calls.length).toBeGreaterThan(0);
  expect(calls.every(u => new URL(u).pathname === "/review.json")).toBe(true);
});

test("missing data never renders a false success", async ({page}) => {
  await page.route("**/review.json", route => route.fulfill({ json: { projects: [] } }));
  await page.goto("/review");
  await expect(page.getByRole("status")).toContainText("Review unavailable");
  await expect(page.getByRole("link")).toHaveCount(0);
});

test("expired results stay historical and a failed refresh cannot reuse a passing body", async ({ page }) => {
  const json = {
    schema: "kontour.initiatives/1", observedAt: 100, refreshBy: 101,
    projects: [{ name: "Orchard", phase: "monitored", next: "Confirm dates.", href: "https://example.org/",
      checks: [{label: "Delivery", state: "pass"}] }],
  };
  let status = 200;
  await page.route("**/review.json", route => route.fulfill({ status, json }));
  await page.goto("/review");
  await expect(page.getByRole("heading", { name: "All checks passed at review" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Refresh due");
  status = 503;
  await page.reload();
  await expect(page.getByRole("status")).toContainText("Review unavailable");
  await expect(page.getByRole("link")).toHaveCount(0);
});

test("operator can distinguish failures from absent evidence on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const item = { phase: "monitored", next: "Inspect the check.", href: "https://example.org/tasks" };
  await page.route("**/review.json", route => route.fulfill({ json: {
    schema: "kontour.initiatives/1", observedAt: 100, refreshBy: 101,
    projects: [
      { ...item, name: "Archive", checks: [{ label: "Date", state: "stale" }] },
      { ...item, name: "Orchard", checks: [{ label: "Run", state: "fail" }, { label: "Scope", state: "missing" }] },
    ],
  }}));
  await page.goto("/review");
  await expect(page.getByText("1 failed or invalid · 2 missing or stale")).toBeVisible();
  await expect(page.getByRole("article", { name: "Orchard" })).toBeVisible();
  await page.getByRole("button", { name: "Failed or invalid" }).click();
  await expect(page.getByRole("button", { name: /Archive/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Missing or stale" }).click();
  await page.getByRole("button", { name: /Archive/ }).click();
  await expect(page.getByRole("article", { name: "Archive" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Orchard/ })).toBeVisible();
  await expect(page.getByText("0 of 3 checks passed at review")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("one example distinguishes failure from missing evidence and offers no real handoff", async ({page}) => {
  const { exampleReview } = await import("../../console-server/src/console-foundation/review-example");
  await page.route("**/review.json", route => route.fulfill({
    headers: { "X-Console-Example": "fictional" }, json: exampleReview(Date.now())
  }));
  await page.goto("/review");
  await expect(page.getByText(/Fictional checkout example/)).toBeVisible();
  await expect(page.getByText("3 of 5 checks passed at review")).toBeVisible();
  await expect(page.getByRole("article")).toContainText("Compare a paid order");
  await page.getByRole("button", {name: "Missing or stale"}).click();
  await expect(page.getByRole("article")).toContainText("phone recording");
  await page.getByRole("button", {name: "Checkout →"}).click();
  await expect(page.getByRole("article")).toContainText("Receipt includes delivery fee");
  await expect(page.getByRole("link")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
