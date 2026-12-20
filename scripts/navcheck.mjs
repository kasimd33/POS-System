import puppeteer from "puppeteer-core";
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "manager@vastra.test");
await page.type('input[type="password"]', "bsmart123");
await page.click("button.btn-primary");
await new Promise((r) => setTimeout(r, 4000));
const nav = await page.evaluate(() =>
  [...document.querySelectorAll("header a")].map((a) => a.textContent.trim()).join(" | "),
);
console.log("NAV:", nav);
const role = await page.evaluate(() => document.body.innerText.slice(0, 120));
console.log(role);
await browser.close();
