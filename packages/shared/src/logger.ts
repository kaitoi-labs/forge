import pc from "picocolors";

export interface Logger {
  info(message: string): void;
  success(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  detail(message: string): void;
}

export function createLogger(verbose = false): Logger {
  return {
    info(message) {
      console.log(`${pc.cyan("●")} ${message}`);
    },
    success(message) {
      console.log(`${pc.green("✓")} ${message}`);
    },
    warn(message) {
      console.warn(`${pc.yellow("!")} ${message}`);
    },
    error(message) {
      console.error(`${pc.red("✖")} ${message}`);
    },
    detail(message) {
      if (verbose) console.log(pc.dim(message));
    }
  };
}
