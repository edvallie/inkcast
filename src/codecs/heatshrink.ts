import { throwIfAborted, yieldToUi } from '../core/async';

export interface HeatshrinkParams {
  /** log2 of the window size. */
  window: number;
  /** log2 of the longest match. */
  lookahead: number;
}

interface EncodeOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

const MIN_MATCH = 3;
const YIELD_EVERY = 1 << 16;

/**
 * Heatshrink (LZSS) encoder for memory-constrained receivers.
 *
 * Output matches the reference C encoder: the window starts zero-filled, candidates are
 * scanned nearest-first, and the first strictly longest match wins.
 */
export async function heatshrinkEncode(
  data: Uint8Array,
  { window, lookahead }: HeatshrinkParams,
  { signal, onProgress }: EncodeOptions = {},
): Promise<Uint8Array> {
  const windowSize = 1 << window;
  const maxMatch = 1 << lookahead;
  const end = windowSize + data.length;
  const buf = new Uint8Array(end);
  buf.set(data, windowSize);

  // Worst case is all literals: 9 bits per byte.
  const out = new Uint8Array(Math.ceil((data.length * 9) / 8) + 1);
  let outAt = 0;
  let acc = 0;
  let accBits = 0;
  const put = (value: number, bits: number) => {
    acc = (acc << bits) | value;
    accBits += bits;
    while (accBits >= 8) {
      accBits -= 8;
      out[outAt++] = acc >> accBits;
    }
    acc &= (1 << accBits) - 1;
  };

  // Hash chains over 3-byte sequences; shorter matches are never emitted.
  const head = new Int32Array(1 << 16).fill(-1);
  const prev = new Int32Array(end).fill(-1);
  const hash = (p: number) => ((buf[p] << 8) ^ (buf[p + 1] << 4) ^ buf[p + 2]) & 0xffff;
  const insert = (p: number) => {
    if (p + 2 >= end) return;
    const h = hash(p);
    prev[p] = head[h];
    head[h] = p;
  };

  for (let p = 0; p < windowSize; p++) insert(p);

  let i = windowSize;
  let nextYield = i + YIELD_EVERY;
  while (i < end) {
    let bestLength = 0;
    let bestAt = 0;
    const limit = Math.min(maxMatch, end - i);
    if (limit >= MIN_MATCH) {
      const oldest = i - windowSize;
      for (let p = head[hash(i)]; p >= oldest; p = prev[p]) {
        // A longer match must also agree at the current best length.
        if (buf[p + bestLength] !== buf[i + bestLength]) continue;
        let n = 0;
        while (n < limit && buf[p + n] === buf[i + n]) n++;
        if (n > bestLength) {
          bestLength = n;
          bestAt = p;
          if (n === limit) break;
        }
      }
    }

    let advance = 1;
    if (bestLength >= MIN_MATCH) {
      put(0, 1);
      put(i - bestAt - 1, window);
      put(bestLength - 1, lookahead);
      advance = bestLength;
    } else {
      put(0x100 | buf[i], 9);
    }
    for (const stop = i + advance; i < stop; i++) insert(i);

    if (i >= nextYield) {
      nextYield = i + YIELD_EVERY;
      onProgress?.((i - windowSize) / data.length);
      await yieldToUi();
      throwIfAborted(signal);
    }
  }
  if (accBits) put(0, 8 - accBits);
  return out.slice(0, outAt);
}
