# Forge configuration

Forge reads `forge.config.ts` (or `.mts`, `.js`, `.mjs`) from the working directory, or the
file named with `--config`. Without one, the flags are the whole config. Flags always win over
the file. Relative paths resolve against the working directory (`--cwd`, default: the current
directory).

## Fields

| Field | Flag | Default | Notes |
|---|---|---|---|
| `appId` | `--app-id` | `io.kaitoi.<app name>` | Reverse-DNS; every part starts with a letter. The app's permanent store identity. |
| `appName` | `--app-name` | `Kaitoi App` | |
| `appDisplayName` | `--display-name` | `appName` | Shown under the home-screen icon; keep it under about 12 characters. |
| `input` | `--input` or the first argument | `./dist` | A folder with `index.html`, or one HTML file. |
| `output` | `--output` | `./build` | Holds the build cache, previews and metadata. |
| `platforms` | `--platform` (repeatable), `--platforms ios,android` | both | |
| `theme` | `--theme` | `system` | `light` or `dark` locks the app's native appearance; `system` follows the device. |
| `assets.icon` | `--icon` | none | Square PNG or SVG, 1024×1024, no transparency. |
| `assets.splash` | `--splash` | made from the icon | PNG or SVG, ideally 2732×2732 with the artwork in the middle third. |
| `assets.splashDark` | `--splash-dark` | none | Splash shown in dark mode. |
| `capacitor.backgroundColor` | none | icon's edge color, else the page's background | 6-digit hex. Launch screen color, also painted behind pages that set no background. |
| `capacitor.allowNavigation` | none | `[]` | Hostnames the app's web view may navigate to inside the app, such as `["auth.example.com"]`. Other links leave the app. |
| `plugins` | none | all off | See below. |

## Native plugins

Turning a plugin on adds its native code to the generated projects:

```ts
plugins: { camera: true, share: true }
```

| Key | Package | Version range |
|---|---|---|
| `camera` | `@capacitor/camera` | `^8.2.8` |
| `filesystem` | `@capacitor/filesystem` | `^8.1.6` |
| `notifications` | `@capacitor/local-notifications` | `^8.3.1` |
| `haptics` | `@capacitor/haptics` | `^8.0.2` |
| `share` | `@capacitor/share` | `^8.0.3` |
| `biometrics` | `@capgo/capacitor-native-biometric` | `^8.9.3` |

To call a plugin from the web app, install the same package, plus `@capacitor/core` `^8.3.3`,
in the web project and import it there. Both sides must be on Capacitor 8:

```bash
npm install @capacitor/core@^8.3.3 @capacitor/camera@^8.2.8
```

```ts
import { Capacitor } from "@capacitor/core";
import { Camera, CameraResultType } from "@capacitor/camera";

if (Capacitor.isNativePlatform()) {
  const photo = await Camera.getPhoto({ resultType: CameraResultType.Uri });
}
```

Guard native-only calls with `Capacitor.isNativePlatform()` so the web version keeps working
in a browser. Rebuild the web app before running Forge again.

iOS ends an app that uses the camera, photo library or Face ID without a reason in its
Info.plist, so for `camera` and `biometrics` Forge adds default reasons such as "Todo uses the
camera to take photos." App Review prefers wording specific to the app: before submitting, edit
them in the exported project (`forge export`) in Xcode.

## Example

```ts
import { defineConfig } from "@kaitoi/forge";

export default defineConfig({
  appId: "com.example.todo",
  appName: "Todo Lists",
  appDisplayName: "Todo",
  input: "./dist",
  output: "./native-build",
  platforms: ["ios", "android"],
  theme: "system",
  assets: {
    icon: "./branding/icon.png",
    splash: "./branding/splash.png"
  },
  capacitor: {
    backgroundColor: "#0f172a",
    allowNavigation: ["auth.example.com"]
  },
  plugins: { share: true, haptics: true }
});
```

The `import { defineConfig } from "@kaitoi/forge"` line works even when the project doesn't
install `@kaitoi/forge`. Forge resolves it itself and also accepts the old `kaitoi-forge` import in existing configs. `defineConfig` only adds type checking.
