import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import type { Device } from '../core/types';
import { drivers } from '../drivers';

const KEY = 'inkcast.device';

/** The chosen display, remembered between launches. */
export function useSavedDevice() {
  const [device, setDevice] = useState<Device | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((json) => {
        const saved: Device | null = json ? JSON.parse(json) : null;
        if (saved && drivers.some((driver) => driver.id === saved.driverId)) {
          setDevice((current) => current ?? saved);
        }
      })
      .catch(() => {});
  }, []);

  const choose = useCallback((next: Device) => {
    setDevice(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  return [device, choose] as const;
}
