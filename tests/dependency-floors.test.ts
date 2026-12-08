/**
 * Lockfile security floors.
 *
 * Every resolved copy of a package listed here must sit at or above the patched
 * version of the named advisory. A lockfile regeneration, a dropped override or
 * an `openclaw` bump that resolves below a floor fails here instead of
 * re-opening the advisory.
 *
 * Copies inside a bundled dependency (`inBundle`) are skipped: they ship inside
 * that package's own tarball, so neither an override nor a refresh here can move
 * them. Today that is the `tar` bundled with `npm`, which `openclaw` pulls in.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const FLOORS: Array<{ name: string; min: string; advisory: string }> = [
  { name: "cross-spawn", min: "7.1.0", advisory: "GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh" },
  { name: "tar", min: "8.0.2", advisory: "GHSA-7c32-79xj-j3jp and the tar < 8.0.0 set" },
];

type LockEntry = { version?: string; inBundle?: boolean };

function compare(a: string, b: string): number {
  const pa = a.split("-")[0].split(".").map(Number);
  const pb = b.split("-")[0].split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  }
  return 0;
}

function resolved(name: string): Array<[string, string]> {
  const lock = JSON.parse(readFileSync(resolve(ROOT, "package-lock.json"), "utf8")) as {
    packages: Record<string, LockEntry>;
  };
  return Object.entries(lock.packages)
    .filter(([key]) => key === `node_modules/${name}` || key.endsWith(`/node_modules/${name}`))
    .filter(([, entry]) => !entry.inBundle && typeof entry.version === "string")
    .map(([key, entry]) => [key, entry.version as string]);
}

describe("lockfile security floors", () => {
  it.each(FLOORS)("every installable $name is at or above $min ($advisory)", ({ name, min }) => {
    const copies = resolved(name);
    expect(copies.length).toBeGreaterThan(0);
    for (const [key, version] of copies) {
      expect(compare(version, min), `${key}@${version}`).toBeGreaterThanOrEqual(0);
    }
  });
});
