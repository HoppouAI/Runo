export type Step = { name: string; options?: unknown; values: Record<string, number> };
export type StepRunner = (steps: Step[], audio: AudioBuffer) => Promise<AudioBuffer>;

let runner: StepRunner | null = null;
export const stepRunner = () => runner;
export const setStepRunner = (next: StepRunner) => {
  runner = next;
};

export class StandIn {
  private next: StandIn | null = null;
  readonly values: Record<string, number> = {};

  constructor(readonly name: string) {}

  readonly parameters = {
    get: (name: string) => {
      const { values } = this;
      return {
        minValue: -Infinity,
        maxValue: Infinity,
        set value(v: number) {
          values[name] = v;
        },
      };
    },
  };

  connect(node: StandIn) {
    if (!(node instanceof StandIn)) throw new TypeError("not a stand in");
    this.next = node;
    return node;
  }

  steps(): Step[] {
    return [{ name: this.name, values: this.values }, ...(this.next?.steps() ?? [])];
  }
}

export class StandInContext {
  readonly sampleRate = 48000;
}
