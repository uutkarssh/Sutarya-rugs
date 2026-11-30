import { afterEach, describe, expect, it, vi } from "vitest";

import { isBuildPhase, isDbConfigured, withData } from "@/lib/appwrite/client";

/**
 * withData is the deployment-safety net (see docs/DEPLOYMENT.md):
 * it lets `next build` succeed without Appwrite credentials while never
 * masking real runtime failures.
 */

const ORIGINAL_ENDPOINT = process.env.APPWRITE_ENDPOINT;
const ORIGINAL_PROJECT = process.env.APPWRITE_PROJECT_ID;
const ORIGINAL_KEY = process.env.APPWRITE_API_KEY;
const ORIGINAL_PHASE = process.env.NEXT_PHASE;

function setEnv(endpoint: string | undefined, phase: string | undefined) {
  if (endpoint === undefined) {
    delete process.env.APPWRITE_ENDPOINT;
    delete process.env.APPWRITE_PROJECT_ID;
    delete process.env.APPWRITE_API_KEY;
  } else {
    process.env.APPWRITE_ENDPOINT = endpoint;
    process.env.APPWRITE_PROJECT_ID = "6b0db006003103d13e8e";
    process.env.APPWRITE_API_KEY = "standard_test_key";
  }
  if (phase === undefined) {
    delete process.env.NEXT_PHASE;
  } else {
    process.env.NEXT_PHASE = phase;
  }
}

afterEach(() => {
  if (ORIGINAL_ENDPOINT === undefined) {
    delete process.env.APPWRITE_ENDPOINT;
    delete process.env.APPWRITE_PROJECT_ID;
    delete process.env.APPWRITE_API_KEY;
  } else {
    process.env.APPWRITE_ENDPOINT = ORIGINAL_ENDPOINT;
    process.env.APPWRITE_PROJECT_ID = ORIGINAL_PROJECT;
    process.env.APPWRITE_API_KEY = ORIGINAL_KEY;
  }
  if (ORIGINAL_PHASE === undefined) {
    delete process.env.NEXT_PHASE;
  } else {
    process.env.NEXT_PHASE = ORIGINAL_PHASE;
  }
  vi.restoreAllMocks();
});

describe("isDbConfigured", () => {
  it("accepts a full Appwrite config", () => {
    setEnv("https://sgp.cloud.appwrite.io/v1", undefined);
    expect(isDbConfigured()).toBe(true);
  });

  it("rejects missing values", () => {
    setEnv(undefined, undefined);
    expect(isDbConfigured()).toBe(false);
  });
});

describe("withData", () => {
  it("serves the fallback when Appwrite is not configured (setup mode)", async () => {
    setEnv(undefined, undefined);
    const spy = vi.fn();
    await expect(withData("label", ["fallback"], spy)).resolves.toEqual(["fallback"]);
    expect(spy).not.toHaveBeenCalled();
  });

  it("runs the query when configured", async () => {
    setEnv("https://sgp.cloud.appwrite.io/v1", undefined);
    await expect(withData("label", 7, async () => 42)).resolves.toBe(42);
  });

  it("masks failures ONLY during the build phase", async () => {
    setEnv("https://sgp.cloud.appwrite.io/v1", "phase-production-build");
    await expect(withData("label", "fallback", async () => { throw new Error("boom"); })).resolves.toBe("fallback");

    setEnv("https://sgp.cloud.appwrite.io/v1", undefined);
    process.env.NEXT_PHASE = "phase-production-server";
    await expect(withData("label", "fallback", async () => { throw new Error("boom"); })).rejects.toThrow("boom");
  });

  it("isBuildPhase reflects NEXT_PHASE", () => {
    process.env.NEXT_PHASE = "phase-production-build";
    expect(isBuildPhase()).toBe(true);
    process.env.NEXT_PHASE = undefined;
    expect(isBuildPhase()).toBe(false);
  });
});
