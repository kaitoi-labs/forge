import { mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { generateSplashFromIcon } from "@kaitoi/forge-core";

describe("asset generation", () => {
  it("generates a native splash from an icon and app name", async () => {
    const dir = path.join(os.tmpdir(), `forge-assets-${Date.now()}`);
    await mkdir(dir, { recursive: true });
    const icon = path.join(dir, "icon.png");
    const splash = path.join(dir, "splash.png");

    await sharp({
      create: {
        width: 512,
        height: 512,
        channels: 4,
        background: "#667eea"
      }
    })
      .composite([{
        input: Buffer.from('<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><circle cx="128" cy="128" r="96" fill="white"/></svg>'),
        top: 128,
        left: 128
      }])
      .png()
      .toFile(icon);

    await generateSplashFromIcon({
      icon,
      output: splash,
      appName: "C182 Cruise Advisor",
      fallbackColor: "#000000"
    });

    const metadata = await sharp(splash).metadata();
    expect(metadata.width).toBe(2732);
    expect(metadata.height).toBe(2732);
  });
});
