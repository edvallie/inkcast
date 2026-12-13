import { StyleSheet, Text, View } from 'react-native';

import type { TransferStatus } from '../core/transfer';
import type { SendProgress, SendStage } from '../core/types';
import { space, themedStyles } from './theme';

const STAGES: Record<SendStage, string> = {
  preparing: 'Preparing picture',
  waking: 'Looking for the display',
  connecting: 'Connecting',
  sending: 'Sending',
  finishing: 'Starting refresh',
};

interface Props {
  status: TransferStatus;
  /** Shown while waiting for the display to be heard. */
  wakeHint: string;
}

export function TransferStatusView({ status, wakeHint }: Props) {
  const styles = useStyles();
  switch (status.kind) {
    case 'idle':
      return null;
    case 'done':
      return <Text style={styles.done}>Sent. The display can take a minute to redraw.</Text>;
    case 'error':
      return <Text style={styles.error}>{status.message}</Text>;
    case 'sending':
      return <Progress progress={status.progress} wakeHint={wakeHint} />;
  }
}

function Progress({ progress, wakeHint }: { progress: SendProgress; wakeHint: string }) {
  const styles = useStyles();
  const { stage, fraction } = progress;
  const percent = fraction === undefined ? null : (`${Math.round(fraction * 100)}%` as const);
  return (
    <View style={styles.progress}>
      <Text style={styles.stage}>{percent ? `${STAGES[stage]} ${percent}` : STAGES[stage]}</Text>
      {stage === 'waking' ? <Text style={styles.hint}>{wakeHint}</Text> : null}
      <View style={styles.track}>
        <View style={[styles.bar, { width: percent ?? '0%' }]} />
      </View>
    </View>
  );
}

const useStyles = themedStyles((color) =>
  StyleSheet.create({
    done: { color: color.ok, fontSize: 14 },
    error: { color: color.danger, fontSize: 14 },
    progress: { gap: space.sm },
    stage: { color: color.ink, fontSize: 14, fontVariant: ['tabular-nums'] },
    hint: { color: color.muted, fontSize: 14 },
    track: { height: 4, backgroundColor: color.line, borderRadius: 2, overflow: 'hidden' },
    bar: { height: 4, backgroundColor: color.ink },
  }),
);
