import path from "node:path";
import type { Command } from "commander";
import { createLogger, type CommandContext } from "@kaitoi/forge-shared";

export function getContext(command: Command): CommandContext {
  const root = command.optsWithGlobals<{ cwd: string; verbose?: boolean }>();
  return {
    cwd: path.resolve(root.cwd),
    verbose: root.verbose
  };
}

export function getLogger(command: Command) {
  const context = getContext(command);
  return createLogger(Boolean(context.verbose));
}
