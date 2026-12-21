import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
// manager entry screen
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "manager@bsmart.test");
await page.type('input[type="password"]', "bsmart123");
await page.click("button.btn-primary");
await page.waitForFunction(() => location.pathname === "/pos", { timeout: 30000 });
await page.goto("http://localhost:3000/", { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 2500));
await page.screenshot({ path: "D:/POS-Ref/shot-entry-role.png" });
// POS screen with role-based greeting + pill
await page.goto("http://localhost:3000/pos", { waitUntil: "networkidle2" });
await new Promise((r) => setTimeout(r, 3500));
await page.screenshot({ path: "D:/POS-Ref/shot-pos-role.png" });
await browser.close();
console.log("saved");
