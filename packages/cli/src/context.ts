import path from "node:path";
import ora, { type Ora } from "ora";
import type { Command } from "commander";
import { createLogger, type CommandContext, type Logger } from "@kaitoi/forge-shared";

export interface CliContext extends CommandContext {
  /** --json: stdout carries only the JSON result, and progress output is suppressed. */
  json: boolean;
}

export function getContext(command: Command): CliContext {
  const root = command.optsWithGlobals<{ cwd: string; verbose?: boolean; json?: boolean }>();
  return {
    cwd: path.resolve(root.cwd),
    verbose: root.verbose,
    json: Boolean(root.json)
  };
}

/** Progress messages for people. With --json they're dropped: the result carries the warnings. */
export function getLogger(command: Command): Logger {
  const context = getContext(command);
  return context.json ? silentLogger : createLogger(Boolean(context.verbose));
}

/** A spinner for people. --verbose turns it off so it doesn't garble streamed output, and --json silences it. */
export function createSpinner(context: CliContext, text: string): Ora {
  return ora({ text, isEnabled: context.verbose ? false : undefined, isSilent: context.json });
}

/** Writes the command's JSON result. Every result has `ok`, so failures and successes parse alike. */
export function printJson(result: object): void {
  process.stdout.write(`${JSON.stringify({ ok: true, ...result }, null, 2)}\n`);
}

const silentLogger: Logger = {
  info() {},
  success() {},
  warn() {},
  error() {},
  detail() {}
};
