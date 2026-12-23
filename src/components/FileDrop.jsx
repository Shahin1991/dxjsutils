import React, { useContext, useEffect, useRef, useState } from 'react';
import { ToolIdContext } from '../utils/toolState';
import { claimFiles, registerZone } from '../utils/pendingFiles';

// Drop zone + "Choose file" button in one. Calls onFiles with an array of File objects.
export function FileDrop({ onFiles, accept, multiple = false, hint }) {
  const [over, setOver] = useState(false);
  const [refused, setRefused] = useState(false);
  const inputRef = useRef(null);

  const take = (list) => {
    let files = [...(list || [])];
    if (accept) {
      const rules = accept.split(',').map((r) => r.trim().toLowerCase());
      files = files.filter((f) =>
        rules.some((r) =>
          r.startsWith('.') ? f.name.toLowerCase().endsWith(r) : r.endsWith('/*') ? f.type.startsWith(r.slice(0, -1)) : f.type === r
        )
      );
    }
    if (!multiple) files = files.slice(0, 1);
    if (files.length) {
      setRefused(false);
      onFiles(files);
    }
    return files.length > 0;
  };

  // Also accept files dropped elsewhere on the page, or dropped on Home before this tool opened.
  const toolId = useContext(ToolIdContext);
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    const zone = (files) => latest.current(files);
    if (toolId) claimFiles(toolId, zone);
    return registerZone(zone);
  }, [toolId]);

  return (
    <div
      className={`file-drop ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        setRefused(!take(e.dataTransfer.files) && e.dataTransfer.files.length > 0);
      }}
    >
      <span>{hint || (multiple ? 'Drop files here or' : 'Drop a file here or')}</span>
      <button type="button" className="tl-btn secondary" onClick={() => inputRef.current?.click()}>
        Choose {multiple ? 'files' : 'file'}…
      </button>
      {refused && <span className="tl-err file-drop-refused" role="alert">This tool can’t open that kind of file.</span>}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = ''; // allow re-picking the same file
        }}
      />
    </div>
  );
}

export default FileDrop;
