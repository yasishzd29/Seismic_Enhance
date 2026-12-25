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
  const violations = [];
  page.on("console", message => {
    if (message.type() === "error" && /Content Security Policy|violates the following/i.test(message.text())) violations.push(message.text());
  });
  // Font availability must not determine whether the workstation operates.
  await page.route(/https:\/\/fonts\.(googleapis|gstatic)\.com\//, route => route.abort());
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Next", exact: true }).waitFor();
  for (let i=0; i<4; i++) await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Control Panel" });
  const openSection = async (group, section) => {
    const groupButton = panel.getByRole("button", { name: group, exact: true });
    if (await groupButton.getAttribute("aria-expanded") !== "true") await groupButton.click();
    const sectionButton = panel.getByRole("button", { name: section, exact: true });
    if (await sectionButton.getAttribute("aria-expanded") !== "true") await sectionButton.click();
  };
  assert.equal(await panel.getByRole("button", { name: "Getting Started", exact: true }).getAttribute("aria-expanded"), "true");
  for (const [group, sections] of [
    ["Getting Started", ["Quick start", "Workflow"]],
    ["Seismic Visualisation", ["Display Mode", "Display / Scale", "Gain / Amplitude", "Noise visibility"]],
    ["Seismic Processing", ["Enhancement", "Spectral processing", "Seismic Attributes"]],
    ["Seismic Interpretation", ["Assisted interpretation", "Interpretation overlays", "Pick manager", "Markers"]],
    ["Reproducibility", ["Recipe & reproducibility"]],
  ]) {
    const button = panel.getByRole("button", { name: group, exact: true });
    if (await button.getAttribute("aria-expanded") !== "true") await button.click();
    for (const section of sections) await panel.getByRole("button", { name: section, exact: true }).waitFor();
  }
  await panel.getByLabel("Find a tool").fill("F-K");
  await panel.getByRole("switch", { name: "F-K dip fan filter" }).waitFor();
  assert.equal(await panel.getByRole("button", { name: "Getting Started", exact: true }).count(), 0);
  await panel.getByRole("button", { name: "Clear tool search" }).click();
  const resize = panel.getByRole("separator", { name: "Resize control panel" });
  await resize.focus();
  await resize.press("ArrowRight");
  assert.equal(await resize.getAttribute("aria-valuenow"), "320");
  await panel.getByRole("button", { name: "Collapse control panel" }).click();
  await panel.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Controls", exact: true }).click();
  await panel.waitFor();
  await page.waitForFunction(() => document.querySelector('[aria-label="Resize control panel"]')?.getAttribute("aria-valuenow") === "320");
  console.log("PASS all 14 sections, tool search, width and collapse preferences");
  await page.getByRole("button", { name: "Load demo", exact: true }).click();
  await page.getByText("demo-synthetic.sgy", { exact: true }).first().waitFor();
  await page.getByText("Exports ▾",{exact:true}).click();
  const exportButton = page.getByRole("button", { name: "Export Enhanced", exact: true });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b=>b.textContent === "Export Enhanced" && !b.disabled));
  await openSection("Seismic Visualisation", "Gain / Amplitude");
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
  // Closing the spectrum changes the workspace height. Wait for the drawer to be
  // removed and explicitly fit the canvas before selecting a known demo reflector.
  await page.getByRole("button", { name: "Close spectrum" }).waitFor({ state: "detached" });
  const cv = page.getByRole("img", { name: /Seismic section display/ });
  const displayScale = page.getByRole("button", { name: /display \/ scale/i });
  if (await displayScale.getAttribute("aria-expanded") !== "true") await displayScale.click();
  await page.getByRole("button", { name: "Reset Both / Fit to Window" }).click();
  await openSection("Seismic Interpretation", "Assisted interpretation");
  const trackButton = page.getByRole("button", { name: "Track horizon from seed" });
  assert.equal(await trackButton.isEnabled(), false, "Tracking must require a seed");

  // Real pointer input, not synthetic DOM events or direct React state changes.
  // Read the current wrapper dimensions, which are the dimensions used by the
  // app's fit algorithm, rather than a potentially stale canvas bounding box.
  const target = { trace: 300, sample: 84 };
  let actual = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    await cv.scrollIntoViewIfNeeded();
    const point = await cv.evaluate((canvas, seed) => {
      const wrap = canvas.parentElement;
      const rect = wrap.getBoundingClientRect();
      const scale = Math.min(wrap.clientWidth / 640, wrap.clientHeight / 420) * 0.95;
      return {
        x: rect.left + (wrap.clientWidth - 640 * scale) / 2 + seed.trace * scale,
        y: rect.top + (wrap.clientHeight - 420 * scale) / 2 + seed.sample * scale,
      };
    }, target);
    // Move away first so a new pointer event is sent even if layout is unchanged.
    await page.mouse.move(point.x + 5, point.y + 5);
    await page.mouse.move(point.x, point.y);
    // After pointer delivery, check the visible readout, allowing React to settle.
    try {
      const readout = await page.waitForFunction(({ trace, sample }) => {
        const text = document.querySelector("footer")?.textContent ?? "";
        const t = text.match(/Trace:\s*(\d+)/);
        const y = text.match(/TWT:\s*(\d+)\s*ms/);
        if (!t || !y) return false;
        const actualTrace = Number(t[1]), actualSample = Number(y[1]) / 2;
        return Math.abs(actualTrace - trace) <= 3 && Math.abs(actualSample - sample) <= 3
          ? { trace: actualTrace, sample: actualSample } : false;
      }, target, { timeout: 1000 });
      actual = await readout.jsonValue();
      break;
    } catch (error) {
      if (error.name !== "TimeoutError") throw error;
      // A resized view may still be settling. Recalculate and hover again.
    }
  }
  assert.ok(actual, "A pointer over the known reflector must produce a valid trace/TWT readout");
  await page.getByRole("button", { name: "Set horizon seed at last cursor" }).click();
  await page.getByText(`Seed: trace ${actual.trace}, sample ${actual.sample}`, { exact: true }).waitFor();
  assert.equal(await trackButton.isEnabled(), true, "Seed must enable tracking");
  await trackButton.click();
  await openSection("Seismic Interpretation", "Pick manager");
  await page.waitForFunction(() => [...document.querySelectorAll("input")].some(i => i.value === "Tracked horizon 1"));
  const count = await page.getByText(/^horizon · \d+ pts$/).textContent();
  assert.ok(Number(count.match(/(\d+) pts/)[1]) >= 3, "Tracked horizon must contain at least three points");
  console.log(`PASS seeded horizon from trace ${actual.trace}, sample ${actual.sample}: ${count}`);

  await openSection("Seismic Processing", "Spectral processing");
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
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await panel.evaluate(el => el.getBoundingClientRect().width <= window.innerWidth * 0.88));
  await panel.getByRole("button", { name: "Collapse control panel" }).click();
  await panel.waitFor({ state: "detached" });
  console.log("PASS mobile panel sizing and collapse");
  await page.goto(url + "/documentation.html", { waitUntil: "domcontentloaded" });
  await page.locator(".katex").first().waitFor();
  assert.ok(await page.locator(".katex").count() > 5, "Scientific equations render with local KaTeX");
  await page.setViewportSize({ width: 600, height: 900 });
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  assert.ok(await page.locator(".sidebar").evaluate(el => el.classList.contains("open")));
  await page.getByRole("link", { name: "Spectral Processing & Spectrum" }).click();
  assert.ok(!(await page.locator(".sidebar").evaluate(el => el.classList.contains("open"))));
  assert.deepEqual(errors, [], "No page errors in documentation");
  assert.deepEqual(violations, [], "No CSP violations in the workstation or documentation");
  console.log("PASS local equations, responsive documentation menu, CSP");
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) { server.kill(); await once(server, "exit"); }
}
