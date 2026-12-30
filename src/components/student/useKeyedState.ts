import { useCallback, useEffect, useState } from "react";

interface Slot<T> {
  key: string;
  value: T;
}

export function useKeyedState<T>(key: string | null): [T | null, (key: string, value: T) => void] {
  const [slot, setSlot] = useState<Slot<T> | null>(null);
  const value = slot !== null && slot.key === key ? slot.value : null;
  const set = useCallback(
    (slotKey: string, slotValue: T) => setSlot({ key: slotKey, value: slotValue }),
    [],
  );
  return [value, set];
}

export function useLoadedFor<T>(key: string | null, load: (key: string) => Promise<T>): T | null {
  const [value, setValue] = useKeyedState<T>(key);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    void load(key).then((result) => {
      if (!cancelled) setValue(key, result);
    });
    return () => {
      cancelled = true;
    };
  }, [key, load, setValue]);

  return value;
}
