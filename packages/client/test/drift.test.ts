import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The public source repo (tenkeybridge-js) ships the generated entities without
// compat/*.yaml or the generator, so the drift gate only runs in the monorepo.
const hasCompat = existsSync(path.resolve(packageDir, "..", "..", "compat"));

describe("generated entities drift", () => {
  it.skipIf(!hasCompat)("src/generated/entities.ts matches compat/*.yaml (pnpm gen:check)", () => {
    expect(() =>
      execFileSync(process.execPath, ["scripts/gen-entities.mjs", "--check"], { cwd: packageDir }),
    ).not.toThrow();
  });
});
