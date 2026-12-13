import type { Device } from './types';

export interface SendView {
  page: 'main' | 'settings' | 'devices' | 'send';
  /** Where the send page is sending, or null while the user picks. */
  target: Device | null;
}

export interface SendSituation {
  view: SendView;
  defaultDevice: Device | null;
  /** The picture is rendered and up to date. */
  ready: boolean;
  /** The last transfer ended in an error. */
  failed: boolean;
}

export type SendEvent =
  | { kind: 'send' | 'touch' | 'retry' | 'pickAnother' | 'close' }
  /** `fits` is whether the picture was rendered for this display's panel. */
  | { kind: 'pick'; device: Device; fits: boolean };

export interface SendDecision {
  view: SendView;
  /** Start sending to `view.target`, or cancel whatever is in progress. */
  transfer?: 'start' | 'cancel';
  newDefault?: Device;
}

const MAIN: SendView = { page: 'main', target: null };

function sendTo(target: Device): SendDecision {
  return { view: { page: 'send', target }, transfer: 'start' };
}

/** What should happen next, or null for nothing. */
export function decide(situation: SendSituation, event: SendEvent): SendDecision | null {
  const { view, defaultDevice, ready, failed } = situation;
  switch (event.kind) {
    case 'send':
      if (!ready) return null;
      return defaultDevice ? sendTo(defaultDevice) : { view: { page: 'send', target: null } };
    case 'retry':
      return ready && failed && view.target ? sendTo(view.target) : null;
    case 'touch':
      // At any other time the touch only needs to wake the display.
      if (view.page === 'main') return decide(situation, { kind: 'send' });
      if (view.page === 'send') return decide(situation, { kind: 'retry' });
      return null;
    case 'pick': {
      const { device, fits } = event;
      // The picture was made for another panel, so switch and let the user see it remade first.
      if (!fits) return { view: MAIN, newDefault: device };
      if (!ready) return null;
      return defaultDevice ? sendTo(device) : { ...sendTo(device), newDefault: device };
    }
    case 'pickAnother':
      return { view: { page: 'send', target: null }, transfer: 'cancel' };
    case 'close':
      return { view: MAIN, transfer: 'cancel' };
  }
}
