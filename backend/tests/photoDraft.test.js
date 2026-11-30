process.env.GEMINI_TRANSPORT = "fetch";
process.env.JWT_SECRET = "photo-draft-test-secret-not-for-production";
﻿process.env.GEMINI_API_KEY = "local-test-only";
const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");

test("photo upload returns validated review options and handles unavailable vision", async (t) => {
  const auth = require("../middleware/authMiddleware");
  t.mock.method(auth, "protect", (_req, _res, next) => next());
  const app = express();
  app.use("/api/ai", require("../routes/aiRoutes"));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const send = global.fetch;
  const bytes = Buffer.from("photo fixture");
  let options;
  t.mock.method(global, "fetch", async (url, init) => {
    assert.equal(url.hostname, "generativelanguage.googleapis.com");
    assert.equal(init.headers["x-goog-api-key"], "local-test-only");
    assert.equal(JSON.parse(init.body).contents[0].parts[1].inlineData.data, bytes.toString("base64"));
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ options }) }] } }] });
  });
  const endpoint = "http://127.0.0.1:" + server.address().port + "/api/ai/photo-draft";
  const road = { subcategory: "road_potholes", title: "Road damage", description: "A hole is visible in the road." };
  const water = { subcategory: "drainage_waterlogging", title: "Standing water", description: "Water covers the street." };
  for (const candidates of [[road], [road, water], [], [{ ...road, subcategory: "unknown" }]]) {
    options = candidates;
    const form = new FormData();
    form.append("image", new Blob([bytes], { type: "image/png" }), "issue.png");
    const response = await send(endpoint, { method: "POST", body: form });
    if (candidates[0]?.subcategory === "unknown") {
      assert.equal(response.status, 503);
    } else {
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).options, candidates.map(option => ({
        ...option, category: option.subcategory === "road_potholes" ? "road" : "drainage",
      })));
    }
  }
  assert.equal((await send(endpoint, { method: "POST", body: new FormData() })).status, 400);
});
