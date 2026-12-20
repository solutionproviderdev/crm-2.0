import { COMPANY, SITE_URL } from "@/lib/site/config";
import { AGENT_TOOLS } from "@/lib/site/agent-tools";

export function GET() {
  const card = {
    $schema: "https://static.modelcontextprotocol.io/schemas/mcp-server-card/v1.json",
    name: "bd.com.solutionprovider.quote/public-info",
    version: "1.0.0",
    title: `${COMPANY.name} public information`,
    description:
      "Read-only MCP server exposing Solution Provider's public company information, contact details and page content.",
    protocolVersion: "2025-06-18",
    serverInfo: { name: "solution-provider-public-info", title: `${COMPANY.name} public information`, version: "1.0.0" },
    websiteUrl: `${SITE_URL}/`,
    endpoint: `${SITE_URL}/mcp`,
    transport: { type: "streamable-http", endpoint: `${SITE_URL}/mcp` },
    remotes: [{ type: "streamable-http", url: `${SITE_URL}/mcp` }],
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false },
    tools: AGENT_TOOLS.map((t) => ({ name: t.name, description: t.description })),
  };
  return new Response(JSON.stringify(card, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" },
  });
}
