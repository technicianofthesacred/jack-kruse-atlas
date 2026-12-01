import test from "node:test";
import assert from "node:assert/strict";
import { GET, HEAD } from "../editions.js";

const request = (query = "") => new Request("http://localhost/api/editions" + query);
test("a pack summary resolves to the bibliography used by its reader", async () => {
  const result = await GET(request());
  assert.equal(result.status, 200);
  const { compiler, packs } = await result.json();
  assert.equal(compiler.name, "@mnstry/atelier");
  const vedas = packs.find(pack => pack.slug === "vedas");
  const detail = await (await GET(request("?pack=vedas"))).json();
  assert.equal(detail.pack.sources.length, vedas.sourceCount);
  assert.ok(detail.pack.sources.every(source => source.licence && typeof source.redistribute === "boolean"));
  assert.ok(detail.pack.sources.some(source => source.url));
});

test("unknown texts produce a missing resource and HEAD has no body", async () => {
  assert.equal((await GET(request("?pack=unknown-text"))).status, 404);
  const head = await HEAD(request("?pack=vedas"));
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});
