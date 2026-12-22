import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import getAppInfoTool from "./tools/get-app-info";
import listFeaturesTool from "./tools/list-features";

// Public, read-only metadata; no access to uploaded seismic data or repository credentials.
export async function handleMcp(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return new Response("Forbidden origin", { status: 403 });
  }
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
  }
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
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
