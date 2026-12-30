import assert from "node:assert/strict";
import { test } from "node:test";

import { niceTicks, placePoints } from "./chart.ts";

const cases: [number[], number[]][] = [
  [
    [120, 702],
    [0, 200, 400, 600, 800],
  ],
  [
    [0, 9_500],
    [0, 5_000, 10_000],
  ],
  [
    [0.1, 0.3],
    [0.1, 0.2, 0.3],
  ],
  [
    [-40, 60],
    [-50, 0, 50, 100],
  ],
];

test("the scale has a few round steps", () => {
  for (const [values, ticks] of cases) assert.deepEqual(niceTicks(values), ticks);
});

test("every value fits on its scale", () => {
  const values = [[5], [7, 7, 7], [0, 0], [-3, -3], [1, 1e9], [0.001, 0.002], [99, 101], [-1e6, 1e6]];
  for (const some of values) {
    const ticks = niceTicks(some);
    assert.ok(ticks.length >= 3 && ticks.length <= 6, `${some} has ${ticks.length} steps`);
    assert.ok(ticks[0]! <= Math.min(...some) && ticks.at(-1)! >= Math.max(...some), String(some));
  }
});

test("points are placed by date, not by their number", () => {
  const points = [
    { day: "2027-01-01", value: 0 },
    { day: "2027-01-02", value: 50 },
    { day: "2027-01-11", value: 100 },
  ];
  assert.deepEqual(placePoints(points, [0, 50, 100]), [
    { x: 0, y: 0 },
    { x: 0.1, y: 0.5 },
    { x: 1, y: 1 },
  ]);
});
