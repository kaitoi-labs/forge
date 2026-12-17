#!/usr/bin/env node
// The executable entry. It always runs the CLI: a guard comparing import.meta.url with
// process.argv[1] fails when the bin is reached through a symlink (node_modules/.bin,
// global installs) or a path with spaces, and the CLI then silently did nothing.
import { CommanderError } from "commander";
import pc from "picocolors";
import { createProgram } from "./program.js";

// Read from argv rather than parsed options, so errors raised while parsing are JSON too.
const json = process.argv.includes("--json");

try {
  await createProgram().parseAsync(process.argv);
} catch (error) {
  if (error instanceof CommanderError) {
    // Commander has already printed help, the version, or its own error message.
    if (json && error.exitCode !== 0) printJsonError("INVALID_USAGE", error.message.replace(/^error:\s*/, ""));
    process.exit(error.exitCode);
  }
  const err = error as Error & { code?: unknown; suggestion?: string };
  if (json) {
    printJsonError(typeof err.code === "string" ? err.code : "UNEXPECTED_ERROR", err.message, err.suggestion);
  } else {
    console.error(`${pc.red("✖")} ${err.message}`);
    if (err.suggestion) console.error(pc.dim(err.suggestion));
  }
  process.exit(1);
}

function printJsonError(code: string, message: string, suggestion?: string): void {
  process.stdout.write(`${JSON.stringify({ ok: false, error: { code, message, ...(suggestion ? { suggestion } : {}) } }, null, 2)}\n`);
}
