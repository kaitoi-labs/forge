import type { PluginCapabilities } from "./types.js";

// Every generated project pins one Capacitor major. Plugin ranges below must stay on that
// same major: Capacitor N plugins declare a peer dependency on @capacitor/core >= N.
export const capacitorVersion = "^8.3.3";
export const capacitorAssetsVersion = "^3.0.5";

export interface NativePluginDefinition {
  capability: keyof PluginCapabilities;
  packageName: string;
  version: string;
  displayName: string;
}

export const nativePluginRegistry: readonly NativePluginDefinition[] = [
  { capability: "camera", packageName: "@capacitor/camera", version: "^8.2.8", displayName: "Camera" },
  { capability: "filesystem", packageName: "@capacitor/filesystem", version: "^8.1.6", displayName: "Filesystem" },
  { capability: "notifications", packageName: "@capacitor/local-notifications", version: "^8.3.1", displayName: "Notifications" },
  { capability: "haptics", packageName: "@capacitor/haptics", version: "^8.0.2", displayName: "Haptics" },
  { capability: "share", packageName: "@capacitor/share", version: "^8.0.3", displayName: "Share" },
  { capability: "biometrics", packageName: "@capgo/capacitor-native-biometric", version: "^8.9.3", displayName: "Biometrics" }
];

export function getEnabledPlugins(plugins: PluginCapabilities): NativePluginDefinition[] {
  return nativePluginRegistry.filter((definition) => plugins[definition.capability]);
}
