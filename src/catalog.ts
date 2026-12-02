import { STOREFRONT_BRIDGE_TOOLS } from "./catalog-storefront.js";

export type BridgeProfile =
  | "all"
  | "storefront"
  | "universal"
  | "shopify"
  | "leads"
  | "ads"
  | "reviews"
  | "latam"
  | "woocommerce"
  | "magento"
  | "bigcommerce"
  | "squarespace"
  | "shopware"
  | "vtex";

export const STOREFRONT_PROFILES = new Set<string>([
  "universal",
  "shopify",
  "latam",
  "woocommerce",
  "magento",
  "bigcommerce",
  "squarespace",
  "shopware",
  "vtex",
]);

export interface BridgeToolSpec {
  name: string;
  actorSlug: string;
  standbyToolName: string;
  profile: Exclude<BridgeProfile, "all">;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, any>;
    required?: string[];
  };
  mapArguments: (args: Record<string, any>) => Record<string, any>;
  canUseStandby?: (args: Record<string, any>) => boolean;
}

const LEAD_AND_AD_TOOLS: BridgeToolSpec[] = [
  {
    name: "enrich_store_lead",
    actorSlug: "jvon~store-leads-enricher",
    standbyToolName: "enrich_store_lead",
    profile: "leads",
    description:
      "Enrich any online store domain with CMS platform, 40+ installed apps & ad pixels, social handles, Lead Readiness Score, and MX-verified contact email.",
    inputSchema: {
      type: "object",
      properties: {
        storeUrl: { type: "string", description: "Storefront domain or URL" },
        verifyEmailMx: { type: "boolean", default: true, description: "Validate DNS MX records on extracted email" },
      },
      required: ["storeUrl"],
    },
    mapArguments: (args) => ({
      storeUrls: [String(args.storeUrl)],
      verifyEmailMx: args.verifyEmailMx !== false,
      maxLeads: 1,
    }),
    canUseStandby: () => true,
  },
  {
    name: "qualify_store_leads",
    actorSlug: "jvon~store-leads-enricher",
    standbyToolName: "qualify_store_leads",
    profile: "leads",
    description:
      "Batch-qualify up to 25 storefronts or discover leads by search query, filtering by requiredApps, excludeApps, platforms, and public email.",
    inputSchema: {
      type: "object",
      properties: {
        storeUrls: { type: "array", items: { type: "string" }, description: "Store domains or URLs" },
        searchQueries: { type: "array", items: { type: "string" }, description: "Optional niche discovery queries" },
        requiredApps: { type: "array", items: { type: "string" }, description: "Require these detected app names" },
        excludeApps: { type: "array", items: { type: "string" }, description: "Exclude stores running these apps" },
        requireEmail: { type: "boolean", default: false, description: "Keep only leads with a verified email" },
      },
    },
    mapArguments: (args) => ({
      storeUrls: Array.isArray(args.storeUrls) ? args.storeUrls : [],
      searchQueries: Array.isArray(args.searchQueries) ? args.searchQueries : [],
      requiredApps: Array.isArray(args.requiredApps) ? args.requiredApps : [],
      excludeApps: Array.isArray(args.excludeApps) ? args.excludeApps : [],
      requireEmail: Boolean(args.requireEmail),
      verifyEmailMx: true,
      maxLeads: 25,
    }),
    canUseStandby: (args) => !Array.isArray(args.searchQueries) || args.searchQueries.length === 0,
  },
  {
    name: "search_meta_ads",
    actorSlug: "jvon~facebook-ads-scraper",
    standbyToolName: "search_meta_ads",
    profile: "ads",
    description:
      "Extract active Meta Ad Library ads across Facebook, Instagram, Messenger, and Threads with copy hooks, media creatives, EU reach, and Winner Score.",
    inputSchema: {
      type: "object",
      properties: {
        targets: { type: "array", items: { type: "string" }, description: "Keywords, domains, or Page URLs" },
        country: { type: "string", default: "US", description: "Two-letter country code (US, GB, ALL)" },
        maxAds: { type: "integer", default: 25, description: "Maximum ads to return" },
      },
      required: ["targets"],
    },
    mapArguments: (args) => ({
      targets: Array.isArray(args.targets) ? args.targets : [String(args.targets || "nike")],
      country: String(args.country || "US"),
      maxAds: Number(args.maxAds || 25),
    }),
    canUseStandby: (args) => Number(args.maxAds || 25) <= 50,
  },
];

export const BRIDGE_TOOLS: BridgeToolSpec[] = [...LEAD_AND_AD_TOOLS, ...STOREFRONT_BRIDGE_TOOLS];

export function filterToolsByProfile(profile: string | undefined): BridgeToolSpec[] {
  const clean = (profile || "all").trim().toLowerCase();
  if (!clean || clean === "all") return BRIDGE_TOOLS;
  if (clean === "storefront") return BRIDGE_TOOLS.filter((t) => STOREFRONT_PROFILES.has(t.profile));
  const parts = new Set(clean.split(",").map((s) => s.trim()).filter(Boolean));
  const matched = BRIDGE_TOOLS.filter((t) => parts.has(t.profile) || parts.has(t.name));
  return matched.length > 0 ? matched : BRIDGE_TOOLS;
}
