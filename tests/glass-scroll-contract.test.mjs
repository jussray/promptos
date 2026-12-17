import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("glass scrolling layer covers public-face and subscriber with kill switches", async () => {
  const [css, face, sub, index, cinematic] = await Promise.all([
    read("styles/glass-scroll.css"),
    read("public-face.html"),
    read("subscriber.html"),
    read("index.html"),
    read("styles/cinematic-direction.css"),
  ]);
  assert.match(css, /backdrop-filter: blur\(18px\)/);
  assert.match(css, /html \{ scroll-behavior: smooth; \}/);
  assert.match(css, /@supports \(animation-timeline: view\(\)\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /prefers-reduced-transparency: reduce/);
  assert.match(face, /glass-scroll-inline/); assert.match(face, /backdrop-filter: blur\(18px\)/);
  assert.match(sub, /styles\/glass-scroll\.css/);
  // Main app already carried glass + smooth scroll; guard against regression.
  assert.match(cinematic, /backdrop-filter:blur\(24px\)/);
  assert.match(index, /scroll-behavior:smooth/);
});
