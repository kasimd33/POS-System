import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "manager@bsmart.test");
await page.type('input[type="password"]', "bsmart123");
await page.click("button.btn-primary");
await page.waitForFunction(() => location.pathname === "/pos", { timeout: 15000 });
await new Promise((r) => setTimeout(r, 1500));
// click the "Analytics" pill in the PillNav
await page.evaluate(() => {
  const links = [...document.querySelectorAll("nav a")].map((x) => x.textContent);
  console.log("nav anchors:", JSON.stringify(links));
  // labels are doubled by the roll-hover faces — that is by design
  const a = [...document.querySelectorAll("nav a")].find((x) => x.textContent.includes("Analytics"));
  if (!a) throw new Error("Analytics pill not found; anchors=" + JSON.stringify(links));
  a.click();
});
await page.waitForFunction(() => location.pathname === "/reports", { timeout: 10000 });
console.log("PillNav navigation: OK (Billing → Analytics via client Link)");
const items = await page.evaluate(() => [...document.querySelectorAll("nav a")].map((a) => a.textContent.trim()).join(", "));
console.log("manager nav items:", items);
await browser.close();
