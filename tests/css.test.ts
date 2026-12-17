import { describe, expect, it } from "vitest";
import { parseCssColor, splitTopLevel, topLevelRules } from "../packages/core/src/css.js";

describe("css colors", () => {
  it.each([
    ["#fff", "#ffffff"],
    ["#1D1D1F", "#1d1d1f"],
    ["#11223380", "#112233"],
    ["rgb(255, 0, 0)", "#ff0000"],
    ["rgb(0 128 255 / 50%)", "#0080ff"],
    ["hsl(120 100% 25%)", "#008000"],
    ["oklch(1 0 0)", "#ffffff"],
    ["oklch(62.8% 0.2577 29.23)", "#ff0000"],
    ["oklch(0% 0 0)", "#000000"],
    ["white", "#ffffff"]
  ])("parses %s", (input, expected) => {
    expect(parseCssColor(input)).toBe(expected);
  });

  it.each(["transparent", "#0000", "rgb(0 0 0 / 0)", "currentColor", "url(x.png)"])("returns nothing for %s", (input) => {
    expect(parseCssColor(input)).toBeUndefined();
  });
});

describe("css rules", () => {
  it("reads top-level rules in order and skips conditional blocks and comments", () => {
    const rules = topLevelRules("/* body{background:red} */ html, body { margin: 0 } @media (x) { body { color: red } } body > main{a:b} body{background:#fff !important;--x:url(a;b)}");
    expect(rules.map((rule) => rule.selectors)).toEqual([["html", "body"], ["body > main"], ["body"]]);
    expect(rules[2]?.declarations).toEqual([{ name: "background", value: "#fff" }, { name: "--x", value: "url(a;b)" }]);
  });

  it("splits values without breaking nested functions", () => {
    expect(splitTopLevel("8px calc(1rem + 2px)", " ")).toEqual(["8px", "calc(1rem + 2px)"]);
  });
});
