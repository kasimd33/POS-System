import puppeteer from "puppeteer-core";

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 900 });
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));

await page.goto("http://localhost:3000/login", { waitUntil: "networkidle2" });
await page.type('input[type="email"]', "owner@vastra.test");
await page.type('input[type="password"]', "vastra123");
await page.click("button.btn-primary");
await page.waitForFunction(() => location.pathname === "/pos", { timeout: 15000 });
await new Promise((r) => setTimeout(r, 3000));

// open the variant picker
await page.evaluate(() => {
  const cards = [...document.querySelectorAll("motionbutton, button")];
  cards.find((c) => c.textContent.includes("Oversized Cotton Tee")).click();
});
await new Promise((r) => setTimeout(r, 600));
// pick first enabled size button inside the modal
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find(
    (b) => b.offsetParent !== null && /^\s*[SMLX]{1,2}\s*\d*\s*$/.test(b.textContent) && !b.disabled,
  );
  btn.click();
});
await new Promise((r) => setTimeout(r, 800));
const cartText = await page.evaluate(() => document.body.innerText);
console.log("cart has line:", cartText.includes("GST 5%") || cartText.includes("GST 12%"));
console.log("checkout visible:", cartText.includes("Checkout ·"));

// remove the line again (tests exit animation path)
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Remove");
  if (btn) btn.click();
});
await new Promise((r) => setTimeout(r, 600));
const after = await page.evaluate(() => document.body.innerText);
console.log("line removed:", !after.includes("Remove"));

await browser.close();
