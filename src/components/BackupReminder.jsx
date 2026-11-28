import React, { useState } from 'react';
import { backupReminder, snoozeReminder } from '../utilities/backupRestore/utils/backup';

function check() {
  try {
    return backupReminder(localStorage);
  } catch (e) {
    return null; // storage blocked: nothing saved, so nothing to back up
  }
}

// Shown on the home screen when the device holds records and has gone 30 days without a backup.
export function BackupReminder({ onBackUp }) {
  const [due, setDue] = useState(check);
  if (!due) return null;
  const later = () => {
    try {
      snoozeReminder(localStorage);
    } catch (e) {
      // hide for this session anyway
    }
    setDue(null);
  };
  return (
    <div className="backup-reminder" role="status">
      <span>
        {due.never
          ? 'Your expenses, due dates and notes are saved only on this device, and you have not backed them up yet.'
          : `Your last backup was ${due.days} days ago. Everything saved since then exists only on this device.`}
      </span>
      <button type="button" className="tl-btn" onClick={onBackUp}>Back up now</button>
      <button type="button" className="tl-btn secondary" onClick={later}>Remind me next week</button>
    </div>
  );
}
