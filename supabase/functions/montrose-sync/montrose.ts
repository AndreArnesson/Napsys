import { Client } from "npm:@modelcontextprotocol/sdk@1.26.0/client/index.js";
import { StreamableHTTPClientTransport } from "npm:@modelcontextprotocol/sdk@1.26.0/client/streamableHttp.js";
import { z } from "npm:zod@3.25.76";
import { aggregate } from "./holdings.ts";

const endpoint = "https://mcp.montrose.io";
const encoder = new TextEncoder();
const base64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const urlSafe = (bytes: Uint8Array) => base64(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const bytes = (encoded: string) => Uint8Array.from(atob(encoded), c => c.charCodeAt(0));

export class Renew extends Error {}

async function key() {
  return crypto.subtle.importKey("raw", bytes(Deno.env.get("MONTROSE_KEY")!), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(data: unknown, context: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const algorithm = { name: "AES-GCM", iv, additionalData: encoder.encode(context) };
  const encrypted = await crypto.subtle.encrypt(algorithm, await key(), encoder.encode(JSON.stringify(data)));
  return base64(iv) + "." + base64(new Uint8Array(encrypted));
}

export async function open(value: string, context: string) {
  const [iv, encrypted] = value.split(".");
  const algorithm = { name: "AES-GCM", iv: bytes(iv), additionalData: encoder.encode(context) };
  const data = await crypto.subtle.decrypt(algorithm, await key(), bytes(encrypted));
  return JSON.parse(new TextDecoder().decode(data));
}

export async function register(origin: string, state: string) {
  const url = new URL(origin);
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.origin !== origin || (!local && !["https://napsys.arnit.se", "https://napsys.netlify.app"].includes(origin))) {
    throw Error("Invalid origin");
  }
  const redirect = origin + "/portfolio?view=portfolios";
  const response = await fetch(endpoint + "/register", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      client_name: "Napsys", redirect_uris: [redirect], grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"], token_endpoint_auth_method: "client_secret_post", scope: "mcp",
    }),
  });
  if (!response.ok) throw Error("Registration failed");
  const { client_id, client_secret } = await response.json();
  if (!client_id || !client_secret) throw Error("Missing client details");
  const verifier = urlSafe(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = urlSafe(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  const auth = new URL(endpoint + "/authorize");
  auth.search = new URLSearchParams({
    response_type: "code", client_id, scope: "mcp", redirect_uri: redirect, state,
    code_challenge_method: "S256", code_challenge: challenge,
  }).toString();
  return { url: auth.href, pending: { client_id, client_secret, redirect, verifier } };
}

export async function exchange(client: { client_id: string; client_secret: string; refresh_token?: string }, grant: Record<string, string>) {
  const { client_id, client_secret } = client;
  const response = await fetch(endpoint + "/token", {
    method: "POST", body: new URLSearchParams({ client_id, client_secret, ...grant }),
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 400 || response.status === 401) throw new Renew();
  if (!response.ok) throw Error("Token request failed");
  const data = await response.json();
  const refresh_token = data.refresh_token || client.refresh_token;
  if (!data.access_token || !refresh_token) throw new Renew();
  return { client_id, client_secret, refresh_token, access_token: data.access_token,
    expires: Date.now() + Number(data.expires_in || 300) * 1000 };
}

// Montrose can send a top-level array, while the default MCP schema expects an object.
const brokerResult = z.object({
  isError: z.boolean().optional(),
  structuredContent: z.unknown().optional(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })).default([]),
});

export async function fetchHoldings(token: string) {
  const client = new Client({ name: "Napsys", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    requestInit: { headers: { Authorization: "Bearer " + token }, redirect: "error" },
  });
  async function read(name: "get_user_accounts" | "get_holdings") {
    const result = await client.request({ method: "tools/call", params: { name, arguments: {} } }, brokerResult, { timeout: 20000 });
    if (result.isError) throw Error("Montrose request failed");
    const payload = result.structuredContent;
    if (Array.isArray(payload)) return payload;
    const wrapped = payload as { result?: unknown } | undefined;
    const rows = wrapped?.result ?? JSON.parse(result.content.find(item => item.type === "text")?.text ?? "null");
    if (!Array.isArray(rows)) throw Error("Unexpected response");
    return rows;
  }
  try {
    await client.connect(transport, { timeout: 12000 });
    const accounts = await read("get_user_accounts");
    return aggregate(accounts, await read("get_holdings"));
  } finally {
    await client.close().catch(() => {});
  }
}
