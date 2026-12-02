import { filterToolsByProfile } from "./catalog.js";

/** Generates a self-contained ESM catalog module containing only tools for the requested profile. */
export function serializeStandaloneCatalogModule(profile: string): string {
  const tools = filterToolsByProfile(profile);
  const serializedEntries = tools.map((t) => {
    const canStandbyLine = t.canUseStandby
      ? `,\n    canUseStandby: ${t.canUseStandby.toString()}`
      : "";
    return [
      "  {",
      `    name: ${JSON.stringify(t.name)},`,
      `    actorSlug: ${JSON.stringify(t.actorSlug)},`,
      `    standbyToolName: ${JSON.stringify(t.standbyToolName)},`,
      `    profile: ${JSON.stringify(t.profile)},`,
      `    description: ${JSON.stringify(t.description)},`,
      `    inputSchema: ${JSON.stringify(t.inputSchema, null, 2).replace(/\n/g, "\n    ")},`,
      `    mapArguments: ${t.mapArguments.toString()}${canStandbyLine}`,
      "  }",
    ].join("\n");
  });

  return [
    "export const BRIDGE_TOOLS = [",
    serializedEntries.join(",\n"),
    "];",
    "",
    "export function filterToolsByProfile() {",
    "  return BRIDGE_TOOLS;",
    "}",
    "",
  ].join("\n");
}
