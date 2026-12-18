import { useEffect, useRef, useState } from 'react';
import { LAY, TN, TR, rng } from '../lib/shared';
import { deleteGlbMap, listGlbMaps, saveGlbMap, syncLocalMapsToServer } from '../lib/glbStorage';

function drawTrack(cv, k) {
  if (!cv) return;
  const t = TR[k];
  const c = cv.getContext('2d');
  const W = (cv.width = 320);
  const H = (cv.height = 150);
  const hx = (n) => '#' + n.toString(16).padStart(6, '0');
  const mix = (n, a) => {
    const r = (n >> 16) & 255;
    const g = (n >> 8) & 255;
    const b = n & 255;
    return `rgb(${Math.min(255, r * a + 30 * (a > 1))},${Math.min(255, g * a + 30 * (a > 1))},${Math.min(255, b * a + 40 * (a > 1))})`;
  };

  const g = c.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, hx(t.skyTop || t.bg));
  g.addColorStop(1, hx(t.skyBot || t.bg));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  const r = rng(k.length * 13 + k.charCodeAt(0));
  const hy = H * 0.58;
  const sh = LAY[k][0] * 9;
  for (let i = 0; i < 22; i++) {
    const w = 10 + r() * 18;
    const h = 14 + r() * 50;
    const x = i * 15 + r() * 4;
    c.fillStyle = mix(t.bg, 0.35);
    c.fillRect(x, hy - h, w, h);
    c.fillStyle = hx(t.p[(r() * t.p.length) | 0]);
    c.fillRect(x + 2, hy - h + 3, 2, h - 6);
    if (r() < 0.5) c.fillRect(x + w - 4, hy - h + 6, 2, h * 0.5);
  }

  c.fillStyle = '#14111f';
  c.fillRect(0, hy, W, H - hy);
  const cx = W / 2 + sh;
  c.fillStyle = '#1d1a2e';
  c.beginPath();
  c.moveTo(cx - 6, hy);
  c.lineTo(cx + 6, hy);
  c.lineTo(W * 0.86, H);
  c.lineTo(W * 0.14, H);
  c.closePath();
  c.fill();

  [
    [-1, t.e[0]],
    [1, t.e[1]],
  ].forEach(([d, col]) => {
    c.strokeStyle = hx(col);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(cx + d * 6, hy);
    c.lineTo(W / 2 + d * W * 0.36, H);
    c.stroke();
  });

  c.strokeStyle = 'rgba(255,255,255,.5)';
  c.setLineDash([8, 10]);
  c.beginPath();
  c.moveTo(cx, hy);
  c.lineTo(W / 2, H);
  c.stroke();
  c.setLineDash([]);

  if (k === 'mountain') {
    c.fillStyle = 'rgba(0,0,0,.75)';
    c.beginPath();
    c.ellipse(cx, hy + 8, 34, 30, 0, Math.PI, 0);
    c.fill();
    c.strokeStyle = '#5dffa0';
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(cx, hy + 8, 34, 30, 0, Math.PI, 0);
    c.stroke();
  }
}

function TrackCanvas({ trackKey }) {
  const ref = useRef(null);
  useEffect(() => {
    drawTrack(ref.current, trackKey);
  }, [trackKey]);
  return <canvas ref={ref} />;
}

export default function TrackSelect({
  cfg,
  updateCfg,
  isAdmin,
  onSelectTrack,
  hasMapGlb,
  pendingMapGlb,
  onLoadMapGlb,
  onSelectSavedMap,
  onClearMapGlb,
  onToast,
  onBack,
}) {
  const fileRef = useRef(null);
  const [savedMaps, setSavedMaps] = useState([]);
  const [mapName, setMapName] = useState('');

  const refreshSaved = () => {
    listGlbMaps()
      .then(setSavedMaps)
      .catch(() => setSavedMaps([]));
  };

  useEffect(() => {
    refreshSaved();
  }, []);

  useEffect(() => {
    if (pendingMapGlb?.name) {
      setMapName(pendingMapGlb.name);
    }
  }, [pendingMapGlb]);

  const handleSaveMap = async () => {
    if (!pendingMapGlb?.buffer) return;
    try {
      const rec = await saveGlbMap(mapName || pendingMapGlb.name, pendingMapGlb.buffer);
      updateCfg({ customMapId: rec.id });
      onSelectSavedMap(rec, true);
      refreshSaved();
      onToast(`Saved map "${rec.name}"!`);
    } catch {
      onToast('Could not save map');
    }
  };

  const handleDeleteMap = async (id) => {
    try {
      await deleteGlbMap(id);
      if (cfg.customMapId === id) {
        updateCfg({ customMapId: null });
        onClearMapGlb();
      }
      refreshSaved();
      onToast('Custom map deleted');
    } catch {
      onToast('Could not delete map');
    }
  };

  return (
    <div id="trkp" className="panel">
      <h1>Tracks</h1>
      <div className="tgrid">
        {Object.keys(TN).map((k) => (
          <button
            key={k}
            className={`tk ${!cfg.customMapId && k === cfg.trk ? 'on' : ''}`}
            onClick={() => {
              if (cfg.customMapId) {
                updateCfg({ customMapId: null, trk: k });
                onClearMapGlb();
              } else {
                onSelectTrack(k);
              }
            }}
          >
            <TrackCanvas trackKey={k} />
            <b>{TN[k][0]}</b>
            <span className="sub">{TN[k][1]}</span>
          </button>
        ))}
      </div>

      {(savedMaps.length > 0 || isAdmin) && (
        <div className="card" style={{ width: 'min(900px, 100%)' }}>
          <b>Custom 3D Maps (.glb)</b>
          {isAdmin && (
            <>
              <span className="sub">Admin: load a .glb environment or track and save it for players.</span>
              <div className="gr">
                <button className="g" onClick={() => fileRef.current?.click()}>
                  Load .glb map
                </button>
                <button
                  className="g"
                  onClick={async () => {
                    try {
                      const res = await syncLocalMapsToServer();
                      refreshSaved();
                      onToast(`Synced ${res.uploaded} of ${res.totalLocal} local maps to database!`);
                    } catch (e) {
                      onToast(e.message || 'Sync failed');
                    }
                  }}
                >
                  Sync Local Maps to DB
                </button>
                {hasMapGlb && (
                  <button
                    className="g"
                    onClick={() => {
                      updateCfg({ customMapId: null });
                      onClearMapGlb();
                    }}
                  >
                    Use built-in map
                  </button>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept=".glb"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) onLoadMapGlb(f);
                  }}
                />
              </div>

              {pendingMapGlb && (
                <div className="gar-admin-box">
                  <label>
                    Custom map name
                    <input
                      type="text"
                      maxLength={32}
                      value={mapName}
                      onChange={(e) => setMapName(e.target.value)}
                      placeholder="My Custom Map"
                    />
                  </label>
                  <button onClick={handleSaveMap}>Save custom map</button>
                </div>
              )}
            </>
          )}

          {savedMaps.length > 0 && (
            <div style={{ display: 'grid', gap: 6 }}>
              <span className="sub">Select custom map</span>
              {savedMaps.map((m) => (
                <div key={m.id} className="row" style={{ justifyContent: 'space-between' }}>
                  <button
                    className={hasMapGlb && cfg.customMapId === m.id ? 'sm' : 'g sm'}
                    style={{ flex: 1, textAlign: 'left', textTransform: 'none' }}
                    onClick={() => {
                      updateCfg({ customMapId: m.id });
                      onSelectSavedMap(m, false);
                    }}
                  >
                    {hasMapGlb && cfg.customMapId === m.id ? '✓ ' : ''}
                    {m.name}
                  </button>
                  {isAdmin && (
                    <button className="g sm" onClick={() => handleDeleteMap(m.id)} aria-label={`Delete ${m.name}`}>
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button className="g" onClick={onBack}>
        Back
      </button>
    </div>
  );
}
