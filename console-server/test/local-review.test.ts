import { strict as assert } from "node:assert";
import { request } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { createReviewServer } from "../src/console-foundation/console-hub-server";

test("local review pins a copy, requires its own loopback origin and exposes no hub routes", async t => {
  const snapshot = { schema: "kontour.initiatives/1", observedAt: 10, refreshBy: 11,
    projects: [{ name: "Example", next: "Review", href: "https://example.org/", phase: "rehearsal", checks: [] }] };
  const server = createReviewServer(snapshot);
  snapshot.projects[0].name = "replacement";
  server.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  const response = await fetch(origin + "/review.json");
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).projects[0].name, "Example");
  for (const route of ["/records", "/stream", "/state", "/api/telemetry", "/mcp", "/review.json?other"])
    assert.equal((await fetch(origin + route)).status, 404);
  assert.equal((await fetch(origin + "/records", { method: "POST" })).status, 405);
  assert.equal((await fetch(origin + "/review.json", { headers: { origin: "https://example.org" } })).status, 403);
  const req = request(origin + "/review.json", { headers: { host: "example.org" } });
  req.end();
  const [res] = await once(req, "response");
  res.resume();
  assert.equal(res.statusCode, 403);
});

test("the packaged example runs through the snapshot parser and never accepts writes", async t => {
  const { createExampleReviewServer } = await import("../src/console-foundation/console-hub-server.js");
  const server = createExampleReviewServer();
  server.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port + "/review.json";
  const response = await fetch(url);
  assert.equal(response.headers.get("x-console-example"), "fictional");
  const snapshot = await response.json();
  assert.equal(snapshot.projects.length, 3);
  assert.equal(snapshot.refreshBy - snapshot.observedAt, 900_000);
  assert.equal((await fetch(url, { method: "POST" })).status, 405);
});
