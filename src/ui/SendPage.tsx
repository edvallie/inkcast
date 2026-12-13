import { StyleSheet, View } from 'react-native';

import type { TransferStatus } from '../core/transfer';
import type { Device } from '../core/types';
import { driverFor } from '../drivers';
import type { Rendering } from '../state/useRendering';
import { Button } from './controls';
import { DisplayList } from './DisplayList';
import { Page } from './Page';
import { Preview } from './Preview';
import { space, themedStyles } from './theme';
import { TransferStatusView } from './TransferStatusView';

interface Props {
  /** Where the picture is going, or null while the user picks. */
  target: Device | null;
  status: TransferStatus;
  preview: Rendering['preview'];
  onPick: (device: Device) => void;
  onPickAnother: () => void;
  onRetry: () => void;
  /** Leaves the page, cancelling anything in progress. */
  onClose: () => void;
}

export function SendPage(props: Props) {
  const { target, status, preview, onPick, onPickAnother, onRetry, onClose } = props;
  const styles = useStyles();
  if (!target) {
    return (
      <Page title="Send to" onClose={onClose}>
        <DisplayList onChoose={onPick} />
      </Page>
    );
  }

  const done = status.kind === 'done';
  const failed = status.kind === 'error';
  const stage = status.kind === 'sending' ? status.progress.stage : null;
  const underway = stage === 'sending' || stage === 'finishing';
  return (
    <Page title={`Send to ${target.name}`} onClose={onClose}>
      <View style={styles.preview}>
        <Preview image={preview} />
      </View>
      <View style={styles.footer}>
        <TransferStatusView status={status} wakeHint={driverFor(target).wakeHint} />
        {failed ? <Button label="Try again" onPress={onRetry} /> : null}
        {done || underway ? null : (
          <Button secondary label="Use another display" onPress={onPickAnother} />
        )}
        <Button secondary={!done} label={done ? 'Done' : 'Cancel'} onPress={onClose} />
      </View>
    </Page>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    preview: { flex: 1, margin: space.lg },
    footer: {
      padding: space.lg,
      gap: space.md,
      borderTopWidth: 1,
      borderTopColor: color.line,
    },
  }),
);
