import NfcManager, { NfcAdapter, NfcEvents } from 'react-native-nfc-manager';

const { FLAG_READER_NFC_A, FLAG_READER_NFC_B, FLAG_READER_NFC_F, FLAG_READER_NFC_V } = NfcAdapter;

/**
 * Calls back whenever the phone touches an NFC tag while the app is in front. Claiming tags also
 * stops the system from opening another app on top of ours. Does nothing without NFC hardware.
 */
export function listenForTouch(onTouch: () => void): () => void {
  let stopped = false;
  const start = async () => {
    if (!(await NfcManager.isSupported()) || stopped) return;
    await NfcManager.start();
    if (stopped) return;
    NfcManager.setEventListener(NfcEvents.DiscoverTag, onTouch);
    await NfcManager.registerTagEvent({
      isReaderModeEnabled: true,
      // NDEF checks stay on: some displays wake when their tag is read, not merely detected.
      readerModeFlags:
        FLAG_READER_NFC_A | FLAG_READER_NFC_B | FLAG_READER_NFC_F | FLAG_READER_NFC_V,
    });
  };
  start().catch(() => {});
  return () => {
    stopped = true;
    NfcManager.setEventListener(NfcEvents.DiscoverTag, null);
    NfcManager.unregisterTagEvent().catch(() => {});
  };
}
