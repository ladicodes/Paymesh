import assert from "node:assert/strict";
import { test } from "node:test";

import { createApp } from "../src/app";
import { OpenAICompatibleProvider } from "../src/providers/openai";
import { fakeChain, heldOn, issueKey, openSession, randomAddress, testDeps } from "./helpers";

const UPSTREAM_MESSAGE = "Provider disconnected";
const TEXT = { choices: [{ index: 0, delta: { content: "partial answer" }, finish_reason: null }] };

const failure = (error: unknown) => ({ error, choices: [{ index: 0, delta: { content: "" }, finish_reason: "error" }] });
const DISCONNECTED = failure({ code: 502, message: UPSTREAM_MESSAGE });

const sse = (...events: unknown[]) => [...events.map((event) => `data: ${JSON.stringify(event)}\n\n`), "data: [DONE]\n\n"].join("");

/** Sends one request through the relayer to an upstream that answers 200 with this SSE body. */
async function ask(upstream: string, stream: boolean) {
  const chain = fakeChain();
  const fetchImpl = (async () =>
    new Response(upstream, { status: 200, headers: { "Content-Type": "text/event-stream" } })) as unknown as typeof fetch;
  const provider = new OpenAICompatibleProvider({ baseUrl: "https://up.example/v1", apiKey: "k" }, fetchImpl);
  const deps = await testDeps({ chain, provider });
  const session = openSession(chain, randomAddress());
  const key = await issueKey(deps, session);

  const lines: string[] = [];
  const { log, error } = console;
  console.log = console.error = (...args: unknown[]) => void lines.push(args.join(" "));
  try {
    const response = await createApp(deps).request("/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "deepseek-v3", messages: [{ role: "user", content: "hi" }], stream }),
    });
    return { deps, session, response, text: await response.text(), logs: lines.join("\n") };
  } finally {
    console.log = log;
    console.error = error;
  }
}

type Asked = Awaited<ReturnType<typeof ask>>;

const framesOf = (text: string): any[] =>
  text
    .split("\n")
    .filter((line) => line.startsWith("data:") && !line.includes("[DONE]"))
    .map((line) => JSON.parse(line.slice(5)));

async function assertNotCharged({ deps, session, text, logs }: Asked) {
  assert.equal(await deps.store.getUsage(session.address), null, "no usage is recorded");
  assert.deepEqual(await deps.store.requestsFor(session.address, 10), [], "no request is recorded");
  const { usage } = await deps.store.account(session.address, deps.nowSecs());
  assert.equal(deps.ledger.pendingCharge(usage, await deps.chain.getModels([1])), 0n, "nothing is charged");
  assert.equal(await heldOn(deps, session), 0n, "the hold is released");
  assert.ok(!text.includes(UPSTREAM_MESSAGE), "the provider's message must not reach the client");
  assert.ok(!logs.includes(UPSTREAM_MESSAGE), "the provider's message must not be logged");
}

function assertHttpError({ response, text }: Asked) {
  assert.equal(response.status, 502);
  assert.equal(JSON.parse(text).error.code, "upstream_error");
  assert.equal(response.headers.get("X-Paymesh-Charge"), null);
}

function assertErrorEvent({ text }: Asked, delivered: string) {
  const frames = framesOf(text);
  assert.equal(frames.at(-1).error?.code, "upstream_error");
  assert.ok(text.trimEnd().endsWith("data: [DONE]"));
  assert.equal(frames.map((frame) => frame.choices?.[0]?.delta?.content ?? "").join(""), delivered);
  assert.ok(frames.every((frame) => !frame.choices?.[0]?.finish_reason), "a failed reply has no finish_reason");
}

for (const [when, events, delivered] of [
  ["before any text", [DISCONNECTED], ""],
  ["after partial text", [TEXT, DISCONNECTED], "partial answer"],
] as const) {
  test(`stream false: an error inside a 200 stream ${when} is an upstream error and is not billed`, async () => {
    const asked = await ask(sse(...events), false);
    await assertNotCharged(asked);
    assertHttpError(asked);
  });

  test(`stream true: an error inside a 200 stream ${when} is an upstream error and is not billed`, async () => {
    const asked = await ask(sse(...events), true);
    await assertNotCharged(asked);
    assertErrorEvent(asked, delivered);
  });
}

test("an error event that ends the stream without a newline is not billed", async () => {
  const asked = await ask(`data: ${JSON.stringify(TEXT)}\n\ndata: ${JSON.stringify(DISCONNECTED)}`, false);
  await assertNotCharged(asked);
  assertHttpError(asked);
});

test("only an integer code from 400 to 599 is reported as the upstream status", async () => {
  for (const [event, status] of [
    [failure({ code: 400, message: UPSTREAM_MESSAGE }), 400],
    [failure({ code: 599, message: UPSTREAM_MESSAGE }), 599],
    [failure({ code: 399, message: UPSTREAM_MESSAGE }), undefined],
    [failure({ code: 600, message: UPSTREAM_MESSAGE }), undefined],
    [failure({ code: 502.5, message: UPSTREAM_MESSAGE }), undefined],
    [failure({ code: "502", message: UPSTREAM_MESSAGE }), undefined],
    [failure(UPSTREAM_MESSAGE), undefined],
    // Each sign of failure is enough alone.
    [{ error: { code: 503, message: UPSTREAM_MESSAGE } }, 503],
    [{ choices: [{ index: 0, delta: {}, finish_reason: "error" }] }, undefined],
  ] as const) {
    const asked = await ask(sse(event), false);
    await assertNotCharged(asked);
    assertHttpError(asked);
    const logged = asked.logs.split("\n").map((line) => JSON.parse(line)).find((entry) => entry.event === "upstream_error");
    assert.equal(logged.status, status, JSON.stringify(event));
  }
});

test("a stream that finishes normally without usage is still billed on the estimate", async () => {
  const done = { error: null, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] };
  const { deps, session, response, text } = await ask(sse(TEXT, done), false);
  assert.equal(response.status, 200);
  assert.equal(JSON.parse(text).choices[0].finish_reason, "stop");
  const usage = (await deps.store.getUsage(session.address))!;
  assert.equal(usage.requests, 1);
  assert.equal(usage.completionTokens, 4n); // ceil(14 / 4)
  assert.equal(await heldOn(deps, session), 0n);
});
