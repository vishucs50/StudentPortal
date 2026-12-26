import "dotenv/config";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge" });
try {
  async function login(role) {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    page.on("dialog", (d) => d.accept());
    await page.goto("http://localhost:3000");
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await click(role);
    await page.fill("[name=password]", process.env.DEMO_PASSWORD);
    await click("Sign in");
    await page.waitForSelector("article section");
    return { page, click };
  }
  const student = await login("Student");
  const { page, click } = await login("Admin");
  await click("Incidents");
  for (const [change, result] of [
    ["Acknowledge", "Acknowledged"],
    ["Resolve", "Resolved"],
    ["Reopen", "Open"],
  ]) {
    await click("API burst");
    await click(change);
    await page
      .locator("tr")
      .filter({ hasText: "API burst" })
      .getByText(result, { exact: true })
      .first()
      .waitFor();
  }
  await click("Audit logs");
  const [csv] = await Promise.all([
    page.waitForEvent("download"),
    click("Export CSV"),
  ]);
  assert(csv.suggestedFilename().endsWith(".csv"));
  await click("Users & sessions");
  await page
    .locator("tr")
    .filter({ hasText: "student1" })
    .getByText("Revoke", { exact: true })
    .first()
    .click();
  await page.getByText("Changes saved").last().waitFor();
  await page.waitForSelector("article .skeleton", { state: "hidden" });
  await student.click("Refresh");
  await student.page.waitForSelector("form");
  await click("Sign out");
  await page.waitForSelector("form");
  console.log(
    "Incident transitions, audit export and session revocation passed",
  );
} finally {
  await browser.close();
}
