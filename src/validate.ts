import { BridgeToolSpec } from "./catalog.js";

/** Validates tool arguments locally against the tool's JSON schema before making Apify API requests. */
export function validateBridgeArgs(
  tool: Pick<BridgeToolSpec, "name" | "inputSchema">,
  rawArgs: Record<string, unknown>
): string | null {
  const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};
  for (const reqKey of tool.inputSchema.required || []) {
    const val = args[reqKey];
    if (val === undefined || val === null) {
      return `Missing required parameter '${reqKey}' for tool '${tool.name}'.`;
    }
    if (typeof val === "string" && val.trim().length === 0) {
      return `Parameter '${reqKey}' for tool '${tool.name}' must be a non-empty string.`;
    }
    if (Array.isArray(val) && val.length === 0) {
      return `Parameter '${reqKey}' for tool '${tool.name}' must contain at least one item.`;
    }
  }
  return null;
}
