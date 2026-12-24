import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const port = 4180;
const url = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: String(port) }, stdio: "inherit"
});
let browser;
try {
  let ready = false;
  for (let i=0; i<50; i++) {
    try { ready = (await fetch(url)).ok; } catch {}
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.ok(ready);
  browser = await chromium.launch({
    ...(process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH } : {}),
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  // Font availability must not determine whether the workstation operates.
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort());
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Next", exact: true }).waitFor();
  for (let i=0; i<4; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.getByRole("button", { name: "Load demo", exact: true }).click();
  await page.getByText("demo-synthetic.sgy", { exact: true }).first().waitFor();
  await page.getByText("Exports ▾",{exact:true}).click();
  const exportButton = page.getByRole("button", { name: "Export Enhanced", exact: true });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b=>b.textContent === "Export Enhanced" && !b.disabled));
  const agc = page.getByRole("switch", { name: "AGC (Auto Gain)", exact: true });
  await agc.click();
  assert.equal(await agc.getAttribute("aria-checked"), "true");
  await page.waitForTimeout(1000);
  const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
  const png = await readFile(await download.path());
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.ok(png.length > 1000);
  console.log("PASS demo, AGC, PNG export");
  await page.getByText("Exports ▾",{exact:true}).click();
  await page.getByRole("button",{name:"Spectrum",exact:true}).click();
  await page.getByRole("img",{name:"Power spectral density against temporal frequency in hertz"}).waitFor();
  await page.getByLabel("Spectrum zoom").selectOption("2");
  await page.getByRole("button",{name:"Close spectrum"}).click();
  const cv=page.getByRole("img",{name:/Seismic section display/});
  const rect=await cv.boundingBox();const scale=Math.min(rect.width/640,rect.height/420)*.95;
  await page.mouse.move(rect.x+(rect.width-640*scale)/2+300*scale,rect.y+(rect.height-420*scale)/2+84*scale);
  await page.getByRole("button",{name:"Set horizon seed at last cursor"}).click();
  await page.getByRole("button",{name:"Track horizon from seed"}).click();
  await page.locator("input").filter({hasText:""}).count();
  await page.waitForFunction(()=>[...document.querySelectorAll("input")].some(i=>i.value==="Tracked horizon 1"));

  await page.getByRole("switch",{name:"F-K dip fan filter"}).click();
  await page.waitForFunction(()=>document.querySelector('[aria-label="F-K dip fan filter"]')?.getAttribute("aria-checked")==="true");
  await page.getByRole("switch",{name:"Temporal band-pass"}).click();
  await page.getByRole("switch",{name:"Fault candidate map"}).click();
  await page.getByText("Exports ▾",{exact:true}).click();
  const segyButton=page.getByRole("button",{name:"Derived SEG-Y",exact:true});
  await segyButton.waitFor();
  await page.waitForFunction(()=>[...document.querySelectorAll("button")].some(b=>b.textContent.includes("Derived SEG-Y")&&!b.disabled));
  const [segy]=await Promise.all([page.waitForEvent("download"),segyButton.click()]);
  const der=await readFile(await segy.path());assert.equal(der.readUInt16BE(3224),5);assert.equal(der.readUInt16BE(3216),2000);
  const [figure]=await Promise.all([page.waitForEvent("download"),page.getByRole("button",{name:"Publication PNG"}).click()]);
  assert.equal((await readFile(await figure.path())).subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  console.log("PASS spectrum zoom, F-K, band-pass, discontinuity view, derived SEG-Y and figure export");


  const traces = 16, samples = 32, traceSize = 240 + 4 * samples;
  const bytes = Buffer.alloc(3600 + traces * traceSize);
  bytes.writeUInt16BE(2000,3216); bytes.writeUInt16BE(samples,3220); bytes.writeUInt16BE(5,3224);
  for (let t=0;t<traces;t++) for (let s=0;s<samples;s++) bytes.writeFloatBE(Math.sin(s/4 + t/6),3600+t*traceSize+240+s*4);
  await page.locator('input[accept=".segy,.sgy,.sg8"]').setInputFiles({ name: "synthetic-test.sgy", mimeType: "application/octet-stream", buffer: bytes });
  await page.getByText("synthetic-test.sgy", { exact: true }).first().waitFor();
  await page.waitForTimeout(1000);
  const [grid] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Grid CSV", exact: true }).click()]);
  assert.ok((await readFile(await grid.path(), "utf8")).length > 100);
  assert.deepEqual(errors, []);
  console.log("PASS synthetic SEG-Y browser import and grid CSV export; no uncaught page errors");
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) { server.kill(); await once(server, "exit"); }
}
