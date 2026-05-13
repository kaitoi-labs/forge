import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@kaitoi/forge-shared": new URL("./packages/shared/src/index.ts", import.meta.url).pathname,
      "@kaitoi/forge-core": new URL("./packages/core/src/index.ts", import.meta.url).pathname,
      "@kaitoi/forge-templates": new URL("./packages/templates/src/index.ts", import.meta.url).pathname,
      "@kaitoi/forge-platform-android": new URL("./packages/platform-android/src/index.ts", import.meta.url).pathname,
      "@kaitoi/forge-platform-ios": new URL("./packages/platform-ios/src/index.ts", import.meta.url).pathname
    }
  },
  test: {
    include: ["tests/**/*.test.ts", "packages/**/*.test.ts"],
    environment: "node"
  }
});
