import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

export function hashText(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export async function hashPath(target: string): Promise<string> {
  const info = await stat(target);
  if (!info.isDirectory()) {
    return createHash("sha256").update(await readFile(target)).digest("hex");
  }

  const hash = createHash("sha256");
  async function visit(dir: string): Promise<void> {
    const entries = await readdir(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const relative = path.relative(target, full);
      hash.update(relative);
      if (entry.isDirectory()) {
        await visit(full);
      } else if (entry.isFile()) {
        hash.update(await readFile(full));
      }
    }
  }

  await visit(target);
  return hash.digest("hex");
}
