import { test } from "node:test";
import assert from "node:assert/strict";
import { pairLive } from "./live.ts";

test("pairs icloudpd and Photos-export Live Photos", () => {
  const pairs = pairLive([
    { id: 1, path: "A/2020/01/IMG_0001.HEIC", kind: "photo" },
    { id: 2, path: "A/2020/01/IMG_0001_HEVC.MOV", kind: "video" },
    { id: 3, path: "A/2020/01/IMG_0002.JPG", kind: "photo" },
    { id: 4, path: "A/2020/01/img_0002.mov", kind: "video" },
  ]);
  assert.deepEqual([...pairs], [[2, 1], [4, 3]]);
});

test("leaves plain videos and other folders alone", () => {
  const pairs = pairLive([
    { id: 1, path: "A/2020/01/IMG_0001.HEIC", kind: "photo" },
    { id: 2, path: "A/2020/02/IMG_0001.MOV", kind: "video" },
    { id: 3, path: "A/2020/01/IMG_0003.MOV", kind: "video" },
  ]);
  assert.equal(pairs.size, 0);
});
