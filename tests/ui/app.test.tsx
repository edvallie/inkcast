import { describe, expect, test } from '@jest/globals';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import App from '../../App';
import { advertisement, driver, phone, WAKE_HINT } from './phone';

const kitchen = driver.match(advertisement('02:00:00:00:00:01', 'Kitchen'))!;
const hall = advertisement('02:00:00:00:00:02', 'Hall');

const button = (name: string) => screen.getByRole('button', { name });
const press = async (name: string | RegExp) =>
  fireEvent.press(await screen.findByRole('button', { name }));
const during = (event: () => void) =>
  act(async () => {
    event();
  });
const isSelected = (name: string) => button(name).props.accessibilityState.selected;

async function openApp({ display = true, picture = true } = {}) {
  if (display) await AsyncStorage.setItem('inkcast.device', JSON.stringify(kitchen));
  await render(<App />);
  await screen.findByText('Inkcast');
  if (!picture) return;
  await press('Choose a picture');
  // Enabled once the picture has been rendered.
  await screen.findByRole('button', { name: 'Send', disabled: false });
}

describe('main screen', () => {
  test('Send and a touch do nothing until there is a picture', async () => {
    await openApp({ picture: false });
    expect(screen.getByRole('button', { name: 'Send', disabled: true })).toBeTruthy();
    await during(() => phone.touch());
    expect(screen.queryByText('Send to Kitchen')).toBeNull();
    expect(phone.transfers).toHaveLength(0);
  });

  test('touching the display sends to the default one', async () => {
    await openApp();
    await during(() => phone.touch());
    expect(screen.getByText('Send to Kitchen')).toBeTruthy();
    expect(phone.transfers.map((transfer) => transfer.device)).toEqual([kitchen]);
  });
});

describe('send page', () => {
  test('shows how to wake the display, then progress, then success', async () => {
    await openApp();
    await press('Send');
    const [transfer] = phone.transfers;
    expect(transfer.image.pixels).toHaveLength(4 * 6);

    await during(() => transfer.options.onProgress?.({ stage: 'waking' }));
    expect(screen.getByText(WAKE_HINT)).toBeTruthy();
    expect(button('Use another display')).toBeTruthy();

    await during(() => transfer.options.onProgress?.({ stage: 'sending', fraction: 0.42 }));
    expect(screen.getByText('Sending 42%')).toBeTruthy();
    expect(screen.queryByText(WAKE_HINT)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Use another display' })).toBeNull();

    await during(() => transfer.succeed());
    expect(screen.getByText(/^Sent\./)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    await press('Done');
    expect(screen.queryByText('Send to Kitchen')).toBeNull();
  });

  test.each([
    ['Try again', () => press('Try again')],
    ['a touch', () => during(() => phone.touch())],
  ])('shows a failure, and %s sends again', async (_name, retry) => {
    await openApp();
    await press('Send');
    await during(() => phone.transfers[0].fail('The display disconnected'));
    expect(screen.getByText('The display disconnected')).toBeTruthy();

    await retry();
    expect(phone.transfers).toHaveLength(2);
    expect(phone.transfers[1].device).toEqual(kitchen);
    expect(screen.queryByText('The display disconnected')).toBeNull();
  });

  test.each(['Cancel', 'Back'])('%s stops the transfer and leaves', async (name) => {
    await openApp();
    await press('Send');
    expect(phone.transfers[0].options.signal?.aborted).toBe(false);
    await press(name);
    expect(phone.transfers[0].options.signal?.aborted).toBe(true);
    expect(screen.queryByText('Send to Kitchen')).toBeNull();
  });

  test('the first display picked is sent to and remembered', async () => {
    await openApp({ display: false });
    await press('Send');
    expect(phone.transfers).toHaveLength(0);
    await during(() => phone.hear?.(hall));
    await press(/Hall/);
    expect(screen.getByText('Send to Hall')).toBeTruthy();
    expect(phone.transfers[0].device.id).toBe(hall.id);
    expect(phone.hear).toBeNull();
    expect(await AsyncStorage.getItem('inkcast.device')).toContain(hall.id);
  });

  test('another display can be used without changing the default', async () => {
    await openApp();
    await press('Send');
    await press('Use another display');
    expect(phone.transfers[0].options.signal?.aborted).toBe(true);
    await during(() => phone.hear?.(hall));
    await press(/Hall/);
    expect(phone.transfers[1].device.id).toBe(hall.id);
    expect(await AsyncStorage.getItem('inkcast.device')).toContain(kitchen.id);
  });
});

describe('settings', () => {
  test('the theme follows the system until changed, and the change is remembered', async () => {
    await openApp({ picture: false });
    await press('Settings');
    expect(isSelected('System')).toBe(true);
    await press('Dark');
    expect(isSelected('Dark')).toBe(true);

    await screen.unmount();
    await openApp({ picture: false });
    await press('Settings');
    expect(isSelected('Dark')).toBe(true);
  });

  test('changing the display changes where Send goes', async () => {
    await openApp();
    await press('Settings');
    expect(screen.getByText('Kitchen')).toBeTruthy();
    await press('Change display');
    await during(() => phone.hear?.(hall));
    await press(/Hall/);
    expect(screen.getByText('Hall')).toBeTruthy();
    await press('Back');
    await press('Send');
    expect(phone.transfers.map((transfer) => transfer.device.id)).toEqual([hall.id]);
  });
});
