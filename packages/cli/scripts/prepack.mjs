// npm shows the package's own README, so the repo's README and LICENSE are copied in before
// packing. Both copies are gitignored.
//
// The README's relative links point at files from the repo root (packages/cli/skills/...).
// npm resolves relative links from the package's directory in the repo instead, which turns
// them into packages/cli/packages/cli/..., so the copy gets absolute GitHub links.
import { copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const packageDir = path.join(import.meta.dirname, "..");
const repoRoot = path.join(packageDir, "..", "..");

const manifest = JSON.parse(await readFile(path.join(packageDir, "package.json"), "utf8"));
const repoUrl = manifest.repository.url.replace(/^git\+/, "").replace(/\.git$/, "");

const readme = await readFile(path.join(repoRoot, "README.md"), "utf8");
// Links only (not images), whose target is a path in the repo: no scheme, not an anchor.
const absolute = readme.replace(
  /(?<!!)(\[[^\]]*\])\((?![a-z][a-z0-9+.-]*:|#)([^)\s]+)\)/gi,
  (_match, text, target) => `${text}(${repoUrl}/blob/main/${target.replace(/^\.\//, "")})`
);
await writeFile(path.join(packageDir, "README.md"), absolute);
await copyFile(path.join(repoRoot, "LICENSE"), path.join(packageDir, "LICENSE"));
