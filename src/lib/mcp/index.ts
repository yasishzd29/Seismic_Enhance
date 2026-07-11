import { defineMcp } from "@lovable.dev/mcp-js";
import getAppInfoTool from "./tools/get-app-info";
import listFeaturesTool from "./tools/list-features";

export default defineMcp({
  name: "seismicenhance-mcp",
  title: "SeismicEnhance MCP",
  version: "0.1.0",
  instructions:
    "Tools describing the SeismicEnhance seismic-profile workstation. Use `get_app_info` for an overview and supported formats, and `list_features` to enumerate processing and interpretation features (optionally filtered by category). All data returned is public and static.",
  tools: [getAppInfoTool, listFeaturesTool],
});