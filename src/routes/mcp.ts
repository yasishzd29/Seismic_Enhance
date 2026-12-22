import { createFileRoute } from "@tanstack/react-router";
import { handleMcp } from "../lib/mcp/index";

export const Route = createFileRoute("/mcp")({
  server: {
    handlers: {
      ANY: ({ request }) => handleMcp(request),
    },
  },
});
