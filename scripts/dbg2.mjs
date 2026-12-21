import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "manager@bsmart.test");
await page.type('input[type="password"]', "bsmart123");
await page.click("button.btn-primary");
await new Promise((r) => setTimeout(r, 4000));
console.log("pathname:", await page.evaluate(() => location.pathname));
console.log("body:", (await page.evaluate(() => document.body.innerText)).slice(0, 200));
await browser.close();
