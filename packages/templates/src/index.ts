import path from "node:path";
import {
  capacitorAssetsVersion,
  capacitorVersion,
  copyDir,
  ensureDir,
  getEnabledPlugins,
  writeTextFile,
  type ForgeConfig
} from "@kaitoi/forge-shared";

/**
 * JSON rather than capacitor.config.ts: the Capacitor CLI needs TypeScript installed to read
 * a .ts config, and generated projects live outside any repo that would provide it.
 */
export const capacitorConfigFileName = "capacitor.config.json";

export interface TemplateOptions {
  config: ForgeConfig;
  targetDir: string;
  /** Allow plain-http loads, which live reload needs on Android. Dev projects only. */
  cleartext?: boolean;
}

export async function createCapacitorProjectTemplate(options: TemplateOptions): Promise<void> {
  const { config, targetDir } = options;
  await ensureDir(path.join(targetDir, "www"));
  await ensureDir(path.join(targetDir, "assets"));

  const dependencies = {
    "@capacitor/android": capacitorVersion,
    "@capacitor/assets": capacitorAssetsVersion,
    "@capacitor/cli": capacitorVersion,
    "@capacitor/core": capacitorVersion,
    "@capacitor/ios": capacitorVersion,
    ...Object.fromEntries(getEnabledPlugins(config.plugins).map((plugin) => [plugin.packageName, plugin.version]))
  };

  await writeTextFile(path.join(targetDir, "package.json"), `${JSON.stringify({
    name: toPackageName(config.appName),
    version: "0.0.0",
    private: true,
    type: "module",
    scripts: {
      "cap:add": "cap add",
      "cap:copy": "cap copy",
      "cap:sync": "cap sync"
    },
    dependencies
  }, null, 2)}\n`);

  await writeTextFile(path.join(targetDir, capacitorConfigFileName), renderCapacitorConfig(config, { cleartext: options.cleartext }));
  await writeTextFile(path.join(targetDir, "pnpm-workspace.yaml"), "allowBuilds:\n  sharp: true\n");
  await writeTextFile(path.join(targetDir, ".gitignore"), "node_modules\nandroid\nios\n");
}

export async function copyCustomTemplate(templateDir: string, targetDir: string): Promise<void> {
  await copyDir(templateDir, targetDir);
}

export function renderCapacitorConfig(config: ForgeConfig, options: { cleartext?: boolean } = {}): string {
  return `${JSON.stringify({
    appId: config.appId,
    appName: config.appName,
    webDir: "www",
    ...(config.capacitor.backgroundColor ? { backgroundColor: config.capacitor.backgroundColor } : {}),
    server: {
      androidScheme: "https",
      cleartext: Boolean(options.cleartext),
      allowNavigation: config.capacitor.allowNavigation
    }
  }, null, 2)}\n`;
}

function toPackageName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kaitoi-forge-app";
}
