import type { PluginCapabilities } from "@kaitoi/forge-shared";

export interface PluginDefinition {
  capability: keyof PluginCapabilities;
  packageName: string;
  displayName: string;
}

export const nativePluginRegistry: PluginDefinition[] = [
  { capability: "camera", packageName: "@capacitor/camera", displayName: "Camera" },
  { capability: "filesystem", packageName: "@capacitor/filesystem", displayName: "Filesystem" },
  { capability: "notifications", packageName: "@capacitor/local-notifications", displayName: "Notifications" },
  { capability: "haptics", packageName: "@capacitor/haptics", displayName: "Haptics" },
  { capability: "share", packageName: "@capacitor/share", displayName: "Share" },
  { capability: "biometrics", packageName: "@capawesome-team/capacitor-native-biometric", displayName: "Biometrics" }
];

export function getEnabledPluginPackages(plugins: PluginCapabilities): string[] {
  return nativePluginRegistry
    .filter((definition) => plugins[definition.capability])
    .map((definition) => definition.packageName);
}
