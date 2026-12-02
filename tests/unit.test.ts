import assert from "node:assert/strict";
import { buildMissingTokenGuide, executeBridgeTool } from "../src/apify-bridge.js";
import { filterToolsByProfile } from "../src/catalog.js";
import { StandbyCircuitBreaker, TtlResponseCache } from "../src/router.js";
import { serializeStandaloneCatalogModule } from "../src/standalone-export.js";
import { handleBridgeRpc } from "../src/stdio-server.js";

async function runTests() {
  const init = (await handleBridgeRpc({ id: 1, method: "initialize" })) as any;
  assert.equal(init.result.serverInfo.name, "ecom-mcp");

  const storefrontList = (await handleBridgeRpc(
    { id: 2, method: "tools/list" },
    { profile: "storefront" }
  )) as any;
  const storefrontNames = storefrontList.result.tools.map((t: any) => t.name);
  assert.equal(storefrontNames.length, 10);
  assert.ok(!storefrontNames.includes("search_meta_ads"));
  assert.ok(!storefrontNames.includes("enrich_store_lead"));
  assert.ok(!storefrontNames.includes("scrape_shopify_reviews"));

  const leadsOnly = filterToolsByProfile("leads");
  assert.deepEqual(
    leadsOnly.map((t) => t.name),
    ["enrich_store_lead", "qualify_store_leads"]
  );

  const adsModule = serializeStandaloneCatalogModule("ads");
  assert.ok(adsModule.includes("search_meta_ads"));
  assert.ok(!adsModule.includes("scrape_shopify_catalog"));
  assert.ok(!adsModule.includes("ecom-mcp"));

  const missingArg = await executeBridgeTool("scrape_shopify_catalog", {});
  assert.equal(missingArg.isError, true);
  assert.ok(missingArg.text.includes("storeUrl"));

  const prevToken = process.env.APIFY_TOKEN;
  delete process.env.APIFY_TOKEN;
  try {
    const missing = await executeBridgeTool("scrape_shopify_catalog", { storeUrl: "allbirds.com" });
    assert.equal(missing.isError, true);
    assert.ok(missing.text.includes("apify.com?fpr=jvon"));
    assert.ok(!missing.text.toLowerCase().includes("no card required"));
  } finally {
    if (prevToken) process.env.APIFY_TOKEN = prevToken;
  }
  assert.ok(buildMissingTokenGuide("custom").includes("fpr=custom"));

  let calls = 0;
  const cache = new TtlResponseCache(10, 60_000);
  const breaker = new StandbyCircuitBreaker(2, 60_000);
  const standbyFetch = (async () => {
    calls++;
    return new Response(JSON.stringify({ ok: true, data: { domain: "allbirds.com", platform: "shopify" } }), {
      status: 200,
    });
  }) as typeof fetch;

  const first = await executeBridgeTool(
    "probe_store_tech_stack",
    { storeUrl: "allbirds.com" },
    { token: "tok", fetchImpl: standbyFetch, cache, breaker }
  );
  const second = await executeBridgeTool(
    "probe_store_tech_stack",
    { storeUrl: "allbirds.com" },
    { token: "tok", fetchImpl: standbyFetch, cache, breaker }
  );
  assert.equal(first.isError, false);
  assert.ok(first.text.includes('"transport": "standby"'));
  assert.equal(second.text, first.text);
  assert.equal(calls, 1);

  const fallbackFetch = (async (url: string) => {
    if (url.includes(".apify.actor")) return new Response("standby sleeping", { status: 503 });
    if (url.includes("/runs")) {
      return new Response(
        JSON.stringify({ data: { id: "run-99", status: "SUCCEEDED", defaultDatasetId: "ds-99" } }),
        { status: 201 }
      );
    }
    return new Response(JSON.stringify([{ id: "p-99", title: "Wool Runner" }]), { status: 200 });
  }) as typeof fetch;

  const batchFallback = await executeBridgeTool(
    "scrape_shopify_catalog",
    { storeUrl: "allbirds.com", maxProducts: 2 },
    { token: "tok", fetchImpl: fallbackFetch, cache: new TtlResponseCache(), breaker }
  );
  assert.equal(batchFallback.isError, false);
  assert.ok(batchFallback.text.includes('"transport": "batch"'));
  assert.ok(batchFallback.text.includes("Wool Runner"));

  console.log("All ecom-mcp Standby-first router, circuit breaker, cache & profile tests passed.");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
