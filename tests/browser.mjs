import "dotenv/config";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const role of ["Admin", "Faculty", "Student"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => console.log(e.message));
    page.on("dialog", (d) => d.accept());
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    async function shot(name) {
      await page.waitForTimeout(name === "dashboard" ? 4200 : 500);
      await page.screenshot({ path: "screenshots/" + name + ".png" });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await page.goto(process.env.NEXTAUTH_URL);
    await page.waitForSelector("form");
    if (role === "Admin") await shot("login");
    await click(role);
    await page.fill("[name=password]", process.env.DEMO_PASSWORD);
    await click("Sign in");
    await page.waitForSelector("article section");
    if (role === "Admin") {
      if (process.argv.includes("--lab")) {
        await click("Simulation lab");
        await click("Run All Scenarios");
        await page.waitForSelector("article tbody tr", { timeout: 90000 });
        await page.waitForSelector("article .skeleton", { state: "hidden" });
        await page
          .getByRole("button", { name: "Run All Scenarios" })
          .waitFor({ timeout: 90000 });
        await click("Evaluation");
        await page.waitForSelector("tbody tr");
        console.log(await page.locator("tbody").first().innerText());
        await shot("results");
      }
      await click("Overview");
      await page.waitForSelector(".metrics");
      await shot("dashboard");
      for (const name of [
        "Incidents",
        "Audit logs",
        "Users & sessions",
        "Security policies",
        "Examinations",
      ]) {
        await click(name);
        await page.waitForSelector("article section");
        await shot(name);
      }
    } else {
      await shot(role);
      if (role === "Student") {
        const [dl] = await Promise.all([
          page.waitForEvent("download"),
          click("Request"),
        ]);
        assert(dl.suggestedFilename().endsWith(".txt"));
      } else {
        await page
          .locator("input[type=file]")
          .first()
          .setInputFiles({
            name: "test.txt",
            mimeType: "text/plain",
            buffer: Buffer.from(
              "Cloud Computing \u2022 Practice paper\nExplain role-based access control.",
            ),
          });
        await page.getByText("Changes saved").waitFor();
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(role + "-mobile");
    await click("Toggle navigation");
    await click("My account");
    await page.waitForSelector("tbody tr");
    await shot(role + "-account");
    await click("Toggle navigation");
    await click("Sign out");
    await page.waitForSelector("form");
    console.log(role, "ok");
    await page.close();
  }
} finally {
  await browser.close();
}
