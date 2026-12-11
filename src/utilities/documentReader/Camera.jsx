import React, { useEffect, useRef, useState } from 'react';
import { canvasToBlob } from './utils/prepare';

function cameraError(e) {
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') return 'Camera access was refused. Allow the camera for this app in your system privacy settings, then try again.';
  if (e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError') return 'No camera was found on this device.';
  if (e?.name === 'NotReadableError') return 'The camera is in use by another app. Close it and try again.';
  return 'The camera could not be started.';
}

// Live camera preview with a Capture button. Calls onCapture(blob) with a JPEG of the current frame.
// The camera is switched off when the preview closes or the tool is left.
export function Camera({ onCapture, onClose }) {
  const video = useRef(null);
  const stream = useRef(null);
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState('');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError('');
    stop();
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('unsupported'), { name: 'NotFoundError' });
        // Ask for the back camera first on phones and tablets; a chosen device overrides that.
        const video_ = deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 2560 }, height: { ideal: 1440 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } };
        const s = await navigator.mediaDevices.getUserMedia({ video: video_, audio: false });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = s;
        video.current.srcObject = s;
        await video.current.play();
        setReady(true);
        // Device names are only available once permission is given.
        const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        if (!cancelled) setDevices(all);
      } catch (e) {
        if (!cancelled) setError(cameraError(e));
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [deviceId]);

  const capture = async () => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d').drawImage(v, 0, 0);
    onCapture(await canvasToBlob(canvas));
  };

  return (
    <div className="dr-camera">
      {error ? (
        <div className="tl-err" role="alert">⚠ {error}</div>
      ) : (
        <video ref={video} className="dr-video" playsInline muted aria-label="Camera preview" />
      )}
      <div className="tl-row tl-gap">
        <button type="button" className="tl-btn" onClick={capture} disabled={!ready}>📷 Take photo</button>
        {devices.length > 1 && (
          <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)} aria-label="Camera">
            <option value="">Default camera</option>
            {devices.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>)}
          </select>
        )}
        <button type="button" className="tl-btn secondary" onClick={onClose}>Close camera</button>
      </div>
      {!error && <p className="tl-muted">Lay the document flat in good light, fill the frame and keep the text level. Nothing is recorded or uploaded.</p>}
    </div>
  );
}
