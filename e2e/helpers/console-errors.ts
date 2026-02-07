import { test as base, expect } from "@playwright/test";

type ConsoleErrorFixtures = {
  consoleErrors: string[];
};

export const test = base.extend<ConsoleErrorFixtures>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        errors.push(msg.text());
      }
    });

    page.on("pageerror", (err) => {
      errors.push(err.message);
    });

    await use(errors);

    expect(errors, "Expected zero console errors").toEqual([]);
  },
});

export { expect } from "@playwright/test";
