import { AbortError } from './async';
import type { SendOptions, SendProgress } from './types';

export type TransferStatus =
  | { kind: 'idle' }
  | { kind: 'sending'; progress: SendProgress }
  | { kind: 'done' }
  | { kind: 'error'; message: string };

export type SendJob = (options: SendOptions) => Promise<void>;

/** Progress arrives with every packet; whole percents are all anyone can see. */
const wholePercent = (progress: SendProgress): SendProgress =>
  progress.fraction === undefined
    ? progress
    : { ...progress, fraction: Math.floor(progress.fraction * 100) / 100 };

/**
 * Runs one job at a time and reports how it is going. A job started while a cancelled one is still
 * disconnecting waits for it; a job started while another is running normally is ignored.
 */
export class Transfer {
  private active: { controller: AbortController; finished: Promise<void> } | null = null;

  constructor(private readonly onStatus: (status: TransferStatus) => void) {}

  start(job: SendJob): void {
    if (this.active && !this.active.controller.signal.aborted) return;
    const controller = new AbortController();
    const finished = this.run(job, controller.signal, this.active?.finished);
    this.active = { controller, finished };
  }

  cancel(): void {
    if (!this.active || this.active.controller.signal.aborted) return;
    this.active.controller.abort();
    this.onStatus({ kind: 'idle' });
  }

  private async run(job: SendJob, signal: AbortSignal, previous?: Promise<void>): Promise<void> {
    // Once cancelled, the status belongs to whatever comes next.
    const report = (status: TransferStatus) => {
      if (!signal.aborted) this.onStatus(status);
    };
    let last: SendProgress = { stage: 'preparing' };
    report({ kind: 'sending', progress: last });
    const onProgress = (update: SendProgress) => {
      const next = wholePercent(update);
      if (next.stage === last.stage && next.fraction === last.fraction) return;
      last = next;
      report({ kind: 'sending', progress: next });
    };

    let outcome: TransferStatus = { kind: 'done' };
    try {
      await previous;
      if (signal.aborted) throw new AbortError();
      await job({ signal, onProgress });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : String(reason);
      outcome = { kind: 'error', message };
    }
    if (this.active?.controller.signal === signal) this.active = null;
    report(outcome);
  }
}
