import type { ForgeConfigInput } from "@kaitoi/forge-shared";

// Kept in its own module with no runtime imports: config files load it through the
// `kaitoi-forge` alias in config.ts, and it should stay cheap to load.
export function defineConfig(config: ForgeConfigInput): ForgeConfigInput {
  return config;
}
