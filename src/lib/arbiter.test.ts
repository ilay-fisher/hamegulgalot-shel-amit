/** Ported from surf_site src/motion/arbiter.test.ts. */
import { describe, expect, it } from "vitest";
import { pickLoudSlot, type LoudCandidate } from "./arbiter";

const c = (id: string, over: Partial<LoudCandidate> = {}): LoudCandidate => ({
  id,
  wantsToPlay: true,
  inView: true,
  distanceToViewportCentre: 100,
  userDriven: false,
  ...over,
});

describe("pickLoudSlot", () => {
  it("nobody wants to play: nobody is picked", () => {
    expect(pickLoudSlot([])).toBeNull();
    expect(pickLoudSlot([c("a", { wantsToPlay: false })])).toBeNull();
  });
  it("a lone candidate that wants and is in view plays", () => {
    expect(pickLoudSlot([c("a")])).toBe("a");
  });
  it("an off-screen candidate never plays, even alone", () => {
    expect(pickLoudSlot([c("a", { inView: false })])).toBeNull();
  });
  it("the one nearest the viewport centre wins", () => {
    const list = [c("hero", { distanceToViewportCentre: 420 }), c("routes", { distanceToViewportCentre: 90 })];
    expect(pickLoudSlot(list)).toBe("routes");
  });
  it("ties go to the first in the list", () => {
    expect(pickLoudSlot([c("a"), c("b")])).toBe("a");
  });
  it("candidates that do not want to play do not compete, however near", () => {
    const list = [c("a", { distanceToViewportCentre: 5, wantsToPlay: false }), c("b", { distanceToViewportCentre: 300 })];
    expect(pickLoudSlot(list)).toBe("b");
  });
  it("a running countdown (user driven, in view) beats a nearer self-playing moment", () => {
    const list = [
      c("routes", { distanceToViewportCentre: 10 }),
      c("ring", { userDriven: true, distanceToViewportCentre: 380 }),
    ];
    expect(pickLoudSlot(list)).toBe("ring");
  });
  it("a countdown that is off screen does not block the others", () => {
    const list = [c("routes"), c("ring", { userDriven: true, inView: false })];
    expect(pickLoudSlot(list)).toBe("routes");
  });
  it("the running candidate keeps the slot against a nearer newcomer", () => {
    const list = [
      c("hero", { distanceToViewportCentre: 500, running: true }),
      c("routes", { distanceToViewportCentre: 40 }),
    ];
    expect(pickLoudSlot(list)).toBe("hero");
  });
  it("the running candidate loses the slot once it is done or off screen", () => {
    expect(
      pickLoudSlot([c("hero", { running: true, wantsToPlay: false }), c("routes", { distanceToViewportCentre: 400 })]),
    ).toBe("routes");
    expect(pickLoudSlot([c("hero", { running: true, inView: false }), c("routes")])).toBe("routes");
  });
  it("waiting candidates get the slot when the countdown ends", () => {
    const waiting = [c("routes", { distanceToViewportCentre: 60 })];
    expect(pickLoudSlot([...waiting, c("ring", { userDriven: true })])).toBe("ring");
    expect(pickLoudSlot([...waiting, c("ring", { userDriven: true, wantsToPlay: false })])).toBe("routes");
  });
  it("two user-driven candidates: the nearer one", () => {
    expect(
      pickLoudSlot([
        c("a", { userDriven: true, distanceToViewportCentre: 300 }),
        c("b", { userDriven: true, distanceToViewportCentre: 100 }),
      ]),
    ).toBe("b");
  });
});
