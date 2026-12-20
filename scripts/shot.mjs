import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "owner@vastra.test");
await page.type('input[type="password"]', "vastra123");
await page.click("button.btn-primary");
await page.waitForFunction(() => location.pathname === "/pos", { timeout: 15000 });
await new Promise((r) => setTimeout(r, 5000));
await page.screenshot({ path: "D:/POS-Ref/shot-pos.png" });

await page.goto("http://localhost:3000/reports", { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 2000));
await page.screenshot({ path: "D:/POS-Ref/shot-reports.png", fullPage: true });

await browser.close();
console.log("screenshots saved");
