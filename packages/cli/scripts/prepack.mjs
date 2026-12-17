// npm shows the package's own README, so the repo's README and LICENSE are copied in before
// packing. Both copies are gitignored.
import { copyFile } from "node:fs/promises";
import path from "node:path";

const packageDir = path.join(import.meta.dirname, "..");
const repoRoot = path.join(packageDir, "..", "..");

for (const file of ["README.md", "LICENSE"]) {
  await copyFile(path.join(repoRoot, file), path.join(packageDir, file));
}
