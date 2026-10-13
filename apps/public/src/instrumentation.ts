import type { Instrumentation } from "next";

// `process.env.NEXT_RUNTIME` must stay in dot form: Next.js replaces it at build time and drops the Node.js-only
// branch from the Edge bundle.

/** Runs once per server start: validates configuration (fail fast) and starts telemetry when configured. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNode } = await import("./instrumentation-node.ts");
    await registerNode();
  }
}

/** Unexpected server errors: route pattern and error type only, never the URL or message (may hold PII). */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getLogger } = await import("./server/config.ts");
    getLogger().error("request.failed", {
      error,
      method: request.method,
      routePath: context.routePath,
      routeType: context.routeType,
    });
  }
};
