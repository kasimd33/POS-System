import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "manager@vastra.test");
await page.type('input[type="password"]', "bsmart123");
await page.click("button.btn-primary");
await page.waitForFunction(() => location.pathname === "/pos", { timeout: 15000 });
await page.goto("http://localhost:3000/reports", { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 2000));
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Modify stock"))?.click());
await new Promise((r) => setTimeout(r, 500));
// type a SKU into the scan box and hit Enter
await page.type("input[placeholder='Scan now…']", "OCT-WHI-M");
await page.keyboard.press("Enter");
await new Promise((r) => setTimeout(r, 1200));
await page.screenshot({ path: "D:/POS-Ref/shot-price-editor.png" });
await browser.close();
console.log("saved");
