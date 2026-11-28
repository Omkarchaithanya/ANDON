import React, { useState } from 'react';
import { IoTAsset } from '../types/hybrid-spec';
interface QRScannerModalProps { isOpen: boolean; onClose: () => void; availableAssets: IoTAsset[]; onScanSuccess: (asset: IoTAsset) => void }
/** Manual identity lookup. It does not claim a camera scan, presence, or role verification. */
export const QRScannerModal: React.FC<QRScannerModalProps> = ({ isOpen, onClose, availableAssets, onScanSuccess }) => {
  const [id, setId] = useState('');
  const [error, setError] = useState('');
  if (!isOpen) return null;
  return <div role="dialog" aria-modal="true" aria-label="Equipment lookup" className="modal-overlay">
    <div className="modal-content">
      <h2>Equipment lookup</h2><p>Camera scanning is unavailable in this workspace. Enter a registered equipment ID; this does not verify physical presence or grant access.</p>
      <label>Equipment ID<input autoFocus value={id} onChange={e => setId(e.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <button onClick={() => { const asset = availableAssets.find(a => a.id === id.trim()); if (!asset) { setError('No registered equipment matches that ID.'); return; } onScanSuccess(asset); onClose(); }}>Look up</button>
      <button onClick={onClose}>Cancel</button>
    </div>
  </div>;
};
