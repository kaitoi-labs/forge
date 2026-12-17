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
  input: z.string().default("./dist"),
  output: z.string().default("./build"),
  platforms: z.array(platformSchema).min(1).default(["ios", "android"]),
  assets: z.object({
    icon: z.string().optional(),
    splash: z.string().optional(),
    splashDark: z.string().optional()
  }).default({}),
  capacitor: z.object({
    // Optional on purpose: when unset, Forge uses the icon's background for the launch
    // screen and leaves the page's own background alone.
    backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "backgroundColor must be a 6-digit hex color, for example #1d1d1f").optional(),
    allowNavigation: z.array(z.string()).default([])
  }).default({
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
  host?: string;
  port?: number;
  /** Device or simulator id for `cap run --target`. Without it, Capacitor asks. */
  target?: string;
}

export interface DoctorCheck {
  id: string;
  label: string;
  ok: boolean;
  /** Optional checks report missing tools without counting as a problem. */
  optional?: boolean;
  /** The platforms that need this check to pass. Unset means every platform. */
  platforms?: ForgePlatform[];
  version?: string;
  message?: string;
  suggestion?: string;
}

export interface NativeArtifact {
  platform: ForgePlatform;
  type: "project" | "apk" | "aab" | "app";
  path: string;
}
