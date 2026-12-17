import { describe, expect, it } from "vitest";
import { chooseAndroidDevice, parseAdbDevices } from "@kaitoi/forge-platform-android";
import { chooseSimulator, parseSimulators } from "@kaitoi/forge-platform-ios";

const simctl = JSON.stringify({
  devices: {
    "com.apple.CoreSimulator.SimRuntime.iOS-18-4": [
      { udid: "OLD-PRO", name: "iPhone 16 Pro", state: "Shutdown", isAvailable: true, deviceTypeIdentifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-16-Pro" }
    ],
    "com.apple.CoreSimulator.SimRuntime.iOS-26-3": [
      { udid: "IPAD", name: "iPad Air", state: "Shutdown", isAvailable: true, deviceTypeIdentifier: "com.apple.CoreSimulator.SimDeviceType.iPad-Air-13-inch-M3" },
      { udid: "CUSTOM", name: "Gallery Medium", state: "Shutdown", isAvailable: true, deviceTypeIdentifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro" },
      { udid: "PRO", name: "iPhone 17 Pro", state: "Shutdown", isAvailable: true, deviceTypeIdentifier: "com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro" },
      { udid: "GONE", name: "iPhone 17 Pro", state: "Shutdown", isAvailable: false }
    ],
    "com.apple.CoreSimulator.SimRuntime.watchOS-26-0": [
      { udid: "WATCH", name: "Apple Watch Series 11", state: "Booted", isAvailable: true }
    ]
  }
});

describe("iOS simulators", () => {
  const simulators = parseSimulators(simctl);

  it("keeps available iOS simulators only", () => {
    expect(simulators.map((simulator) => simulator.udid)).toEqual(["OLD-PRO", "IPAD", "CUSTOM", "PRO"]);
  });

  it("defaults to a stock iPhone on the newest iOS, and recognizes renamed ones by device type", () => {
    expect(chooseSimulator(simulators)?.udid).toBe("PRO");
    expect(chooseSimulator(simulators.filter((simulator) => simulator.udid !== "PRO" && simulator.udid !== "OLD-PRO"))?.udid).toBe("CUSTOM");
  });

  it("reuses a booted iPhone before booting another", () => {
    const booted = simulators.map((simulator) => simulator.udid === "OLD-PRO" ? { ...simulator, state: "Booted" } : simulator);
    expect(chooseSimulator(booted)?.udid).toBe("OLD-PRO");
  });

  it("matches a name or UDID, case-insensitively, preferring the newest iOS", () => {
    expect(chooseSimulator(simulators, "ipad air")?.udid).toBe("IPAD");
    expect(chooseSimulator(simulators, "old-pro")?.udid).toBe("OLD-PRO");
    expect(chooseSimulator(simulators, "iPhone 17 Pro")?.udid).toBe("PRO");
    expect(chooseSimulator(simulators, "iPhone 99")).toBeUndefined();
  });
});

describe("Android devices", () => {
  const devices = parseAdbDevices([
    "* daemon not running; starting now at tcp:5037",
    "* daemon started successfully",
    "List of devices attached",
    "R58M12345\tunauthorized",
    "emulator-5554\tdevice",
    ""
  ].join("\n"));

  it("parses adb devices, skipping the daemon's messages", () => {
    expect(devices).toEqual([
      { serial: "R58M12345", state: "unauthorized" },
      { serial: "emulator-5554", state: "device" }
    ]);
  });

  it("uses ready devices only, matching a serial or an AVD name", () => {
    const named = devices.map((device) => device.serial === "emulator-5554" ? { ...device, avd: "Pixel_10_Pro" } : device);
    expect(chooseAndroidDevice(named)?.serial).toBe("emulator-5554");
    expect(chooseAndroidDevice(named, "pixel_10_pro")?.serial).toBe("emulator-5554");
    expect(chooseAndroidDevice(named, "R58M12345")).toBeUndefined();
  });
});
