import assert from "node:assert/strict";
import test from "node:test";
import { countPerProject, typedWords, waitingTotal } from "../lib/offline/waiting-work.mjs";

test("records, photos and pins of every project count as waiting", () => {
  const waiting = countPerProject(["a"], ["a", "b"], ["b", "b"]);
  assert.deepEqual(waiting, [{ projectId: "a", count: 2 }, { projectId: "b", count: 3 }]);
  assert.equal(waitingTotal(waiting), 5);
  assert.equal(waitingTotal(countPerProject([], [], [])), 0);
});

test("the words of a refused record can be read back, without codes, ids, dates and signatures", () => {
  const input = {
    projectId: "0b0f4a52-7a86-4a7a-9d0c-3d1f2a5b6c7d", title: "Crack in wall", severity: "high", rootCause: "Settlement", immediateActions: ["Area closed", "Props placed"],
    signatureImage: "data:image/png;base64,AAAA AAAA", signedAt: "2026-12-24T10:00:00Z", escalationRequired: true, remarks: " ",
    details: { description: "Second storey", spec: { site_condition: "Wet floor near the stairs", weather: "rain", photos: [{ caption: "Seen from the door" }] } },
  };
  assert.deepEqual(typedWords(input, (en) => en, ["Crack in wall", "Second storey"]), [
    ["Root cause", "Settlement"],
    ["Immediate actions", "Area closed, Props placed"],
    ["Site condition", "Wet floor near the stairs"],
    ["Caption", "Seen from the door"],
  ]);
  assert.deepEqual(typedWords({ rootCause: "Zetting" }, (_en, nl) => nl), [["Oorzaak", "Zetting"]]);
});
