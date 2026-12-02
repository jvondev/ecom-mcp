import { BRIDGE_TOOLS, BridgeToolSpec } from "./catalog.js";
import { buildStandbyEndpointUrl, StandbyCircuitBreaker, TtlResponseCache } from "./router.js";
import { validateBridgeArgs } from "./validate.js";

const API_BASE = "https://api.apify.com/v2";

export interface BridgeConfig {
  token?: string;
  affiliateCode?: string;
  fetchImpl?: typeof fetch;
  cache?: TtlResponseCache;
  breaker?: StandbyCircuitBreaker;
  preferStandby?: boolean;
}

const defaultCache = new TtlResponseCache();
const defaultBreaker = new StandbyCircuitBreaker();

export function buildMissingTokenGuide(affiliateCode = "jvon"): string {
  const accountUrl = affiliateCode
    ? `https://apify.com?fpr=${encodeURIComponent(affiliateCode)}`
    : "https://apify.com";
  return [
    "Missing APIFY_TOKEN environment variable.",
    `Set APIFY_TOKEN in your MCP client env config (generate a token in Apify Console -> Settings -> Integrations: ${accountUrl}).`,
  ].join("\n");
}

async function tryStandbyInvocation(
  tool: BridgeToolSpec,
  rawArgs: Record<string, any>,
  token: string,
  doFetch: typeof fetch,
  breaker: StandbyCircuitBreaker
): Promise<string | null> {
  if (breaker.isOpen(tool.actorSlug)) return null;
  if (tool.canUseStandby && !tool.canUseStandby(rawArgs)) return null;

  const endpoint = buildStandbyEndpointUrl(tool.actorSlug, tool.standbyToolName);
  try {
    const res = await doFetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(rawArgs),
      signal: AbortSignal.timeout(12_000),
    });

    if (!res.ok) {
      breaker.recordFailure(tool.actorSlug);
      return null;
    }

    const json = (await res.json()) as { ok?: boolean; data?: unknown };
    if (!json.ok) {
      breaker.recordFailure(tool.actorSlug);
      return null;
    }

    breaker.recordSuccess(tool.actorSlug);
    return JSON.stringify(
      {
        actor: tool.actorSlug,
        transport: "standby",
        data: json.data,
      },
      null,
      2
    );
  } catch {
    breaker.recordFailure(tool.actorSlug);
    return null;
  }
}

export async function executeBridgeTool(
  toolName: string,
  rawArgs: Record<string, any>,
  config: BridgeConfig = {}
): Promise<{ isError: boolean; text: string }> {
  const tool = BRIDGE_TOOLS.find((t) => t.name === toolName);
  if (!tool) {
    return { isError: true, text: `Unknown tool: ${toolName}` };
  }

  const argError = validateBridgeArgs(tool, rawArgs);
  if (argError) {
    return { isError: true, text: argError };
  }

  const token = (config.token ?? process.env.APIFY_TOKEN ?? "").trim();
  if (!token) {
    return {
      isError: true,
      text: buildMissingTokenGuide(config.affiliateCode ?? process.env.JVON_AFFILIATE_CODE ?? "jvon"),
    };
  }

  const cache = config.cache || defaultCache;
  const breaker = config.breaker || defaultBreaker;
  const cacheKey = TtlResponseCache.keyFor(toolName, rawArgs);
  const cached = cache.get(cacheKey);
  if (cached) {
    return { isError: false, text: cached };
  }

  const doFetch = config.fetchImpl || fetch;
  if (config.preferStandby !== false) {
    const standbyResult = await tryStandbyInvocation(tool, rawArgs, token, doFetch, breaker);
    if (standbyResult) {
      cache.set(cacheKey, standbyResult);
      return { isError: false, text: standbyResult };
    }
  }

  const payload = tool.mapArguments(rawArgs);
  const runRes = await doFetch(`${API_BASE}/acts/${tool.actorSlug}/runs?waitForFinish=120`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!runRes.ok) {
    return { isError: true, text: `Apify Actor ${tool.actorSlug} failed (${runRes.status}): ${await runRes.text()}` };
  }

  const runJson = (await runRes.json()) as { data?: { id?: string; status?: string; defaultDatasetId?: string } };
  const datasetId = runJson.data?.defaultDatasetId;
  if (!datasetId) {
    return { isError: true, text: `Run ${runJson.data?.id || "unknown"} returned no dataset ID.` };
  }

  const itemsRes = await doFetch(`${API_BASE}/datasets/${datasetId}/items?clean=true&limit=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!itemsRes.ok) {
    return { isError: true, text: `Failed fetching dataset ${datasetId}: ${itemsRes.status}` };
  }

  const items = (await itemsRes.json()) as unknown[];
  const serialized = JSON.stringify(
    {
      actor: tool.actorSlug,
      transport: "batch",
      runId: runJson.data?.id,
      status: runJson.data?.status,
      count: items.length,
      items,
    },
    null,
    2
  );
  cache.set(cacheKey, serialized);
  return { isError: false, text: serialized };
}
