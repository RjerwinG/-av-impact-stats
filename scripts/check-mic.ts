import assert from "node:assert/strict";
import {
  FALLBACK_DEFAULT_MIC,
  FALLBACK_SYSTEM_MIC,
  classifyMicKind,
  cleanMicLabel,
  formatMicIndicator,
  micLabelsHidden,
  resolveActiveMic,
  shortenMicName,
  stopMediaTracks,
} from "../src/micDevice";

assert.equal(cleanMicLabel("Default - AirPods Pro"), "AirPods Pro");
assert.equal(cleanMicLabel("Communications – USB Headset"), "USB Headset");
assert.equal(cleanMicLabel("MacBook Pro Microphone (Built-in)"), "MacBook Pro Microphone");
assert.equal(cleanMicLabel("USB Audio Device (046d:0825)"), "USB Audio Device");
assert.equal(cleanMicLabel("  AirPods   Pro  "), "AirPods Pro");

assert.equal(classifyMicKind("AirPods Pro"), "headset");
assert.equal(classifyMicKind("Jabra Evolve Headset"), "headset");
assert.equal(classifyMicKind("MacBook Pro Microphone"), "builtin");
assert.equal(classifyMicKind("iPhone Microphone"), "builtin");
assert.equal(classifyMicKind("USB Audio Device"), "unknown");
assert.equal(classifyMicKind(""), "unknown");

assert.equal(shortenMicName("AirPods Pro"), "AirPods Pro");
assert.equal(shortenMicName("Studio Display Microphone Extra Long Name"), "Studio Display Microp…");
assert.equal(shortenMicName(""), FALLBACK_SYSTEM_MIC);

assert.equal(resolveActiveMic(null).name, FALLBACK_SYSTEM_MIC);
assert.equal(resolveActiveMic(undefined).fallback, true);
assert.equal(resolveActiveMic([]).name, FALLBACK_SYSTEM_MIC);
assert.equal(
  resolveActiveMic([{ kind: "audiooutput", label: "Speakers", deviceId: "out" }]).name,
  FALLBACK_SYSTEM_MIC
);

const chromeAirPods = resolveActiveMic([
  { kind: "audioinput", deviceId: "default", groupId: "ap", label: "Default - AirPods Pro" },
  { kind: "audioinput", deviceId: "communications", groupId: "ap", label: "Communications - AirPods Pro" },
  { kind: "audioinput", deviceId: "airpods", groupId: "ap", label: "AirPods Pro" },
  { kind: "audioinput", deviceId: "builtin", groupId: "mb", label: "MacBook Pro Microphone" },
]);
assert.equal(chromeAirPods.name, "AirPods Pro");
assert.equal(chromeAirPods.kind, "headset");
assert.equal(chromeAirPods.fallback, false);
assert.equal(formatMicIndicator(chromeAirPods), "Mic: AirPods Pro");

const defaultByGroup = resolveActiveMic([
  { kind: "audioinput", deviceId: "default", groupId: "hs", label: "" },
  { kind: "audioinput", deviceId: "wired", groupId: "hs", label: "USB Headset" },
  { kind: "audioinput", deviceId: "builtin", groupId: "pc", label: "Built-in Microphone" },
]);
assert.equal(defaultByGroup.name, "USB Headset");
assert.equal(defaultByGroup.kind, "headset");

const firstLabeled = resolveActiveMic([
  { kind: "audioinput", deviceId: "mic-a", label: "" },
  { kind: "audioinput", deviceId: "mic-b", label: "iPhone Microphone" },
]);
assert.equal(firstLabeled.name, "iPhone Microphone");
assert.equal(firstLabeled.kind, "builtin");

const hiddenDefault = resolveActiveMic([
  { kind: "audioinput", deviceId: "default", label: "" },
  { kind: "audioinput", deviceId: "mic-1", label: "" },
]);
assert.equal(hiddenDefault.name, FALLBACK_DEFAULT_MIC);
assert.equal(hiddenDefault.fallback, true);
assert.equal(formatMicIndicator(hiddenDefault), "Mic: Default Mic");

const hiddenNoDefault = resolveActiveMic([
  { kind: "audioinput", deviceId: "mic-1", label: "" },
  { kind: "audioinput", deviceId: "mic-2", label: "" },
]);
assert.equal(hiddenNoDefault.name, FALLBACK_SYSTEM_MIC);
assert.equal(formatMicIndicator(hiddenNoDefault), "Mic: System Mic");

const defaultWordOnly = resolveActiveMic([
  { kind: "audioinput", deviceId: "default", groupId: "g1", label: "Default" },
  { kind: "audioinput", deviceId: "real", groupId: "g1", label: "Pixel Buds" },
]);
assert.equal(defaultWordOnly.name, "Pixel Buds");

assert.equal(micLabelsHidden(null), true);
assert.equal(micLabelsHidden([{ kind: "audioinput", deviceId: "a", label: "" }]), true);
assert.equal(micLabelsHidden([{ kind: "audioinput", deviceId: "a", label: "AirPods" }]), false);

let stopped = 0;
stopMediaTracks({
  getTracks: () => [
    {
      stop: () => {
        stopped += 1;
      },
    },
    {
      stop: () => {
        stopped += 1;
      },
    },
  ],
});
assert.equal(stopped, 2);
stopMediaTracks(null);
stopMediaTracks({});

console.log("mic device checks passed");
