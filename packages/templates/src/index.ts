import path from "node:path";
import { copyDir, ensureDir, writeTextFile, type ForgeConfig } from "@kaitoi/forge-shared";

export interface TemplateOptions {
  config: ForgeConfig;
  targetDir: string;
}

export async function createCapacitorProjectTemplate(options: TemplateOptions): Promise<void> {
  const { config, targetDir } = options;
  await ensureDir(path.join(targetDir, "www"));
  await ensureDir(path.join(targetDir, "assets"));

  const dependencies = {
    "@capacitor/android": "^8.3.3",
    "@capacitor/assets": "^3.0.5",
    "@capacitor/cli": "^8.3.3",
    "@capacitor/core": "^8.3.3",
    "@capacitor/ios": "^8.3.3",
    ...Object.fromEntries(getEnabledPluginPackages(config).map((name) => [name, "latest"]))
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

  await writeTextFile(path.join(targetDir, "capacitor.config.ts"), renderCapacitorConfig(config));
  await writeTextFile(path.join(targetDir, "pnpm-workspace.yaml"), "allowBuilds:\n  sharp: true\n");
  await writeTextFile(path.join(targetDir, ".gitignore"), "node_modules\nandroid\nios\n");
}

export async function copyCustomTemplate(templateDir: string, targetDir: string): Promise<void> {
  await copyDir(templateDir, targetDir);
}

export function renderCapacitorConfig(config: ForgeConfig): string {
  return `import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: ${JSON.stringify(config.appId)},
  appName: ${JSON.stringify(config.appName)},
  webDir: "www",
  bundledWebRuntime: false,
  backgroundColor: ${JSON.stringify(config.capacitor.backgroundColor)},
  server: {
    androidScheme: "https",
    cleartext: false,
    allowNavigation: ${JSON.stringify(config.capacitor.allowNavigation)}
  }
};

export default config;
`;
}

function toPackageName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "kaitoi-forge-app";
}

function getEnabledPluginPackages(config: ForgeConfig): string[] {
  const plugins = config.plugins;
  const registry = {
    camera: "@capacitor/camera",
    filesystem: "@capacitor/filesystem",
    notifications: "@capacitor/local-notifications",
    haptics: "@capacitor/haptics",
    share: "@capacitor/share",
    biometrics: "@capawesome-team/capacitor-native-biometric"
  } as const;

  return Object.entries(registry)
    .filter(([capability]) => Boolean(plugins[capability as keyof typeof registry]))
    .map(([, packageName]) => packageName);
}
