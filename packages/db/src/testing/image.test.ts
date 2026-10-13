import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { POSTGRES_IMAGE, POSTGRES_INITDB_ARGS } from "./image.ts";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

describe("PostgreSQL image", () => {
  const compose = read("../../../../docker-compose.yml");

  it("is the same pinned Debian PostgreSQL 18 image in docker-compose.yml and Testcontainers", () => {
    expect(POSTGRES_IMAGE).toMatch(/^postgres:18\.\d+-[a-z]+@sha256:[0-9a-f]{64}$/);
    expect(POSTGRES_IMAGE).not.toContain("alpine");
    expect(compose).toContain(`image: ${POSTGRES_IMAGE}\n`);
  });

  it("uses the same initdb arguments everywhere", () => {
    expect(compose).toContain(`POSTGRES_INITDB_ARGS: ${POSTGRES_INITDB_ARGS}\n`);
    // image-smoke.sh takes both values from docker-compose.yml instead of repeating them.
    const smoke = read("../../../../tools/ci/image-smoke.sh");
    expect(smoke).toContain("POSTGRES_INITDB_ARGS:");
    expect(smoke).not.toMatch(/--auth-host|postgres:1\d/);
  });

  it("mounts the PostgreSQL 18 volume at /var/lib/postgresql, not .../data", () => {
    expect(compose).toContain("postgres-data:/var/lib/postgresql\n");
    expect(compose).not.toContain("/var/lib/postgresql/data");
  });
});
