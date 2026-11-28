import React, { useEffect, useState } from 'react';
import { FILE_SAVED_EVENT, showSavedFile } from '../utils/files';

const HIDE_AFTER_MS = 8000;

// A multi-file save names its folder; a single save names its file path.
function folderOf(notice) {
  if (notice.dir) return notice.dir;
  return notice.path ? notice.path.slice(0, -notice.name.length - 1) || '/' : null;
}

// Says where a file went after any tool saves one, with "Show in folder" in the desktop app.
// Errors stay until dismissed; other notices hide after a few seconds.
export function SaveNotice() {
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const onSaved = (e) => setNotice({ ...e.detail, at: Date.now() });
    window.addEventListener(FILE_SAVED_EVENT, onSaved);
    return () => window.removeEventListener(FILE_SAVED_EVENT, onSaved);
  }, []);

  useEffect(() => {
    if (!notice || notice.status === 'error') return undefined;
    const id = setTimeout(() => setNotice(null), HIDE_AFTER_MS);
    return () => clearTimeout(id);
  }, [notice]);

  return (
    <div className="save-notice-region" role="status" aria-live="polite">
      {notice && (
        <div className={`save-notice ${notice.status === 'error' ? 'error' : 'ok'}`}>
          <span className="save-notice-text">
            {notice.status === 'error'
              ? <>Couldn't save <strong>{notice.name}</strong>: {notice.message}</>
              : <>Saved <strong>{notice.name}</strong>{folderOf(notice) ? <span className="save-notice-path"> in {folderOf(notice)}</span> : null}</>}
          </span>
          {notice.path && <button type="button" className="save-notice-btn" onClick={() => showSavedFile(notice.path)}>Show in folder</button>}
          <button type="button" className="save-notice-close" onClick={() => setNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}
    </div>
  );
}
