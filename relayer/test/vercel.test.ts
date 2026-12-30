import assert from "node:assert/strict";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";

import { loadConfig } from "../src/config";
import handler from "../src/vercel";

const SECRET = "do-not-repeat-this";

const listen = async (listener: RequestListener) => {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, port: (server.address() as AddressInfo).port };
};

const servers: Server[] = [];
/** Authorization headers seen by a stand-in for Turso, which refuses everything, so the relayer never starts. */
const asked: (string | undefined)[] = [];
let turso = "";
let relayer = "";
let keypair = "";
const original = { ...process.env };

before(async () => {
  const database = await listen((request, response) => {
    asked.push(request.headers.authorization);
    response.writeHead(400).end();
  });
  const api = await listen(handler);
  servers.push(database.server, api.server);
  turso = `libsql://127.0.0.1:${database.port}?tls=0`;
  relayer = `http://127.0.0.1:${api.port}`;
  const pair = (await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"])) as { publicKey: CryptoKey; privateKey: CryptoKey };
  const seed = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).slice(-32);
  keypair = JSON.stringify([...seed, ...new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey))]);
});

beforeEach(() => {
  asked.length = 0;
});

after(() => {
  process.env = original;
  for (const server of servers) {
    server.closeAllConnections();
    server.close();
  }
});

/** Sends one request to the function under these variables. */
async function start(env: NodeJS.ProcessEnv) {
  process.env = { ALLOW_MOCK_PROVIDER: "1", RELAYER_KEYPAIR: keypair, RPC_URL: "http://127.0.0.1:1", ...env };
  const logs: string[] = [];
  const { error } = console;
  console.error = (...args: unknown[]) => void logs.push(args.join(" "));
  try {
    const response = await fetch(`${relayer}/health`);
    const text = await response.text();
    assert.equal(response.status, 503);
    assert.equal(JSON.parse(text).error.code, "not_configured");
    assert.ok(!(text + logs.join("\n")).includes(SECRET), "a value was repeated");
    return JSON.parse(text).error.message as string;
  } finally {
    console.error = error;
  }
}

for (const [name, value] of [["empty", ""], ["spaces", "  "]] as const) {
  test(`a blank RPC_URL (${name}) means the cluster's default`, () => {
    const devnet = { CLUSTER: "devnet", ALLOW_MOCK_PROVIDER: "1" };
    assert.equal(loadConfig({ ...devnet, RPC_URL: value }).rpcUrl, loadConfig(devnet).rpcUrl);
  });
}

for (const leftover of ["relayer.db", "libsql://127.0.0.1:1?tls=0"]) {
  test(`on Vercel, TURSO_DATABASE_URL is used even if DB_PATH is ${leftover}`, async () => {
    await start({ DB_PATH: leftover, TURSO_DATABASE_URL: turso, TURSO_AUTH_TOKEN: SECRET });
    assert.ok(asked.length > 0, "the Turso database was not contacted");
    assert.ok(asked.every((header) => header === `Bearer ${SECRET}`));
  });
}

test("on Vercel, DB_PATH does not stand in for a missing TURSO_DATABASE_URL", async () => {
  const message = await start({ DB_PATH: turso, TURSO_AUTH_TOKEN: SECRET });
  assert.match(message, /TURSO_DATABASE_URL/);
  assert.equal(asked.length, 0);
});

test("on Vercel, exactly the missing Turso variables are named", async () => {
  const named = (message: string) => message.match(/TURSO_\w+/g);
  const address = `libsql://${SECRET}.turso.io`;
  assert.deepEqual(named(await start({ TURSO_AUTH_TOKEN: SECRET })), ["TURSO_DATABASE_URL"]);
  assert.deepEqual(named(await start({ TURSO_AUTH_TOKEN: SECRET, TURSO_DATABASE_URL: "  " })), ["TURSO_DATABASE_URL"]);
  assert.deepEqual(named(await start({ TURSO_DATABASE_URL: address })), ["TURSO_AUTH_TOKEN"]);
  assert.deepEqual(named(await start({ TURSO_DATABASE_URL: address, TURSO_AUTH_TOKEN: "" })), ["TURSO_AUTH_TOKEN"]);
  assert.deepEqual(named(await start({})), ["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN"]);
});

test("on Vercel, a TURSO_DATABASE_URL that is not a hosted database is refused without repeating it", async () => {
  assert.match(await start({ TURSO_DATABASE_URL: `${SECRET}.db`, TURSO_AUTH_TOKEN: SECRET }), /^TURSO_DATABASE_URL must be a libsql/);
});

test("the local server still prefers DB_PATH", () => {
  const env = { ALLOW_MOCK_PROVIDER: "1", TURSO_DATABASE_URL: "libsql://x.turso.io" };
  assert.equal(loadConfig({ ...env, DB_PATH: "mine.db" }).dbPath, "mine.db");
  assert.equal(loadConfig({ ...env, DB_PATH: "" }).dbPath, "libsql://x.turso.io");
});
