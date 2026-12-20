import { fileURLToPath } from "node:url";
import { defineConfig } from "tsdown";

const source = (pkg: string) => fileURLToPath(new URL(`../${pkg}/src/index.ts`, import.meta.url));

// One self-contained package: Forge's internal workspace packages are compiled in, and only
// third-party packages stay as dependencies.
export default defineConfig({
  entry: {
    index: "src/index.ts",
    bin: "src/bin.ts",
    // Loaded by path when a forge.config.ts imports "@kaitoi/forge" outside a project that installs it.
    "define-config": "../core/src/define-config.ts"
  },
  format: "esm",
  platform: "node",
  target: "node22",
  outDir: "dist",
  clean: true,
  fixedExtension: false,
  // Source maps would point at sources the package doesn't ship.
  sourcemap: false,
  // Build mode compiles the referenced internal packages first, so a clean checkout builds
  // without running `tsc -b` beforehand.
  dts: { sourcemap: false, tsc: { build: true } },
  // Without this, a type-only import of a dependency survives as a bare `import "execa"` in
  // the declarations, which then need that package's types (and @types/node) to compile.
  // Forge never imports a dependency just for its side effects.
  treeshake: { moduleSideEffects: (_id, external) => !external },
  alias: {
    "@kaitoi/forge-shared": source("shared"),
    "@kaitoi/forge-core": source("core"),
    "@kaitoi/forge-templates": source("templates"),
    "@kaitoi/forge-platform-ios": source("platform-ios"),
    "@kaitoi/forge-platform-android": source("platform-android")
  },
  deps: {
    alwaysBundle: [/^@kaitoi\//]
  }
});
