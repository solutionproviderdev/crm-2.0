"use client";

import { useEffect } from "react";
import { AGENT_TOOLS } from "@/lib/site/agent-tools";

interface ModelContext {
  registerTool: (tool: unknown) => unknown;
  unregisterTool?: (name: string) => void;
}

/** Registers read-only business tools with in-browser agents (WebMCP) on page load. */
export function WebMcpTools() {
  useEffect(() => {
    const mc = (navigator as unknown as { modelContext?: ModelContext }).modelContext;
    if (!mc || typeof mc.registerTool !== "function") return;

    const cleanups: Array<() => void> = [];
    for (const tool of AGENT_TOOLS) {
      try {
        const reg = mc.registerTool({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          annotations: { readOnlyHint: true },
          execute: async (args: Record<string, unknown> = {}) => ({
            content: [{ type: "text", text: tool.run(args) }],
          }),
        }) as { unregister?: () => void } | undefined;
        cleanups.push(() => {
          if (reg && typeof reg.unregister === "function") reg.unregister();
          else mc.unregisterTool?.(tool.name);
        });
      } catch {
        /* already registered (e.g. Strict Mode double-mount) */
      }
    }
    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}
