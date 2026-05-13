import { constants } from "node:fs";
import { access, cp, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export async function pathExists(target: string): Promise<boolean> {
  try {
    await access(target, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

export async function ensureDir(target: string): Promise<void> {
  await mkdir(target, { recursive: true });
}

export async function emptyDir(target: string): Promise<void> {
  await rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  await ensureDir(target);
}

export async function copyDir(from: string, to: string): Promise<void> {
  await ensureDir(path.dirname(to));
  await cp(from, to, { recursive: true, force: true });
}

export async function writeTextFile(file: string, contents: string): Promise<void> {
  await ensureDir(path.dirname(file));
  await writeFile(file, contents, "utf8");
}

export async function readTextFile(file: string): Promise<string> {
  return readFile(file, "utf8");
}

export async function isDirectory(target: string): Promise<boolean> {
  return (await stat(target)).isDirectory();
}
