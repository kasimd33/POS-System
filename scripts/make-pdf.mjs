import puppeteer from "puppeteer-core";
import { pathToFileURL } from "url";

const browser = await puppeteer.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
  args: ["--no-sandbox"],
});
const page = await browser.newPage();
await page.goto(pathToFileURL("D:/POS System/docs/documentation.html").href, {
  waitUntil: "networkidle0",
});
await page.pdf({
  path: "D:/POS System/docs/BSmart-POS-Documentation.pdf",
  format: "A4",
  printBackground: true,
  margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" },
});
await browser.close();
console.log("PDF written");
