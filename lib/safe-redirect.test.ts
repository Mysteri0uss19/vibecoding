import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("keeps a same-origin path and its query string", () => {
    expect(safeRedirectPath("/upload?from=login", "https://jobsnap.example", "/")).toBe("/upload?from=login");
  });

  it.each(["https://attacker.example", "//attacker.example/path", "/\\attacker.example", "javascript:alert(1)"]) (
    "falls back for unsafe redirect %s",
    (value) => {
      expect(safeRedirectPath(value, "https://jobsnap.example", "/upload")).toBe("/upload");
    },
  );
});
