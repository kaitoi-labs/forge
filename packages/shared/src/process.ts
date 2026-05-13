import { execa, type ExecaError, type Options } from "execa";
import { ForgeError } from "./errors.js";

export interface CommandProbeResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export async function run(command: string, args: string[], options: Options = {}): Promise<string> {
  try {
    const result = await execa(command, args, {
      preferLocal: true,
      reject: true,
      ...options
    });
    return String(result.stdout ?? "");
  } catch (error) {
    const err = error as ExecaError;
    throw new ForgeError(`Command failed: ${command} ${args.join(" ")}`, {
      suggestion: String(err.stderr || err.shortMessage || "Run with --verbose for subprocess output."),
      cause: error
    });
  }
}

export async function runOptional(command: string, args: string[]): Promise<string | undefined> {
  try {
    return await run(command, args);
  } catch {
    return undefined;
  }
}

export async function probe(command: string, args: string[], options: Options = {}): Promise<CommandProbeResult | undefined> {
  try {
    const result = await execa(command, args, {
      preferLocal: true,
      reject: false,
      ...options
    });
    return {
      stdout: String(result.stdout ?? ""),
      stderr: String(result.stderr ?? ""),
      exitCode: Number(result.exitCode ?? 0)
    };
  } catch {
    return undefined;
  }
}
