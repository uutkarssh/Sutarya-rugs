import { afterEach, describe, expect, it, vi } from "vitest";

import { isBuildPhase, isDbConfigured, withDb } from "@/lib/db";

/**
 * withDb is the deployment-safety net (see docs/DEPLOYMENT.md):
 * it lets `next build` succeed without a database while never masking
 * real runtime failures.
 */

const ORIGINAL_DB_URL = process.env.DATABASE_URL;
const ORIGINAL_PHASE = process.env.NEXT_PHASE;

function setEnv(url: string | undefined, phase: string | undefined) {
  process.env.DATABASE_URL = url;
  process.env.NEXT_PHASE = phase;
}

afterEach(() => {
  setEnv(ORIGINAL_DB_URL, ORIGINAL_PHASE);
  vi.restoreAllMocks();
});

describe("isDbConfigured", () => {
  it("accepts postgres URLs", () => {
    setEnv("postgresql://postgres:pw@host:5432/db", undefined);
    expect(isDbConfigured()).toBe(true);
  });

  it("rejects missing, empty and non-postgres values", () => {
    setEnv(undefined, undefined);
    expect(isDbConfigured()).toBe(false);
    setEnv("", undefined);
    expect(isDbConfigured()).toBe(false);
    setEnv("file:./dev.db", undefined);
    expect(isDbConfigured()).toBe(false);
  });
});

describe("isBuildPhase", () => {
  it("is true only during next build page-data collection", () => {
    setEnv(undefined, "phase-production-build");
    expect(isBuildPhase()).toBe(true);
    setEnv(undefined, undefined);
    expect(isBuildPhase()).toBe(false);
    setEnv(undefined, "phase-production-server");
    expect(isBuildPhase()).toBe(false);
  });
});

describe("withDb", () => {
  it("serves the fallback and never runs the query when DATABASE_URL is missing", async () => {
    setEnv(undefined, undefined);
    const query = vi.fn(async () => ["real"]);
    const result = await withDb("test.missing", [] as string[], query);
    expect(result).toEqual([]);
    expect(query).not.toHaveBeenCalled();
  });

  it("returns the query result when the database is configured", async () => {
    setEnv("postgresql://postgres:pw@host:5432/db", undefined);
    const result = await withDb("test.ok", [] as string[], async () => ["real"]);
    expect(result).toEqual(["real"]);
  });

  it("re-throws runtime failures (never masks real errors)", async () => {
    setEnv("postgresql://postgres:pw@host:5432/db", undefined);
    await expect(
      withDb("test.runtimeError", [] as string[], async () => {
        throw new Error("connection refused");
      }),
    ).rejects.toThrow("connection refused");
  });

  it("serves the fallback when the query fails during the build phase", async () => {
    setEnv("postgresql://postgres:pw@host:5432/db", "phase-production-build");
    const result = await withDb("test.buildError", ["fallback"], async () => {
      throw new Error("Environment variable not found: DATABASE_URL");
    });
    expect(result).toEqual(["fallback"]);
  });
});
