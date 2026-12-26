import test from "node:test";
import assert from "node:assert/strict";
import {
  drawingPointFromClient,
  drawingPointToClient,
  panDrawingViewport,
  pinDragMoved,
  pinDragPoint,
  pinFollowsPointer,
  pointerLiftPlacesPin,
  resetDrawingViewport,
  tappedPinId,
  zoomDrawingViewport,
} from "../lib/drawings/viewport.mjs";
import {
  arrowHeadPoints,
  arrowLineEnd,
  cloudPath,
  markupAtPoint,
  polylinePoints,
  textBoxSize,
  toPagePoint,
} from "../lib/drawings/markup-geometry.mjs";

const bounds = { left: 80, top: 40, width: 800, height: 600 };

test("drawing coordinates survive zoom and pan without pin drift", () => {
  const point = { x: 0.37, y: 0.64 };
  const zoomed = zoomDrawingViewport(resetDrawingViewport(2), 2.5, { x: 400, y: 300 });
  const viewport = panDrawingViewport(zoomed, { x: -77, y: 38 });
  const client = drawingPointToClient(point, bounds, viewport);
  const restored = drawingPointFromClient(client, bounds, viewport);
  assert.ok(Math.abs(restored.x - point.x) < 1e-10);
  assert.ok(Math.abs(restored.y - point.y) < 1e-10);
  assert.equal(viewport.page, 2);
});

test("drawing coordinates and scale are clamped", () => {
  const viewport = zoomDrawingViewport(resetDrawingViewport(), 100, { x: 0, y: 0 });
  assert.equal(viewport.scale, 6);
  assert.deepEqual(drawingPointFromClient({ x: -200, y: 9999 }, bounds, viewport), { x: 0, y: 1 });
});

test("a tap in pin mode places a pin, and panning or pinching never does", () => {
  const tap = { moved: false, multiTouch: false };
  assert.equal(pointerLiftPlacesPin({ tool: "pin", activePointerCount: 1, gesture: tap }), true);
  // The last finger of a pinch-zoom comes up alone and has not travelled itself; without
  // the pinch flag that lift used to drop a pin nobody asked for.
  assert.equal(pointerLiftPlacesPin({ tool: "pin", activePointerCount: 1, gesture: { moved: false, multiTouch: true } }), false);
  assert.equal(pointerLiftPlacesPin({ tool: "pin", activePointerCount: 1, gesture: { moved: true, multiTouch: false } }), false);
  assert.equal(pointerLiftPlacesPin({ tool: "pin", activePointerCount: 2, gesture: tap }), false);
  assert.equal(pointerLiftPlacesPin({ tool: "pan", activePointerCount: 1, gesture: tap }), false);
  assert.equal(pointerLiftPlacesPin({ tool: "pin", activePointerCount: 1, gesture: null }), false);
});

test("a finger on a pin moves the drawing, unless that pin was set to move", () => {
  assert.equal(pinFollowsPointer({ pointerType: "touch", pinId: "a", movingPinId: "" }), false);
  assert.equal(pinFollowsPointer({ pointerType: "pen", pinId: "a", movingPinId: "b" }), false, "another pin was set to move");
  assert.equal(pinFollowsPointer({ pointerType: "touch", pinId: "a", movingPinId: "a" }), true);
  assert.equal(pinFollowsPointer({ pointerType: "mouse", pinId: "a", movingPinId: "" }), true);
});

test("a tap on a pin opens it and never places a second one; panning or pinching from it does neither", () => {
  const tap = { moved: false, multiTouch: false, pinId: "a" };
  assert.equal(tappedPinId({ activePointerCount: 1, gesture: tap }), "a");
  assert.equal(pointerLiftPlacesPin({ tool: "pin", activePointerCount: 1, gesture: tap }), false);
  assert.equal(tappedPinId({ activePointerCount: 1, gesture: { ...tap, moved: true } }), "");
  assert.equal(tappedPinId({ activePointerCount: 1, gesture: { ...tap, multiTouch: true } }), "");
  assert.equal(tappedPinId({ activePointerCount: 2, gesture: tap }), "");
  assert.equal(tappedPinId({ activePointerCount: 1, gesture: { ...tap, pinId: "" } }), "");
  assert.equal(tappedPinId({ activePointerCount: 1, gesture: null }), "");
});

test("only a pin that actually travelled is written back", () => {
  const at = { xRatio: 0.4, yRatio: 0.7 };
  assert.equal(pinDragMoved(at, { ...at }), false);
  assert.equal(pinDragMoved(at, { xRatio: 0.4000001, yRatio: 0.7 }), false);
  assert.equal(pinDragMoved(at, { xRatio: 0.52, yRatio: 0.7 }), true);
  assert.equal(pinDragMoved(at, { xRatio: 0.4, yRatio: 0.61 }), true);
});

test("a pin that is tapped stays, and a dragged pin keeps its distance to the finger", () => {
  const at = { xRatio: 0.4, yRatio: 0.7 };
  const start = { x: 210, y: 330 };
  const bounds = { width: 500, height: 400 };
  assert.deepEqual(pinDragPoint(at, start, { x: 212, y: 333 }, bounds, 1), at);
  const moved = pinDragPoint(at, start, { x: 310, y: 330 }, bounds, 2);
  assert.ok(Math.abs(moved.xRatio - 0.5) < 1e-9 && moved.yRatio === 0.7);
  assert.equal(pinDragPoint(at, start, { x: 5000, y: 330 }, bounds, 1).xRatio, 1);
});

test("markup shapes are built in the page's own pixels, without stretching", () => {
  const size = { width: 800, height: 600 };
  assert.deepEqual(toPagePoint({ x: 0.5, y: 0.25 }, size), { x: 400, y: 150 });
  assert.equal(polylinePoints([{ x: 0, y: 0 }, { x: 1, y: 1 }], size), "0,0 800,600");
});

test("an arrowhead is a triangle at the tip, sized from its own stroke", () => {
  const head = arrowHeadPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, 3);
  const [tip, left, right] = head.split(" ").map((pair) => pair.split(",").map(Number));
  assert.deepEqual(tip, [100, 0]);
  // The two wings sit behind the tip, mirrored across the line.
  assert.ok(left[0] < 100 && right[0] < 100);
  assert.ok(Math.abs(left[1] + right[1]) < 1e-9);
  assert.ok(Math.abs(left[1]) > 1);

  // A thicker stroke gets a bigger head, but it is clamped so it stays an arrowhead.
  const thin = arrowHeadPoints({ x: 0, y: 0 }, { x: 300, y: 0 }, 2).split(" ")[1].split(",").map(Number);
  const thick = arrowHeadPoints({ x: 0, y: 0 }, { x: 300, y: 0 }, 8).split(" ")[1].split(",").map(Number);
  assert.ok(thick[0] < thin[0]);
  assert.ok(300 - thick[0] <= 28);

  // A head never grows longer than the line it belongs to.
  const shortLine = arrowHeadPoints({ x: 0, y: 0 }, { x: 6, y: 0 }, 8).split(" ")[1].split(",").map(Number);
  assert.ok(shortLine[0] >= 0);

  // The line stops short of the tip so the head is not drawn over its own line.
  const stop = arrowLineEnd({ x: 0, y: 0 }, { x: 100, y: 0 }, 3);
  assert.ok(stop.x < 100 && stop.x > 80);
  assert.deepEqual(arrowLineEnd({ x: 5, y: 5 }, { x: 5, y: 5 }, 3), { x: 5, y: 5 });
});

test("a revision cloud is a scalloped arc path, not a dashed line", () => {
  const path = cloudPath([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 80 }]);
  assert.match(path, /^M 0 0/);
  // Arcs, one per scallop, and enough of them to read as a cloud.
  assert.ok((path.match(/ A /g) ?? []).length >= 6);
  assert.equal(cloudPath([{ x: 1, y: 1 }]), "");
  assert.equal(cloudPath([]), "");
});

test("a text note gets a box that fits its words", () => {
  const small = textBoxSize("Ok");
  const large = textBoxSize("A much longer drawing note that runs on");
  assert.ok(large.width > small.width);
  assert.ok(large.width <= 420);
  assert.ok(small.width >= 60);
  assert.equal(small.height, large.height);
});

test("the eraser picks the markup under the tap and nothing on empty drawing", () => {
  const size = { width: 1000, height: 800 };
  const arrow = { id: "arrow", markup_type: "arrow", geometry: { start: { x: 0.1, y: 0.1 }, end: { x: 0.5, y: 0.1 } } };
  const cloud = { id: "cloud", markup_type: "cloud", geometry: { points: [{ x: 0.6, y: 0.6 }, { x: 0.8, y: 0.6 }, { x: 0.8, y: 0.8 }] } };
  const note = { id: "note", markup_type: "text", text_content: "Check", geometry: { position: { x: 0.2, y: 0.5 } } };
  const markups = [arrow, cloud, note];
  assert.equal(markupAtPoint(markups, { x: 0.3, y: 0.105 }, size)?.id, "arrow");
  // Inside the cloud but away from every side is empty drawing.
  assert.equal(markupAtPoint(markups, { x: 0.74, y: 0.64 }, size), null);
  // The closing side of the cloud, from the last point back to the first.
  assert.equal(markupAtPoint(markups, { x: 0.7, y: 0.7 }, size, 5)?.id, "cloud");
  assert.equal(markupAtPoint(markups, { x: 0.8, y: 0.7 }, size)?.id, "cloud");
  assert.equal(markupAtPoint(markups, { x: 0.21, y: 0.49 }, size)?.id, "note");
  assert.equal(markupAtPoint([], { x: 0.5, y: 0.5 }, size), null);
});
