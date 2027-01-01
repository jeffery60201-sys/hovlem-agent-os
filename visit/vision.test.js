"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { compare, sample } = require("./vision.js");

const { reference, sample: clean, width, height } = sample("clean");
const check = photo => compare(reference, photo, width, height);

function patch(photo, x, y, w, h, color) {
  for (let j = y; j < y + h; j++) {
    for (let i = x; i < x + w; i++) photo.set(color, 4 * (j * width + i));
  }
}

test("known good sample compensates a small shift, exposure and noise", () => {
  assert.deepEqual(check(clean), {
    status: "clear", reason: "", dx: 2, dy: -1, boxes: [], changedRatio: 0
  });
  assert.equal(check(reference).status, "clear");
});

test("unlit star and scratch are distinct regions in sample coordinates", () => {
  const fixture = sample("defect");
  assert.deepEqual(fixture.reference, reference);
  const result = check(fixture.sample);
  assert.equal(result.status, "suspect");
  assert.deepEqual(result.boxes.map(box => box.kind), ["dark", "dark"]);
  const [star, scratch] = result.boxes;
  assert.ok(star.x <= 194 && star.x + star.w > 194 && star.y <= 143 && star.y + star.h > 143);
  assert.ok(scratch.y >= 155 && scratch.h >= 20);
  assert.equal(result.changedRatio, (star.area + scratch.area) / ((width - 2) * (height - 1)));
});

test("out-of-range viewpoint is rejected, without speculative defect boxes", () => {
  const result = check(sample("retake").sample);
  assert.equal(result.status, "retake");
  assert.equal(result.reason, "alignment");
  assert.deepEqual(result.boxes, []);
});

test("adjacent dark, light and chromatic changes receive appropriate labels", () => {
  const photo = reference.slice();
  patch(photo, 33, 45, 7, 8, [24, 24, 24]);
  patch(photo, 132, 115, 6, 9, [255, 255, 255]);
  patch(photo, 49, 45, 6, 5, [255, 255, 60]);
  const result = check(photo);
  assert.equal(result.status, "suspect");
  assert.deepEqual(result.boxes.map(box => box.kind), ["dark", "light", "color"]);
  assert.deepEqual(result.boxes[0], { x: 33, y: 45, w: 7, h: 8, kind: "dark", area: 56 });
});

test("tiny changes under twenty connected pixels are deliberately ignored", () => {
  const photo = reference.slice();
  patch(photo, 30, 50, 4, 4, [10, 10, 10]);
  patch(photo, 60, 50, 1, 1, [10, 10, 10]);
  assert.equal(check(photo).status, "clear");
  patch(photo, 30, 54, 4, 1, [10, 10, 10]);
  assert.equal(check(photo).boxes[0].area, 20);
});

test("transparent, overexposed and featureless photos cannot pass", () => {
  for (const value of [0, 255, 128]) {
    const photo = new Uint8ClampedArray(reference.length).fill(value);
    if (value === 128) for (let j = 3; j < photo.length; j += 4) photo[j] = 255;
    assert.equal(check(photo).reason, "quality");
    assert.equal(compare(photo, photo, width, height).status, "retake");
  }
});

test("unrelated detailed scene is rejected", () => {
  const photo = reference.slice();
  for (let y = 0; y < height; y += 16) {
    for (let x = (y % 32 ? 0 : 16); x < width; x += 32) {
      patch(photo, x, y, 16, 16, [135, 135, 135]);
    }
  }
  assert.equal(check(photo).status, "retake");
});

test("invalid geometry, lengths and unknown fixture mode fail explicitly", () => {
  assert.throws(() => check(clean.slice(4)), RangeError);
  assert.throws(() => compare(reference, clean, 0, height), RangeError);
  assert.throws(() => sample("unknown"), RangeError);
});
