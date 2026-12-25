import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import getAppInfoTool from "./tools/get-app-info";
import listFeaturesTool from "./tools/list-features";

// Per-instance safety limits; do not trust user-supplied forwarding headers.
const MAX_BODY_BYTES = 64 * 1024;
const MAX_IN_FLIGHT = 8;
const BURST = 60;
const REFILL_PER_MS = 2 / 1000;
let tokens = BURST;
let lastRefill = performance.now();
let inFlight = 0;

function admit(): boolean {
  const now = performance.now();
  tokens = Math.min(BURST, tokens + (now - lastRefill) * REFILL_PER_MS);
  lastRefill = now;
  if (inFlight >= MAX_IN_FLIGHT || tokens < 1) return false;
  tokens -= 1;
  inFlight += 1;
  return true;
}

// Public, read-only metadata; no access to uploaded seismic data or repository credentials.
export async function handleMcp(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return new Response("Forbidden origin", { status: 403 });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
  }
  if (!admit()) {
    return new Response("Too many requests", { status: 429, headers: { "Retry-After": "1" } });
  }
  try {
    return await handleAdmittedMcp(request);
  } finally {
    inFlight -= 1;
  }
}

async function handleAdmittedMcp(request: Request): Promise<Response> {
  const server = new McpServer({
    name: "seismicenhance-mcp",
    version: "0.1.0",
    title: "SeismicEnhance MCP",
  });
  server.registerTool(getAppInfoTool.name, {
    title: getAppInfoTool.title,
    description: getAppInfoTool.description,
    inputSchema: getAppInfoTool.inputSchema,
    annotations: getAppInfoTool.annotations,
  }, async () => getAppInfoTool.handler());
  server.registerTool(listFeaturesTool.name, {
    title: listFeaturesTool.title,
    description: listFeaturesTool.description,
    inputSchema: listFeaturesTool.inputSchema,
    annotations: listFeaturesTool.annotations,
  }, async (args) => listFeaturesTool.handler(args));

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: MAX_BODY_BYTES,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
