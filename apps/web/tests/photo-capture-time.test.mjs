import assert from "node:assert/strict";
import test from "node:test";
import { exifCaptureTime } from "../lib/images/exif-direction.mjs";

/** A minimal JPEG whose EXIF holds DateTimeOriginal (and optionally OffsetTimeOriginal), big-endian TIFF. */
function jpegWithExif(dateTime, offset) {
  const entries = [[0x9003, dateTime + "\0"]];
  if (offset) entries.push([0x9011, offset + "\0"]);
  const tiff = [];
  const u16 = (value) => tiff.push((value >> 8) & 255, value & 255);
  const u32 = (value) => { u16((value >>> 16) & 0xffff); u16(value & 0xffff); };
  // Header, IFD0 at 8 with one entry (ExifIFD pointer), next IFD 0.
  tiff.push(0x4d, 0x4d); u16(0x2a); u32(8);
  const exifIfdOffset = 8 + 2 + 12 + 4;
  u16(1); u16(0x8769); u16(4); u32(1); u32(exifIfdOffset); u32(0);
  // Exif IFD with the ASCII entries, values after it.
  let valueOffset = exifIfdOffset + 2 + entries.length * 12 + 4;
  const values = [];
  u16(entries.length);
  for (const [tag, text] of entries) {
    u16(tag); u16(2); u32(text.length);
    if (text.length <= 4) { for (let i = 0; i < 4; i += 1) tiff.push(i < text.length ? text.charCodeAt(i) : 0); }
    else { u32(valueOffset); values.push(text); valueOffset += text.length; }
  }
  u32(0);
  for (const text of values) for (const char of text) tiff.push(char.charCodeAt(0));
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const length = app1.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, (length >> 8) & 255, length & 255, ...app1, 0xff, 0xd9]);
}

const now = new Date("2026-11-27T12:00:00Z");

test("V5-01 Photos row 10: the EXIF capture time, in site time unless the camera states its offset", () => {
  assert.equal(exifCaptureTime(jpegWithExif("2026:11:23 09:41:00"), now), "2026-11-23T12:41:00.000Z");
  assert.equal(exifCaptureTime(jpegWithExif("2026:11:23 09:41:00", "+01:00"), now), "2026-11-23T08:41:00.000Z");
});

test("V5-01 Photos row 10: no usable EXIF time gives null, so the form uses now", () => {
  assert.equal(exifCaptureTime(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), now), null);
  assert.equal(exifCaptureTime(jpegWithExif("0000:00:00 00:00:00"), now), null);
  assert.equal(exifCaptureTime(jpegWithExif("1998:06:01 10:00:00"), now), null);
  assert.equal(exifCaptureTime(jpegWithExif("2027:01:05 10:00:00"), now), null);
  assert.equal(exifCaptureTime(new Uint8Array([1, 2, 3]), now), null);
});
