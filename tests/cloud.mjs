import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";

// Use only with the private EC2 tunnel. Never store the remote password on disk.
const credential = execFileSync(
  "powershell.exe",
  ["-NoProfile", "-File", "deploy/connect.ps1", "-ShowPassword"],
  { encoding: "utf8" },
).trim();
if (!/^DEMO_PASSWORD=[0-9a-f]{24}$/.test(credential))
  throw Error("Check the EC2 demo configuration");
const browser = await chromium.launch({ channel: "msedge" });
try {
  mkdirSync("screenshots/cloud", { recursive: true });
  for (const role of ["Student", "Faculty", "Admin"]) {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    });
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    await page.goto("http://localhost:3100");
    await click(role);
    await page.fill("[name=password]", credential.split("=")[1]);
    await click("Sign in");
    await page.waitForSelector("article section");
    await page.screenshot({ path: "screenshots/cloud/" + role + ".png" });
    console.log(role, "authenticated");
    if (role === "Admin") {
      if (process.argv.includes("--lab")) {
        await click("Simulation lab");
        await click("Run All Scenarios");
        await page.getByText("Measured results").waitFor({ timeout: 120000 });
        await page
          .getByRole("button", { name: "Run All Scenarios" })
          .waitFor({ timeout: 120000 });
        await page.waitForSelector("tbody tr", { timeout: 120000 });
      }
      await click("Evaluation");
      await page.waitForSelector("tbody tr");
      const rows = await page.locator("tbody tr").allInnerTexts();
      console.log(rows.join("\n"));
      const [csv] = await Promise.all([
        page.waitForEvent("download"),
        click("Export CSV"),
      ]);
      await csv.saveAs("screenshots/cloud/results.csv");
      await page.waitForTimeout(4300);
      await page.screenshot({
        path: "screenshots/cloud/Evaluation.png",
        fullPage: true,
      });
      await click("Overview");
      await page.waitForSelector(".metrics");
      await page.waitForTimeout(1000);
      await page.screenshot({
        path: "screenshots/cloud/Overview.png",
        fullPage: true,
      });
      assert.equal(
        rows.slice(0, 9).filter((r) => r.includes("Pass")).length,
        9,
      );
    }
    await click("Sign out");
    await page.waitForSelector("form");
    await page.close();
  }
} finally {
  await browser.close();
}
