// Playback of the sounds, docs/UI.md §8. Every file is fetched and decoded
// once into a Web Audio buffer at startup; each play is then a new buffer
// source, without latency, and sounds may overlap. Nothing plays while the
// `soundEnabled` setting is off.
import { liveQuery } from "dexie";
import { settingsRepo } from "../db/settingsRepo.ts";
import type { SoundId } from "./moveSound.ts";
import { DEFAULT_SOUND_ENABLED } from "./soundSettings.ts";

/** File of each sound in public/sounds/ (sources in its LICENSE.md). */
export const SOUND_FILES: Readonly<Record<SoundId, string>> = {
  move: "move.ogg",
  capture: "capture.ogg",
  check: "check.ogg",
  castle: "castle.ogg",
  promotion: "promotion.ogg",
  gameStart: "game-start.ogg",
  gameEnd: "game-end.ogg",
  refused: "refused.ogg",
};

let context: AudioContext | null = null;
const buffers = new Map<SoundId, AudioBuffer>();
/** Off until the setting is read, so that nothing plays against it. */
let enabled = false;

async function load(ctx: AudioContext, id: SoundId): Promise<void> {
  const response = await fetch(
    `${import.meta.env.BASE_URL}sounds/${SOUND_FILES[id]}`,
  );
  if (!response.ok) {
    throw new Error(`Sound ${id}: HTTP ${response.status}`);
  }
  buffers.set(id, await ctx.decodeAudioData(await response.arrayBuffer()));
}

/**
 * Preloads the sounds and follows the setting. Called once at startup; a
 * sound that fails to load stays silent.
 */
export function startSounds(): void {
  if (context !== null || typeof AudioContext === "undefined") {
    return;
  }
  const ctx = new AudioContext();
  context = ctx;
  liveQuery(() => settingsRepo.get("soundEnabled")).subscribe({
    next: (value) => {
      enabled = value ?? DEFAULT_SOUND_ENABLED;
    },
    error: () => undefined,
  });
  for (const id of Object.keys(SOUND_FILES) as SoundId[]) {
    load(ctx, id).catch(() => undefined);
  }
  // Browsers keep an audio context suspended until a user gesture.
  const resume = () => {
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => undefined);
    }
  };
  window.addEventListener("pointerdown", resume, { capture: true });
  window.addEventListener("keydown", resume, { capture: true });
}

/** Plays a sound, unless sounds are off or it is not loaded. */
export function playSound(id: SoundId): void {
  const buffer = buffers.get(id);
  if (!enabled || context === null || buffer === undefined) {
    return;
  }
  if (context.state === "suspended") {
    context.resume().catch(() => undefined);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}
