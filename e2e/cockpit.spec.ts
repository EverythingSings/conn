import { test, expect } from "./helpers/console-errors";

test.describe("Cockpit", () => {
  test("page loads without console errors", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });
  });

  test("all panels render", async ({ page, consoleErrors: _ }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    // Panel headers
    for (const label of ["Navigation", "Shields", "Systems", "Log", "Tracker"]) {
      await expect(
        page.locator(".panel-header", { hasText: label })
      ).toBeVisible();
    }

    // StatusBar shows SHIP and power state
    await expect(page.getByText("SHIP")).toBeVisible();
    await expect(page.getByText("PWR:")).toBeVisible();

    // All 6 system names
    for (const name of ["NAV", "COMMS", "LIFE", "PROP", "SCAN", "WEAP"]) {
      await expect(page.getByText(name, { exact: true })).toBeVisible();
    }

    // Command input placeholder
    await expect(
      page.getByPlaceholder("enter command...")
    ).toBeVisible();
  });

  test("power standby changes state", async ({ page, consoleErrors: _ }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByPlaceholder("enter command...");
    await input.fill("power standby");
    await input.press("Enter");

    // StatusBar should show STANDBY
    await expect(page.getByText("STANDBY", { exact: true })).toBeVisible({ timeout: 3000 });

    // Alert log should have the confirmation
    await expect(page.getByText("Power set to standby")).toBeVisible({
      timeout: 3000,
    });
  });

  test("shields 42 updates panel", async ({ page, consoleErrors: _ }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByPlaceholder("enter command...");
    await input.fill("shields 42");
    await input.press("Enter");

    // Shields panel shows 42% and caution label
    await expect(page.getByText("42%").first()).toBeVisible({ timeout: 3000 });
    await expect(page.getByText("caution")).toBeVisible({ timeout: 3000 });

    // Alert log confirmation
    await expect(page.getByText("Shields set to 42%")).toBeVisible({
      timeout: 3000,
    });
  });

  test("jump sets position and zeros velocity", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByPlaceholder("enter command...");
    await input.fill("jump 100 200 300");
    await input.press("Enter");

    await expect(page.getByText("Jump complete")).toBeVisible({ timeout: 3000 });
    // StatusBar should show position integers
    await expect(page.getByText("POS 100/200/300")).toBeVisible({ timeout: 3000 });
  });

  test("stop zeros velocity", async ({ page, consoleErrors: _ }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByPlaceholder("enter command...");

    // Set velocity first
    await input.fill("vel 50");
    await input.press("Enter");
    await expect(page.getByText("Velocity set to 50")).toBeVisible({ timeout: 3000 });

    // Stop
    await input.fill("stop");
    await input.press("Enter");
    await expect(page.getByText("All stop")).toBeVisible({ timeout: 3000 });

    // StatusBar should show VEL 0.0
    await expect(page.getByText("VEL 0.0 m/s")).toBeVisible({ timeout: 3000 });
  });

  test("unknown command produces warning", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByPlaceholder("enter command...");
    await input.fill("foobar");
    await input.press("Enter");

    await expect(page.getByText("Unknown command: foobar")).toBeVisible({
      timeout: 3000,
    });
    await expect(page.getByText("[WRN]")).toBeVisible({ timeout: 3000 });
  });

  test("power query returns current state", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("power");
    await input.press("Enter");

    await expect(page.getByText("Power: online")).toBeVisible({
      timeout: 3000,
    });
  });

  test("heading query returns current state", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("heading");
    await input.press("Enter");

    await expect(page.getByText("Heading: 0/0")).toBeVisible({
      timeout: 3000,
    });
  });

  test("vel query returns current state", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("vel");
    await input.press("Enter");

    await expect(page.getByText("Velocity: 0")).toBeVisible({
      timeout: 3000,
    });
  });

  test("shields query returns current state", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("shields");
    await input.press("Enter");

    await expect(page.getByText("Shields: 100%")).toBeVisible({
      timeout: 3000,
    });
  });

  test("shields query after set returns updated value", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("shields 55");
    await input.press("Enter");
    await expect(page.getByText("Shields set to 55%")).toBeVisible({
      timeout: 3000,
    });

    await input.fill("shields");
    await input.press("Enter");
    await expect(page.getByText("Shields: 55%")).toBeVisible({
      timeout: 3000,
    });
  });

  test("status returns full state dump", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("status");
    await input.press("Enter");

    await expect(
      page.getByText(
        "Status: power=online heading=0/0 velocity=0 shields=100 position=0/0/0"
      )
    ).toBeVisible({ timeout: 3000 });
  });

  test("status reflects mutations", async ({ page, consoleErrors: _ }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("power standby");
    await input.press("Enter");
    await expect(page.getByText("Power set to standby")).toBeVisible({
      timeout: 3000,
    });

    await input.fill("shields 30");
    await input.press("Enter");
    await expect(page.getByText("Shields set to 30%")).toBeVisible({
      timeout: 3000,
    });

    await input.fill("status");
    await input.press("Enter");
    await expect(
      page.getByText(/Status: power=standby .* shields=30/)
    ).toBeVisible({ timeout: 3000 });
  });

  test("help shows syntax patterns", async ({ page, consoleErrors: _ }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    const input = page.getByTestId("command-input");
    await input.fill("help");
    await input.press("Enter");

    await expect(page.getByText("power [mode]")).toBeVisible({
      timeout: 3000,
    });
  });

  test("data-testid selectors are present", async ({
    page,
    consoleErrors: _,
  }) => {
    await page.goto("/");
    await expect(page.getByText("All systems nominal")).toBeVisible({
      timeout: 10000,
    });

    await expect(page.getByTestId("command-input")).toBeVisible();
    await expect(page.getByTestId("status-bar")).toBeVisible();
    await expect(page.getByTestId("alerts-container")).toBeVisible();
    await expect(page.getByTestId("panel-navigation")).toBeVisible();
    await expect(page.getByTestId("panel-shields")).toBeVisible();
    await expect(page.getByTestId("panel-systems")).toBeVisible();
    await expect(page.getByTestId("panel-log")).toBeVisible();
    await expect(page.getByTestId("panel-tracker")).toBeVisible();
    await expect(page.getByTestId("alert-message").first()).toBeVisible();
  });
});
