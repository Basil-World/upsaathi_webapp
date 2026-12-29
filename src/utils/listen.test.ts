import { expect, test } from "vitest";
import { wasHeard } from "./listen";

test("finds the wanted word in any guess, but not inside another word", () => {
  expect(wasHeard("mango", ["tango", "Mango."])).toBe(true);
  expect(wasHeard("cat", ["my cat"])).toBe(true);
  expect(wasHeard("cat", ["catch"])).toBe(false);
  expect(wasHeard("two trees", ["2 trees"])).toBe(true);
  expect(wasHeard("more milk", ["milk"])).toBe(false);
  expect(wasHeard("pen", [])).toBe(false);
});
