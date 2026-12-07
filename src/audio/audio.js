const SOUND_FREQUENCIES = Object.freeze({
  plant: 520,
  irrigate: 390,
  remove: 250,
  harvest: 740,
  error: 180,
  confirm: 620,
  pause: 330,
  resume: 500,
  select: 560,
});

let audioContext = null;
let enabled = false;

export function isSoundAvailable() {
  return typeof window !== "undefined"
    && Boolean(window.AudioContext || window.webkitAudioContext);
}

export async function setSoundEnabled(nextEnabled) {
  if (!nextEnabled) {
    enabled = false;
    return enabled;
  }
  if (!isSoundAvailable()) {
    throw new Error("Audio is not supported by this browser.");
  }

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (audioContext === null) {
    audioContext = new AudioContextConstructor();
  }
  if (audioContext.state === "suspended") {
    await audioContext.resume();
  }
  enabled = true;
  return enabled;
}

export function playSound(name) {
  if (!enabled) {
    return;
  }
  const frequency = SOUND_FREQUENCIES[name];
  if (frequency === undefined) {
    throw new RangeError(`Unknown sound effect: ${name}`);
  }

  const startTime = audioContext.currentTime;
  const oscillator = audioContext.createOscillator();
  const volume = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(frequency, startTime);
  volume.gain.setValueAtTime(0.0001, startTime);
  volume.gain.exponentialRampToValueAtTime(0.055, startTime + 0.015);
  volume.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.14);
  oscillator.connect(volume);
  volume.connect(audioContext.destination);
  oscillator.start(startTime);
  oscillator.stop(startTime + 0.15);
}
