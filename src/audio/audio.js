const SOUND_CUES = Object.freeze({
  plant: { notes: [440, 660], type: "triangle", volume: 0.035, duration: 0.12 },
  irrigate: { notes: [330, 440, 554], type: "sine", volume: 0.03, duration: 0.16 },
  remove: { notes: [294, 220], type: "sine", volume: 0.025, duration: 0.12 },
  harvest: { notes: [659, 784, 988], type: "triangle", volume: 0.04, duration: 0.18 },
  grow: { notes: [587], type: "sine", volume: 0.018, duration: 0.1 },
  mature: { notes: [659, 784, 988], type: "sine", volume: 0.035, duration: 0.2 },
  warning: { notes: [440, 330], type: "triangle", volume: 0.025, duration: 0.16 },
  win: { notes: [523, 659, 784, 1047], type: "triangle", volume: 0.04, duration: 0.25 },
  loss: { notes: [392, 330, 262], type: "sine", volume: 0.03, duration: 0.2 },
  error: { notes: [180], type: "sine", volume: 0.025, duration: 0.14 },
  confirm: { notes: [620], type: "sine", volume: 0.025, duration: 0.12 },
  pause: { notes: [330], type: "sine", volume: 0.02, duration: 0.12 },
  resume: { notes: [500], type: "sine", volume: 0.02, duration: 0.12 },
  select: { notes: [560], type: "sine", volume: 0.018, duration: 0.09 },
});

let audioContext = null;
let enabled = false;
const activeVolumes = new Set();

export function isSoundAvailable() {
  return typeof window !== "undefined"
    && Boolean(window.AudioContext || window.webkitAudioContext);
}

export async function setSoundEnabled(nextEnabled) {
  if (!nextEnabled) {
    enabled = false;
    for (const volume of activeVolumes) {
      volume.gain.cancelScheduledValues(audioContext.currentTime);
      volume.gain.setValueAtTime(0, audioContext.currentTime);
    }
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
  const cue = SOUND_CUES[name];
  if (cue === undefined) {
    throw new RangeError(`Unknown sound effect: ${name}`);
  }

  const startTime = audioContext.currentTime;
  const noteGap = Math.min(0.055, cue.duration / Math.max(cue.notes.length, 2));
  cue.notes.forEach((frequency, index) => {
    const noteStart = startTime + index * noteGap;
    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    oscillator.type = cue.type;
    oscillator.frequency.setValueAtTime(frequency, noteStart);
    volume.gain.setValueAtTime(0.0001, noteStart);
    volume.gain.exponentialRampToValueAtTime(cue.volume, noteStart + 0.012);
    volume.gain.exponentialRampToValueAtTime(
      0.0001,
      noteStart + cue.duration,
    );
    oscillator.connect(volume);
    volume.connect(audioContext.destination);
    activeVolumes.add(volume);
    oscillator.addEventListener("ended", () => activeVolumes.delete(volume), {
      once: true,
    });
    oscillator.start(noteStart);
    oscillator.stop(noteStart + cue.duration + 0.01);
  });
}
