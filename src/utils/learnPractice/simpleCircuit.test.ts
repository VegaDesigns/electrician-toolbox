import assert from "node:assert/strict";
import test from "node:test";
import { getSimpleCircuitState, SIMPLE_CIRCUIT_BONUS, SIMPLE_CIRCUIT_STEPS, simpleCircuitCurrent } from "./simpleCircuit";

function step(id: string) {
  const found = SIMPLE_CIRCUIT_STEPS.find(item => item.id === id);
  assert.ok(found);
  return found;
}

test("a closed path carries 2 A; an open switch preserves source voltage but stops current", () => {
  const repair = step("complete-path");
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(repair, false, false)), 0);
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(repair, true, true)), 2);
  const open = getSimpleCircuitState(step("open-voltage"), true, true);
  assert.equal(open.voltage, 12);
  assert.equal(simpleCircuitCurrent(open), 0);
});

test("changing one quantity gives the correct physical comparison", () => {
  const resistance = step("change-resistance");
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(resistance, false, false)), 2);
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(resistance, true, true)), 1);
  const voltage = step("change-voltage");
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(voltage, false, false)), 1);
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(voltage, true, true)), 0.5);
});

test("independent calculations do not reveal an unknown before an answer", () => {
  for (const id of ["find-current", "transfer", "new-drawing", "equal-current"]) {
    const item = step(id);
    assert.equal(getSimpleCircuitState(item, false, false).hideCurrent, true, id);
    assert.equal(getSimpleCircuitState(item, true, true).hideCurrent, false, id);
  }
  const voltage = step("find-voltage");
  assert.equal(getSimpleCircuitState(voltage, false, false).hideVoltage, true);
  const revealed = getSimpleCircuitState(voltage, true, true);
  assert.equal(revealed.hideVoltage, false);
  assert.equal(revealed.voltage, 6);
  assert.equal(simpleCircuitCurrent(revealed), 0.6);
});

test("a relocated open switch still stops current; fresh values and bonus power are accurate", () => {
  const alternate = getSimpleCircuitState(step("new-drawing"), true, true);
  assert.equal(alternate.alternate, true);
  assert.equal(simpleCircuitCurrent(alternate), 0);
  assert.equal(simpleCircuitCurrent(getSimpleCircuitState(step("transfer"), true, true)), 3);
  const bonus = getSimpleCircuitState(SIMPLE_CIRCUIT_BONUS, true, true);
  assert.equal(bonus.revealReturn, true);
  assert.equal(bonus.voltage * simpleCircuitCurrent(bonus), 24);
});

test("each challenge has usable English and Spanish teaching and a valid answer", () => {
  const all = [...SIMPLE_CIRCUIT_STEPS, SIMPLE_CIRCUIT_BONUS];
  assert.equal(new Set(all.map(item => item.id)).size, all.length);
  for (const item of all) {
    assert.ok(item.correct >= 0 && item.correct < item.choices.length, item.id);
    for (const copy of [item.title, item.prompt, item.success, item.retry, item.detail, ...item.choices]) {
      assert.ok(copy.en.trim().length > 0 && copy.es.trim().length > 0, item.id);
    }
  }
});
