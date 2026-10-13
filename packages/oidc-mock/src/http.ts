import type { IncomingMessage, ServerResponse } from "node:http";

/** Marker returned by every responder, so handlers can `return send(...)` without returning void expressions. */
export type Sent = true;

export function send(response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): Sent {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const type = typeof body === "string" ? "text/html; charset=utf-8" : "application/json";
  response.writeHead(status, { "content-type": type, "cache-control": "no-store", ...headers });
  response.end(text);
  return true;
}

export function oauthError(response: ServerResponse, status: number, error: string, description: string): Sent {
  return send(response, status, { error, error_description: description });
}

export async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}
