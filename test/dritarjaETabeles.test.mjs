import test from "node:test";
import assert from "node:assert/strict";
import { dritarjaERreshtave, pozitatERreshtave } from "../src/lib/dritarjaETabeles";

const rreshtat = Array.from({ length: 500 }, (_, nr) => ({ nr }));

test("dritarja e mbulon gjithmonë ekranin me rreshta me lartësi të ndryshme", () => {
  const matur = new Map(rreshtat.filter((r) => r.nr % 2).map((r) => [r.nr, 30 + (r.nr % 7) * 40]));
  const poz = pozitatERreshtave(rreshtat, matur, 52);
  for (let lart = 0; lart <= poz[500] - 600; lart += 137) {
    const { fillimi, fundi } = dritarjaERreshtave(poz, lart, 600, 0);
    assert.ok(poz[fillimi] <= lart && poz[fundi] >= lart + 600, `lart ${lart}`);
  }
});

test("skajet: lista bosh dhe lëvizja përtej fundit (lista u shkurtua)", () => {
  assert.deepEqual(dritarjaERreshtave(pozitatERreshtave([], new Map(), 52), 900, 600, 12), { fillimi: 0, fundi: 0 });
  assert.deepEqual(dritarjaERreshtave(pozitatERreshtave(rreshtat.slice(0, 5), new Map(), 52), 9000, 600, 12), { fillimi: 0, fundi: 5 });
});
