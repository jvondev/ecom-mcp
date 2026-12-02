import { BridgeToolSpec } from "./catalog.js";

function makeStoreTool(
  name: string,
  actorSlug: string,
  profile: BridgeToolSpec["profile"],
  description: string
): BridgeToolSpec {
  return {
    name,
    actorSlug,
    standbyToolName: "extract_store_catalog",
    profile,
    description,
    inputSchema: {
      type: "object",
      properties: {
        storeUrl: { type: "string", description: "Storefront URL or domain" },
        maxProducts: { type: "integer", default: 25, description: "Maximum products to return" },
      },
      required: ["storeUrl"],
    },
    mapArguments: (args) => ({
      storeUrl: String(args.storeUrl),
      maxProducts: Number(args.maxProducts || 25),
      includeVariants: true,
      detectTechStack: true,
    }),
    canUseStandby: (args) => Number(args.maxProducts || 25) <= 100,
  };
}

export const STOREFRONT_BRIDGE_TOOLS: BridgeToolSpec[] = [
  {
    name: "probe_store_tech_stack",
    actorSlug: "jvon~ecommerce-universal-scraper",
    standbyToolName: "probe_store_tech_stack",
    profile: "universal",
    description:
      "Instant platform, currency, theme, 40+ apps/pixels, and public contact detection for any storefront.",
    inputSchema: {
      type: "object",
      properties: { storeUrl: { type: "string", description: "Storefront domain or URL" } },
      required: ["storeUrl"],
    },
    mapArguments: (args) => ({
      storeUrls: [String(args.storeUrl)],
      maxProductsPerStore: 1,
      detectTechStack: true,
    }),
    canUseStandby: () => true,
  },
  {
    name: "scrape_any_store_catalog",
    actorSlug: "jvon~ecommerce-universal-scraper",
    standbyToolName: "extract_store_catalog",
    profile: "universal",
    description:
      "Auto-detect platform (Shopify, WooCommerce, Magento, BigCommerce, Squarespace, Shopware, VTEX) and extract normalized products, variants, and discounts.",
    inputSchema: {
      type: "object",
      properties: {
        storeUrl: { type: "string", description: "Storefront URL or domain" },
        maxProducts: { type: "integer", default: 25, description: "Maximum products to return" },
      },
      required: ["storeUrl"],
    },
    mapArguments: (args) => ({
      storeUrls: [String(args.storeUrl || "https://allbirds.com")],
      maxProductsPerStore: Number(args.maxProducts || 25),
      includeVariants: true,
      detectTechStack: true,
    }),
    canUseStandby: (args) => Number(args.maxProducts || 25) <= 100,
  },
  makeStoreTool(
    "scrape_shopify_catalog",
    "jvon~shopify-scraper",
    "shopify",
    "Extract Shopify product catalogs, SKU inventory matrices, calculated discounts, 40+ installed apps, and merchant contacts."
  ),
  {
    name: "scrape_shopify_reviews",
    actorSlug: "jvon~shopify-reviews-scraper",
    standbyToolName: "extract_shopify_reviews",
    profile: "reviews",
    description:
      "Extract Shopify product reviews, verified buyer flags, media URLs, and VOC intelligence across Judge.me, Loox, Yotpo, Okendo, and Stamped.io.",
    inputSchema: {
      type: "object",
      properties: {
        storeUrl: { type: "string", description: "Shopify storefront URL" },
        maxReviews: { type: "integer", default: 40, description: "Maximum reviews to return" },
        verifiedOnly: { type: "boolean", default: false, description: "Only return verified buyer reviews" },
      },
      required: ["storeUrl"],
    },
    mapArguments: (args) => ({
      storeUrl: String(args.storeUrl),
      maxReviews: Number(args.maxReviews || 40),
      verifiedOnly: Boolean(args.verifiedOnly),
    }),
    canUseStandby: (args) => Number(args.maxReviews || 40) <= 100,
  },
  {
    name: "scrape_mercadolibre_listings",
    actorSlug: "jvon~mercadolibre-scraper",
    standbyToolName: "search_mercadolibre_listings",
    profile: "latam",
    description:
      "Extract MercadoLibre product listings, discounts, shipping flags, and seller metadata across MX, BR, AR, CO, CL, PE, and UY.",
    inputSchema: {
      type: "object",
      properties: {
        searchUrlOrKeyword: { type: "string", description: "Search keyword or MercadoLibre URL" },
        country: { type: "string", default: "MX", description: "LATAM market code (MX, BR, AR, CO, CL, PE, UY)" },
        maxProducts: { type: "integer", default: 25, description: "Maximum listings to return" },
      },
      required: ["searchUrlOrKeyword"],
    },
    mapArguments: (args) => ({
      searchUrlOrKeyword: String(args.searchUrlOrKeyword),
      country: String(args.country || "MX"),
      maxProducts: Number(args.maxProducts || 25),
    }),
    canUseStandby: (args) => Number(args.maxProducts || 25) <= 50,
  },
  makeStoreTool(
    "scrape_woocommerce_catalog",
    "jvon~woocommerce-scraper",
    "woocommerce",
    "Extract WooCommerce product catalogs, variants, pricing, and WordPress plugin stacks."
  ),
  makeStoreTool(
    "scrape_magento_catalog",
    "jvon~magento-scraper",
    "magento",
    "Extract Magento 2 and Adobe Commerce product catalogs, configurable SKUs, and stock status."
  ),
  makeStoreTool(
    "scrape_bigcommerce_catalog",
    "jvon~bigcommerce-scraper",
    "bigcommerce",
    "Extract BigCommerce storefront catalogs, variant options, brands, and stock availability."
  ),
  makeStoreTool(
    "scrape_squarespace_catalog",
    "jvon~squarespace-scraper",
    "squarespace",
    "Extract Squarespace Commerce boutique catalogs, variant matrices, and pricing."
  ),
  makeStoreTool(
    "scrape_shopware_catalog",
    "jvon~shopware-scraper",
    "shopware",
    "Extract European Shopware 6 and 5 catalogs, normalized EUR pricing, and plugin stacks."
  ),
  makeStoreTool(
    "scrape_vtex_catalog",
    "jvon~vtex-scraper",
    "vtex",
    "Extract enterprise VTEX omnichannel catalogs, multi-seller offers, and SKU inventory."
  ),
];
