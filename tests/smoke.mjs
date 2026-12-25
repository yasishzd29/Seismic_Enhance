import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
const port = 4179;
const url = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: String(port) }, stdio: "inherit"
});
try {
  let ready = false;
  for (let attempt=0; attempt<50; attempt++) {
    try { ready = (await fetch(url)).ok; } catch {}
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  assert.ok(ready, "Production server must respond");
  for (const [path, text] of [
    ["/", "SeismicEnhance"], ["/blog/how-to-interpret-seismic-data", "seismic"],
    ["/documentation.html", "SeismicEnhance"], ["/sitemap.xml", "https://seismicenhance.com/"],
    ["/robots.txt", "Sitemap:"],
  ]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(response.headers.get("x-frame-options"), "DENY", path);
    assert.equal(response.headers.get("strict-transport-security"), "max-age=86400", path);
    assert.equal(response.headers.get("referrer-policy"), "strict-origin-when-cross-origin", path);
    assert.ok(response.headers.get("permissions-policy")?.includes("geolocation=()"), path);
    const csp = response.headers.get("content-security-policy") ?? "";
    assert.ok(csp.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"), path);
    if (path === "/documentation.html") {
      assert.ok(csp.includes("script-src 'self';"), "Documentation prohibits inline scripts");
      assert.ok(!csp.includes("script-src 'self' 'unsafe-inline'"));
    }
    if (process.env.SEISMICENHANCE_STAGING === "true") {
      assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow", path);
    }
    assert.ok((await response.text()).includes(text), path);
    console.log("PASS", path);
  }
  for (const [path, contentType] of [
    ["/vendor/katex/katex.min.js", /javascript/],
    ["/vendor/katex/contrib/auto-render.min.js", /javascript/],
    ["/vendor/katex/katex.min.css", /text\/css/],
    ["/vendor/katex/fonts/KaTeX_Main-Regular.woff2", /font|octet-stream/],
    ["/documentation.js", /javascript/],
  ]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type") ?? "", contentType, path);
    assert.ok((await response.arrayBuffer()).byteLength > 100, path);
    console.log("PASS local documentation asset", path);
  }
  const doc = await (await fetch(url + "/documentation.html")).text();
  assert.ok(!doc.includes("cdnjs.cloudflare.com"));
  assert.ok(!/<script[^>]*>\s*[^<]/i.test(doc), "No inline documentation scripts");
  console.log("PASS documentation CSP and local assets");
  const rpc = async (method, params) => {
    const r = await fetch(url + "/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.ok(data.result, JSON.stringify(data));
    return data.result;
  };
  const init = await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "smoke-test", version: "1.0" } });
  assert.equal(init.serverInfo.name, "seismicenhance-mcp");
  const result = await rpc("tools/list", {});
  assert.deepEqual(result.tools.map(x => x.name).sort(), ["get_app_info", "list_features"]);
  const info = await rpc("tools/call", { name: "get_app_info", arguments: {} });
  assert.equal(info.structuredContent.name, "SeismicEnhance");
  const filter = await rpc("tools/call", { name: "list_features", arguments: { category: "gain" } });
  assert.ok(filter.structuredContent.features.length > 0);
  assert.ok(filter.structuredContent.features.every(x => x.category === "gain"));
  console.log("PASS independent MCP discovery and both public tools");
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  const rejectedOrigin = await fetch(url + "/mcp", {
    method: "POST", headers: { ...headers, origin: "https://example.invalid" }, body: "{}",
  });
  assert.equal(rejectedOrigin.status, 403);
  const oversized = await fetch(url + "/mcp", {
    method: "POST", headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", padding: "x".repeat(65536) }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await fetch(url + "/mcp")).status, 405);
  console.log("PASS MCP origin, method and body-size safeguards");
} finally {
  if (child.exitCode === null) { child.kill(); await once(child, "exit"); }
}
