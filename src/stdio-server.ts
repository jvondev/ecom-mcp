import readline from "node:readline";
import { executeBridgeTool } from "./apify-bridge.js";
import { filterToolsByProfile } from "./catalog.js";

const PROTOCOL_VERSION = "2025-03-26";

export interface StdioRpcMessage {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, any>;
}

export async function handleBridgeRpc(
  msg: StdioRpcMessage,
  options?: { profile?: string; serverName?: string }
): Promise<Record<string, unknown> | null> {
  const id = msg.id ?? null;

  if (msg.method === "notifications/initialized" || msg.method === "notifications/cancelled") {
    return null;
  }

  if (msg.method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  if (msg.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: options?.serverName || "ecom-mcp", version: "1.0.0" },
      },
    };
  }

  const activeTools = filterToolsByProfile(options?.profile);

  if (msg.method === "tools/list") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        tools: activeTools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      },
    };
  }

  if (msg.method === "tools/call") {
    const name = String(msg.params?.name || "");
    const args = (msg.params?.arguments || {}) as Record<string, any>;
    const outcome = await executeBridgeTool(name, args);
    return {
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: outcome.text }],
        isError: outcome.isError,
      },
    };
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${msg.method}` },
  };
}

export function resolveProfileFromArgs(argv: string[], defaultProfile = "all"): string {
  const idx = argv.findIndex((a) => a === "--profile" || a === "--only");
  if (idx >= 0 && argv[idx + 1]) return argv[idx + 1]!;
  return process.env.ECOM_MCP_PROFILE || defaultProfile;
}

export function startStdioMcpServer(defaultProfile = "all", serverName = "ecom-mcp"): void {
  const profile = resolveProfileFromArgs(process.argv.slice(2), defaultProfile);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const req = JSON.parse(trimmed) as StdioRpcMessage;
      const resp = await handleBridgeRpc(req, { profile, serverName });
      if (resp) process.stdout.write(`${JSON.stringify(resp)}\n`);
    } catch (err: any) {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: err?.message || "Invalid JSON" },
        })}\n`
      );
    }
  });
}
