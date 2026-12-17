import { getEnabledPlugins, type PluginCapabilities } from "@kaitoi/forge-shared";

export { nativePluginRegistry, type NativePluginDefinition as PluginDefinition } from "@kaitoi/forge-shared";

export function getEnabledPluginPackages(plugins: PluginCapabilities): string[] {
  return getEnabledPlugins(plugins).map((definition) => definition.packageName);
}
