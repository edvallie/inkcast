export interface Result<Inputs, Output> {
  /** What this was made from; a mismatch with the current inputs means it is out of date. */
  inputs: Inputs;
  output: Output | null;
  error: string | null;
}

/**
 * Runs slow work for the newest inputs only. Each start replaces the one before, after a short pause
 * so that a burst of changes runs once.
 */
export class Latest<Inputs, Output> {
  private active: { timer: ReturnType<typeof setTimeout>; controller: AbortController } | null =
    null;

  constructor(
    private readonly work: (inputs: Inputs, signal: AbortSignal) => Promise<Output>,
    private readonly onResult: (result: Result<Inputs, Output>) => void,
    private readonly delayMs: number,
  ) {}

  start(inputs: Inputs): void {
    this.cancel();
    const controller = new AbortController();
    const finish = (output: Output | null, error: string | null) => {
      if (!controller.signal.aborted) this.onResult({ inputs, output, error });
    };
    const timer = setTimeout(() => {
      this.work(inputs, controller.signal).then(
        (output) => finish(output, null),
        (reason) => finish(null, reason instanceof Error ? reason.message : String(reason)),
      );
    }, this.delayMs);
    this.active = { timer, controller };
  }

  cancel(): void {
    if (!this.active) return;
    clearTimeout(this.active.timer);
    this.active.controller.abort();
    this.active = null;
  }
}

/** While `busy`, the output is from earlier inputs: fine to look at, but not to use. */
export function resultFor<Inputs, Output>(result: Result<Inputs, Output> | null, inputs: Inputs) {
  const busy = result?.inputs !== inputs;
  return { output: result?.output ?? null, busy, error: busy ? null : (result?.error ?? null) };
}
