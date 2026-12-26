import { useEffect, useState } from 'react';

// Each setting is stored only when the user picks something other than "system", which follows the device.
export const DISPLAY_SETTINGS = {
  theme: { on: 'light', off: 'dark', query: '(prefers-color-scheme: light)' },
  contrast: { on: 'high', off: 'normal', query: '(prefers-contrast: more)' },
};

export function readChoice(key) {
  const { on, off } = DISPLAY_SETTINGS[key];
  try {
    const saved = localStorage.getItem(key);
    return saved === on || saved === off ? saved : 'system';
  } catch (e) {
    return 'system';
  }
}

export function writeChoice(key, choice) {
  try {
    if (choice === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, choice);
  } catch (e) {
    // storage blocked: the choice lasts until the page closes
  }
}

const deviceValue = (key) => {
  const { on, off, query } = DISPLAY_SETTINGS[key];
  return window.matchMedia?.(query)?.matches ? on : off;
};

// Returns { choice, value, set }: what the user picked, what that means right now, and how to change it.
export function useDisplaySetting(key) {
  const [choice, setChoice] = useState(() => readChoice(key));
  const [device, setDevice] = useState(() => deviceValue(key));

  useEffect(() => {
    const mq = window.matchMedia?.(DISPLAY_SETTINGS[key].query);
    if (!mq) return undefined;
    const onChange = () => setDevice(deviceValue(key));
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [key]);

  return {
    choice,
    value: choice === 'system' ? device : choice,
    set: (next) => {
      setChoice(next);
      writeChoice(key, next);
    },
  };
}
