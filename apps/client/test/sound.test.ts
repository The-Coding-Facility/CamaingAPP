import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { playSound, resetSoundForTests } from "../src/sound/sound.js";
import { useSettings } from "../src/state/settings.js";

/** A stand-in for the browser's AudioContext that counts started oscillators. */
function fakeAudio() {
  const started: number[] = [];
  class Param {
    value = 0;
    setValueAtTime() {}
    linearRampToValueAtTime() {}
    exponentialRampToValueAtTime() {}
  }
  class Node {
    connect() {
      return this;
    }
  }
  class Osc extends Node {
    type = "sine";
    frequency = new Param();
    start(at: number) {
      started.push(at);
    }
    stop() {}
  }
  class Gain extends Node {
    gain = new Param();
  }
  class Ctx {
    currentTime = 0;
    state = "running";
    destination = new Node();
    createOscillator() {
      return new Osc();
    }
    createGain() {
      return new Gain();
    }
    resume() {
      return Promise.resolve();
    }
  }
  vi.stubGlobal("AudioContext", Ctx);
  return started;
}

beforeEach(() => resetSoundForTests());
afterEach(() => vi.unstubAllGlobals());

describe("sound", () => {
  it("stays silent when sound is off", () => {
    const started = fakeAudio();
    useSettings.setState({ sound: false });
    playSound("dice");
    expect(started).toHaveLength(0);
  });

  it("rattles several notes for the dice", () => {
    const started = fakeAudio();
    useSettings.setState({ sound: true });
    playSound("dice");
    expect(started.length).toBeGreaterThanOrEqual(3);
  });

  it("does nothing without WebAudio", () => {
    vi.stubGlobal("AudioContext", undefined);
    useSettings.setState({ sound: true });
    expect(() => playSound("round")).not.toThrow();
  });

  it("sounds different per theme for a new round", () => {
    const started = fakeAudio();
    useSettings.setState({ sound: true });
    document.documentElement.dataset.theme = "fantasy";
    playSound("round");
    const fantasy = started.length;
    started.length = 0;
    document.documentElement.dataset.theme = "scifi";
    playSound("round");
    expect(fantasy).toBeGreaterThan(0);
    expect(started.length).toBeGreaterThan(0);
    expect(started.length).not.toBe(fantasy);
  });
});
