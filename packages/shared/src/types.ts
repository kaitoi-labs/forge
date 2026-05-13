import { z } from "zod";

export const platformSchema = z.enum(["ios", "android"]);
export type ForgePlatform = z.infer<typeof platformSchema>;

export const nativeThemeSchema = z.enum(["system", "light", "dark"]);
export type NativeTheme = z.infer<typeof nativeThemeSchema>;

export const pluginCapabilitySchema = z.object({
  camera: z.boolean().default(false),
  filesystem: z.boolean().default(false),
  notifications: z.boolean().default(false),
  haptics: z.boolean().default(false),
  share: z.boolean().default(false),
  biometrics: z.boolean().default(false)
}).partial();

export type PluginCapabilities = z.infer<typeof pluginCapabilitySchema>;

export const forgeConfigSchema = z.object({
  appId: z.string().min(1).regex(/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/, "appId must look like a native bundle id, for example io.kaitoi.app"),
  appName: z.string().min(1),
  appDisplayName: z.string().min(1).optional(),
  theme: nativeThemeSchema.default("system"),
  input: z.string().default("./dist/index.html"),
  output: z.string().default("./build"),
  platforms: z.array(platformSchema).min(1).default(["ios", "android"]),
  assets: z.object({
    icon: z.string().optional(),
    splash: z.string().optional(),
    splashDark: z.string().optional()
  }).default({}),
  capacitor: z.object({
    backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#000000"),
    allowNavigation: z.array(z.string()).default([])
  }).default({
    backgroundColor: "#000000",
    allowNavigation: []
  }),
  plugins: pluginCapabilitySchema.default({})
});

export type ForgeConfigInput = z.input<typeof forgeConfigSchema>;
export type ForgeConfig = z.output<typeof forgeConfigSchema>;

export interface CommandContext {
  cwd: string;
  verbose?: boolean;
  dryRun?: boolean;
}

export interface BuildOptions {
  clean?: boolean;
  incremental?: boolean;
  release?: boolean;
  skipNativeBuild?: boolean;
}

export interface ExportOptions {
  zip?: boolean;
  template?: string;
}

export interface DevOptions {
  platform?: ForgePlatform;
  liveReload?: boolean;
  devServer?: string;
}

export interface DoctorCheck {
  id: string;
  label: string;
  ok: boolean;
  version?: string;
  message?: string;
  suggestion?: string;
}

export interface NativeArtifact {
  platform: ForgePlatform;
  type: "project" | "apk" | "aab" | "ipa";
  path: string;
}
