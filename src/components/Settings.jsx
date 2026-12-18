import { useState } from 'react';

const ADMIN_PIN = (import.meta.env.VITE_ADMIN_PIN || '1234').trim();

export default function Settings({ cfg, updateCfg, isAdmin, onToggleAdmin, onDone }) {
  const [pin, setPin] = useState('');
  const [adminMsg, setAdminMsg] = useState('');

  const handleUnlock = () => {
    if (pin.trim() === ADMIN_PIN) {
      try {
        sessionStorage.setItem('tra_admin_pin', pin.trim());
      } catch {}
      onToggleAdmin(true);
      setPin('');
      setAdminMsg('Admin mode unlocked. You can now add/remove .glb cars & maps.');
    } else {
      setAdminMsg('Incorrect Admin PIN.');
    }
  };

  return (
    <div id="sett" className="panel">
      <h1>Settings</h1>
      <div className="card">
        <label>
          Graphics
          <select value={cfg.q} onChange={(e) => updateCfg({ q: e.target.value })}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="ultra">Ultra</option>
          </select>
        </label>
        <div className="row">
          <input
            type="checkbox"
            checked={!!cfg.rm}
            onChange={(e) => updateCfg({ rm: e.target.checked })}
          />
          <span>Reduce motion</span>
        </div>
        <div className="row">
          <input
            type="checkbox"
            checked={!!cfg.fps}
            onChange={(e) => updateCfg({ fps: e.target.checked })}
          />
          <span>Show FPS counter</span>
        </div>
        <div className="row">
          <input
            type="checkbox"
            checked={!!cfg.auto}
            onChange={(e) => updateCfg({ auto: e.target.checked })}
          />
          <span>Auto-use nitro when full</span>
        </div>
        <div className="row">
          <input
            type="checkbox"
            checked={!!cfg.f30}
            onChange={(e) => updateCfg({ f30: e.target.checked })}
          />
          <span>30 FPS mode (saves battery; gameplay unaffected)</span>
        </div>
        <label>
          Volume
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round((cfg.vol ?? 0.6) * 100)}
            onChange={(e) => updateCfg({ vol: e.target.value / 100 })}
          />
        </label>
        <label>
          Music volume
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round((cfg.mvol ?? 0.7) * 100)}
            onChange={(e) => updateCfg({ mvol: e.target.value / 100 })}
          />
        </label>
        <div className="row">
          <input
            type="checkbox"
            checked={!!cfg.mute}
            onChange={(e) => updateCfg({ mute: e.target.checked })}
          />
          <span>Mute</span>
        </div>

        <div className="gar-admin-box">
          <b>Admin Mode</b>
          {isAdmin ? (
            <>
              <span className="sub">Unlocked: you can add &amp; remove .glb cars in Garage and .glb maps in Tracks.</span>
              <button
                className="g"
                onClick={() => {
                  onToggleAdmin(false);
                  setAdminMsg('Admin mode locked.');
                }}
              >
                Lock Admin Mode
              </button>
            </>
          ) : (
            <>
              <span className="sub">Enter Admin PIN to add or remove .glb cars and maps.</span>
              <div className="gr">
                <input
                  type="password"
                  placeholder="Admin PIN"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleUnlock();
                  }}
                  style={{ flex: 1 }}
                />
                <button onClick={handleUnlock}>Admin</button>
              </div>
            </>
          )}
          {adminMsg && <span className="sub">{adminMsg}</span>}
        </div>

        <button onClick={onDone}>Done</button>
      </div>
    </div>
  );
}
