import { COMPANY, COMPANY_ADDRESS_LINE, SITE_URL } from "./config";
import { PUBLIC_PAGES, absoluteUrl, getPage, pageToMarkdown } from "./content";

export interface AgentTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (args: Record<string, unknown>) => string;
}

const emptySchema = { type: "object", properties: {}, additionalProperties: false };

/** Read-only tools shared by the in-browser WebMCP registration and the /mcp endpoint. */
export const AGENT_TOOLS: AgentTool[] = [
  {
    name: "get_company_info",
    description: "Describe Solution Provider: what the business does, its address and its public profiles.",
    inputSchema: emptySchema,
    run: () =>
      JSON.stringify({
        name: COMPANY.name,
        description: COMPANY.description,
        website: SITE_URL,
        address: COMPANY_ADDRESS_LINE,
        sameAs: COMPANY.sameAs,
      }),
  },
  {
    name: "get_contact_details",
    description: "Get the email address, phone number and office address to contact Solution Provider.",
    inputSchema: emptySchema,
    run: () =>
      JSON.stringify({
        email: COMPANY.email,
        telephone: COMPANY.telephone,
        address: COMPANY_ADDRESS_LINE,
        contactPage: absoluteUrl("/contact"),
      }),
  },
  {
    name: "list_public_pages",
    description: "List the public pages of this site with their URLs and descriptions.",
    inputSchema: emptySchema,
    run: () =>
      JSON.stringify(
        PUBLIC_PAGES.map((p) => ({ slug: p.slug, title: p.title, url: absoluteUrl(p.path), description: p.description }))
      ),
  },
  {
    name: "get_page_markdown",
    description: "Return the Markdown content of one public page.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", enum: PUBLIC_PAGES.map((p) => p.slug), description: "Which page to read." },
      },
      required: ["slug"],
      additionalProperties: false,
    },
    run: (args) => {
      const page = getPage(String(args.slug ?? ""));
      return page ? pageToMarkdown(page) : "Unknown page slug.";
    },
  },
];
