import { useState } from 'react';

import { Transfer, type TransferStatus } from '../core/transfer';
import type { Device, IndexedImage } from '../core/types';
import { driverFor } from '../drivers';

/** Sends pictures to a display, one at a time. */
export function useTransfer() {
  const [status, setStatus] = useState<TransferStatus>({ kind: 'idle' });
  const [transfer] = useState(() => new Transfer(setStatus));

  const send = (device: Device, image: IndexedImage) =>
    transfer.start((options) => driverFor(device).send(device, image, options));

  return { status, send, cancel: () => transfer.cancel() };
}
