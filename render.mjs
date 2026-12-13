// Render print.html to print files for a 21 × 21 cm photo book.
//   node render.mjs [http://localhost:8765]
// Needs puppeteer-core (npm i puppeteer-core) and Google Chrome.
// Output: export/pages/couverture.jpg, 001.jpg … NNN.jpg, dos.jpg (2480 × 2480 px = 21 cm at 300 dpi)
//         export/carnets-21x21.pdf (one 210 × 210 mm page per sheet, cover first, back last)
import puppeteer from "puppeteer-core";
import { mkdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const base = process.argv[2] || "http://localhost:8765";
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PX = 2480, CSS_PX = 210 / 25.4 * 96;           // 793.7 css px per sheet
mkdirSync("export/pages", { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
await page.setViewport({ width: Math.ceil(CSS_PX), height: Math.ceil(CSS_PX), deviceScaleFactor: PX / CSS_PX });
await page.goto(`${base}/print.html?hd&shoot`, { waitUntil: "networkidle0", timeout: 120000 });
await page.waitForSelector("body[data-ready='1']", { timeout: 120000 });

const sheets = await page.$$(".sheet");
for (const s of sheets) {
  const name = await s.evaluate(e => { e.querySelector(".tag")?.remove(); return e.dataset.name; });
  await s.screenshot({ path: `export/pages/${name}.jpg`, type: "jpeg", quality: 92 });
  // the sheet is 793.7 css px, so the shot can be off by a pixel: snap it to exactly 2480 × 2480
  execFileSync("sips", ["-z", String(PX), String(PX), `export/pages/${name}.jpg`], { stdio: "ignore" });
  process.stdout.write(name + " ");
}
// PDF built from the rendered JPGs (printing the live page with all photos is too heavy for Chrome)
const names = await page.$$eval(".sheet", ss => ss.map(e => e.dataset.name));
const pdf = await browser.newPage();
await pdf.setContent(`<style>@page{size:210mm 210mm;margin:0}*{margin:0}img{display:block;width:210mm;height:210mm;break-after:page}</style>` +
  names.map(n => `<img src="data:image/jpeg;base64,${readFileSync(`export/pages/${n}.jpg`).toString("base64")}">`).join(""), { waitUntil: "load", timeout: 300000 });
await pdf.pdf({ path: "export/carnets-21x21.pdf", width: "210mm", height: "210mm", printBackground: true, timeout: 300000 });
await browser.close();
console.log(`\n${sheets.length} sheets → export/pages, export/carnets-21x21.pdf`);
