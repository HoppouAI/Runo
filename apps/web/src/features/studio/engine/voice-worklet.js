const { block, slots } = globalThis.RunoParts;
const settle = 1 - Math.exp(-block / (0.018 * sampleRate));
const glide = 1 - Math.exp(-block / (0.01 * sampleRate));

class Shaper extends globalThis.RunoTune {
  static get parameterDescriptors() {
    return [
      { name: "drift", defaultValue: 1, minValue: 0, maxValue: 2, automationRate: "k-rate" },
      { name: "vibrato", defaultValue: 1, minValue: 0, maxValue: 2, automationRate: "k-rate" },
      { name: "formant", defaultValue: 0, minValue: -12, maxValue: 12, automationRate: "k-rate" },
      { name: "gain", defaultValue: 0, minValue: -24, maxValue: 12, automationRate: "k-rate" },
    ];
  }
  constructor() {
    super({ processorOptions: { algorithm: "natural", root: 0, notes: new Array(12).fill(true), knobs: { amount: 1, harmony: 0 }, voices: [{ gain: 1, formant: 0 }], extra: 0.08 } });
    this.bend = 0;
    this.drift = 1;
    this.vibrato = 1;
    this.throat = 0;
    this.started = false;
  }
  steer(time) {
    const at = Math.floor(time / block) & (slots - 1);
    const note = this.tracker.note(time);
    const [voice] = this.voices;
    const size = Math.pow(2, this.throat / 12);
    voice.formant = this.started ? voice.formant + (size - voice.formant) * glide : size;
    this.started = true;
    this.voiced[at] = note === null ? 0 : 1;
    if (note === null) {
      this.target = null;
      this.periods[at] = 0;
      this.ratios[0][at] = 1;
      return;
    }
    this.periods[at] = sampleRate / (440 * Math.pow(2, (note - 69) / 12));
    const onset = this.target === null;
    const slow = this.slow(time, note);
    this.target = this.choose(slow);
    const pull = (slow - this.target) * (this.drift - 1);
    this.bend = onset ? pull : this.bend + (pull - this.bend) * settle;
    this.ratios[0][at] = Math.pow(2, (this.bend + (note - slow) * (this.vibrato - 1)) / 12);
  }
  process(inputs, outputs, { drift, vibrato, formant, gain }) {
    this.drift = drift[0];
    this.vibrato = vibrato[0];
    this.throat = formant[0];
    this.voices[0].spec.gain = Math.pow(10, gain[0] / 20);
    return super.process(inputs, outputs);
  }
}

registerProcessor("runo-voice", Shaper);
