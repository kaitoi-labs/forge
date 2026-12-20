import { defineConfig } from "@kaitoi/forge";

export default defineConfig({
  appId: "io.kaitoi.basic",
  appName: "Forge Basic",
  input: "./src/index.html",
  output: "./build",
  platforms: ["ios", "android"],
  assets: {},
  plugins: {
    filesystem: true
  }
});
