const minimumScale = 1;
const maximumScale = 6;

export function clampDrawingScale(scale) {
  return Math.min(maximumScale, Math.max(minimumScale, Number.isFinite(scale) ? scale : minimumScale));
}

export function drawingPointFromClient(clientPoint, bounds, viewport) {
  const scale = clampDrawingScale(viewport.scale);
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  return {
    x: Math.min(1, Math.max(0, (clientPoint.x - bounds.left - viewport.offset.x) / (width * scale))),
    y: Math.min(1, Math.max(0, (clientPoint.y - bounds.top - viewport.offset.y) / (height * scale))),
  };
}

export function drawingPointToClient(point, bounds, viewport) {
  const scale = clampDrawingScale(viewport.scale);
  return {
    x: bounds.left + viewport.offset.x + point.x * bounds.width * scale,
    y: bounds.top + viewport.offset.y + point.y * bounds.height * scale,
  };
}

export function panDrawingViewport(viewport, delta) {
  return {
    ...viewport,
    offset: { x: viewport.offset.x + delta.x, y: viewport.offset.y + delta.y },
  };
}

/** Zoom around the fingers/cursor, rather than around a distant page origin. */
export function zoomDrawingViewport(viewport, nextScale, focalPoint) {
  const scale = clampDrawingScale(nextScale);
  const ratio = scale / clampDrawingScale(viewport.scale);
  return {
    ...viewport,
    scale,
    offset: {
      x: focalPoint.x - (focalPoint.x - viewport.offset.x) * ratio,
      y: focalPoint.y - (focalPoint.y - viewport.offset.y) * ratio,
    },
  };
}

export function resetDrawingViewport(page = 1) {
  return { scale: 1, offset: { x: 0, y: 0 }, page };
}

/** How far a finger may travel and still count as a tap rather than a drag. */
export const tapSlopPixels = 4;

/**
 * Whether lifting a finger should place a pin. A pinch is two fingers, and the second one
 * comes up on its own: without this the last lift of a pinch-zoom looked exactly like a
 * tap and dropped a pin the supervisor never asked for. A tap on a pin opens that pin.
 */
export function pointerLiftPlacesPin({ tool, activePointerCount, gesture }) {
  if (tool !== "pin" || activePointerCount !== 1 || !gesture) return false;
  return !gesture.moved && !gesture.multiTouch && !gesture.pinId;
}

/** The pin a finger tapped, or "" when the finger moved the drawing, pinched it or did not start on a pin. */
export function tappedPinId({ activePointerCount, gesture }) {
  if (activePointerCount !== 1 || !gesture?.pinId || gesture.moved || gesture.multiTouch) return "";
  return gesture.pinId;
}

/**
 * Whether pressing a pin takes hold of it. A mouse points exactly, so it drags a pin directly. A finger that
 * lands on a pin nearly always wants to move the drawing: it only drags the pin for which "Move pin" is on.
 */
export function pinFollowsPointer({ pointerType, pinId, movingPinId }) {
  return pointerType === "mouse" || (Boolean(pinId) && pinId === movingPinId);
}

/**
 * Where a held pin is now. It follows the finger from the place it was grabbed, so it never
 * jumps under the fingertip, and within the tap distance it stays where it was.
 */
export function pinDragPoint(origin, start, current, bounds, scale) {
  const x = current.x - start.x;
  const y = current.y - start.y;
  if (Math.hypot(x, y) <= tapSlopPixels) return origin;
  return {
    xRatio: Math.min(1, Math.max(0, origin.xRatio + x / (Math.max(1, bounds.width) * scale))),
    yRatio: Math.min(1, Math.max(0, origin.yRatio + y / (Math.max(1, bounds.height) * scale))),
  };
}

/**
 * Whether a pin that was touched actually has to be written back. Selecting a pin is a tap
 * on it, and a tap used to save the position it already had: a request and a confirmation
 * toast for a move that never happened.
 */
export function pinDragMoved(from, to, slop = 1e-4) {
  if (!from || !to) return false;
  return Math.abs(from.xRatio - to.xRatio) > slop || Math.abs(from.yRatio - to.yRatio) > slop;
}
