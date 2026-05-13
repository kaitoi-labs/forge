import { describe, expect, it } from "vitest";
import { forgeConfigSchema } from "@kaitoi/forge-shared";
import { renderCapacitorConfig } from "@kaitoi/forge-templates";

describe("capacitor template", () => {
  it("renders local web directory config", () => {
    const config = forgeConfigSchema.parse({
      appId: "io.kaitoi.app",
      appName: "My App",
      capacitor: {
        backgroundColor: "#ffffff",
        allowNavigation: ["localhost"]
      }
    });

    const rendered = renderCapacitorConfig(config);
    expect(rendered).toContain('webDir: "www"');
    expect(rendered).toContain('appId: "io.kaitoi.app"');
    expect(rendered).toContain('"localhost"');
  });
});
