import { useSyncExternalStore } from 'react';
import type { FoodScanResultDto, LabelScanResultDto } from '@nutrialert/shared';

/** Holds the latest scan result between the camera screen and the result screen. */
interface State {
  label: LabelScanResultDto | null;
  food: FoodScanResultDto | null;
  photoUri: string | null;
}

let state: State = { label: null, food: null, photoUri: null };
const listeners = new Set<() => void>();

export const scanStore = {
  set(patch: Partial<State>) {
    state = { label: null, food: null, photoUri: null, ...patch };
    listeners.forEach((l) => l());
  },
  get: () => state,
};

export function useScanStore() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
