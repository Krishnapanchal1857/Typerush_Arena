import { useEffect, useRef, useState } from 'react';
import { COLS, CT, loadStats } from '../lib/shared';
import { deleteGlbModel, listGlbModels, saveGlbModel, syncLocalCarsToServer, updateGlbModel } from '../lib/glbStorage';

const CLASSES = ['ALL', 'D', 'C', 'B', 'A', 'S'];

export default function Garage({
  cfg,
  updateCfg,
  isAdmin,
  hasGlb,
  pendingGlb,
  onLoadGlb,
  onSelectSavedGlb,
  onClearGlb,
  onToast,
  onRaceNow,
  onDone,
}) {
  const fileRef = useRef(null);
  const [savedModels, setSavedModels] = useState([]);
  const [customName, setCustomName] = useState('');
  const [customClass, setCustomClass] = useState('S');
  const [customStars, setCustomStars] = useState(5);
  const [customRank, setCustomRank] = useState(4500);
  const [customFlip, setCustomFlip] = useState(false);

  const [editName, setEditName] = useState('');
  const [editClass, setEditClass] = useState('S');
  const [editStars, setEditStars] = useState(5);
  const [editRank, setEditRank] = useState(4500);
  const [editFlip, setEditFlip] = useState(false);

  const [activeClass, setActiveClass] = useState('ALL');

  const stats = loadStats();
  const garageLv = Math.max(1, Math.floor(stats.races / 3) + 1);

  const refreshSaved = () => {
    listGlbModels()
      .then(setSavedModels)
      .catch(() => setSavedModels([]));
  };

  useEffect(() => {
    refreshSaved();
  }, []);

  useEffect(() => {
    if (pendingGlb?.name) {
      setCustomName(pendingGlb.name);
      setCustomFlip(!!cfg.flip180);
    }
  }, [pendingGlb]);

  const activeSaved = savedModels.find((m) => m.id === cfg.customGlbId) || null;

  useEffect(() => {
    if (activeSaved) {
      setEditName(activeSaved.name || '');
      setEditClass(activeSaved.carClass || 'S');
      setEditStars(activeSaved.stars ?? 5);
      setEditRank(activeSaved.rank ?? 4500);
      setEditFlip(!!activeSaved.flip180);
    }
  }, [activeSaved?.id]);

  const handleSaveCustom = async () => {
    if (!pendingGlb?.buffer) return;
    try {
      const rec = await saveGlbModel(customName || pendingGlb.name, pendingGlb.buffer, {
        carClass: customClass,
        stars: +customStars,
        rank: +customRank || 4500,
        flip180: customFlip,
      });
      updateCfg({ customGlbId: rec.id, flip180: !!rec.flip180 });
      onSelectSavedGlb(rec, true);
      refreshSaved();
      onToast(`Saved "${rec.name}" [Class ${customClass}] to garage!`);
    } catch {
      onToast('Could not save model');
    }
  };

  const handleUpdateSaved = async () => {
    if (!activeSaved) return;
    try {
      const updated = await updateGlbModel(activeSaved.id, {
        name: editName.trim() || activeSaved.name,
        carClass: editClass,
        stars: +editStars,
        rank: +editRank || 4500,
        flip180: editFlip,
      });
      if (updated) {
        updateCfg({ flip180: !!updated.flip180 });
        refreshSaved();
        onToast(`Updated "${updated.name}"!`);
      }
    } catch {
      onToast('Could not update car');
    }
  };

  const handleDeleteSaved = async (e, id) => {
    e.stopPropagation();
    try {
      await deleteGlbModel(id);
      if (cfg.customGlbId === id) {
        updateCfg({ customGlbId: null, flip180: false });
        onClearGlb();
      }
      refreshSaved();
      onToast('Custom car deleted');
    } catch {
      onToast('Could not delete model');
    }
  };

  const stockCards = CT.map((c, i) => ({
    key: 'stock_' + i,
    isCustom: false,
    idx: i,
    name: c.n,
    cls: c.cls || 'D',
    rank: c.rank || 1000 + i * 350,
    stars: c.stars || 3,
    selected: !hasGlb && cfg.car === i,
  }));

  const customCards = savedModels.map((m) => ({
    key: m.id,
    isCustom: true,
    rec: m,
    name: m.name,
    cls: m.carClass || 'S',
    rank: m.rank ?? 4500,
    stars: m.stars ?? 5,
    selected: hasGlb && cfg.customGlbId === m.id,
  }));

  const allCards = [...stockCards, ...customCards].filter(
    (c) => activeClass === 'ALL' || c.cls === activeClass
  );

  return (
    <div id="gar">
      <div className="card">
        <div className="gar-header">
          <span className="gar-lv">GARAGE LV {garageLv}</span>
          <div className="gar-classes">
            {CLASSES.map((cls) => (
              <button
                key={cls}
                className={`gar-cls-btn ${activeClass === cls ? 'on' : ''}`}
                onClick={() => setActiveClass(cls)}
              >
                {cls}
              </button>
            ))}
          </div>
        </div>

        <span className="sub">Drag the car on the left to inspect · Scroll to zoom</span>

        <div className="gar-grid">
          {allCards.map((card) => (
            <div
              key={card.key}
              role="button"
              tabIndex={0}
              className={`gar-card ${card.selected ? 'on' : ''}`}
              onClick={() => {
                if (card.isCustom) {
                  updateCfg({ customGlbId: card.rec.id, flip180: !!card.rec.flip180 });
                  onSelectSavedGlb(card.rec, false);
                } else {
                  if (hasGlb) {
                    updateCfg({ customGlbId: null, flip180: false, car: card.idx });
                    onClearGlb();
                  } else {
                    updateCfg({ car: card.idx, flip180: false });
                  }
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') e.currentTarget.click();
              }}
            >
              <div className="gar-card-top">
                <span>
                  {card.rank} · {'★'.repeat(Math.min(6, Math.max(1, card.stars)))}
                </span>
                <span className="gar-badge">{card.cls}</span>
              </div>
              <div className="gar-card-name">{card.name}</div>
              {isAdmin && card.isCustom && (
                <button
                  className="gar-card-del"
                  aria-label={`Delete ${card.name}`}
                  onClick={(e) => handleDeleteSaved(e, card.rec.id)}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>

        <div>
          <span className="sub" style={{ display: 'block', marginBottom: 6 }}>
            Car Paint Color
          </span>
          <div className="gr">
            <button
              className={cfg.col === -1 ? '' : 'g'}
              onClick={() => updateCfg({ col: -1 })}
            >
              Original
            </button>
            {COLS.map((c, i) => (
              <button
                key={c}
                className="sw"
                style={{
                  background: '#' + c.toString(16).padStart(6, '0'),
                  outline: i === cfg.col ? '3px solid #fff' : 'none',
                }}
                aria-label={`Color ${i + 1}`}
                onClick={() => updateCfg({ col: i })}
              />
            ))}
          </div>
        </div>

        <div className="gr">
          {['Stock', 'Chrome', 'Neon'].map((n, i) => (
            <button
              key={n}
              className={i === cfg.wh ? '' : 'g'}
              onClick={() => updateCfg({ wh: i })}
            >
              Wheels: {n}
            </button>
          ))}
        </div>

        <div className="gr">
          {['Gloss', 'Matte', 'Chrome', 'Stripes'].map((n, i) => (
            <button
              key={n}
              className={i === cfg.sk ? '' : 'g'}
              onClick={() => updateCfg({ sk: i })}
            >
              {n}
            </button>
          ))}
          {hasGlb && (
            <button
              className={cfg.flip180 ? '' : 'g'}
              onClick={() => updateCfg({ flip180: !cfg.flip180 })}
            >
              Flip 180°
            </button>
          )}
        </div>

        {isAdmin && (
          <div className="gar-admin-box">
            <b>Admin: Manage .GLB Cars</b>
            <div className="gr">
              <button className="g" onClick={() => fileRef.current?.click()}>
                Add .glb car
              </button>
              <button
                className="g"
                onClick={async () => {
                  try {
                    const res = await syncLocalCarsToServer();
                    refreshSaved();
                    if (res.uploaded === 0 && res.skippedExisting > 0 && res.skippedNoData === 0) {
                      onToast(`All ${res.skippedExisting} cars are already synced in database!`);
                    } else {
                      onToast(
                        `Synced ${res.uploaded} of ${res.totalLocal} cars` +
                          (res.skippedExisting ? ` (${res.skippedExisting} already in DB)` : '') +
                          (res.skippedNoData ? ` (${res.skippedNoData} empty)` : '') +
                          '!'
                      );
                    }
                  } catch (e) {
                    onToast(e.message || 'Sync failed');
                  }
                }}
              >
                Sync Local Cars to DB
              </button>
              <button
                className="g"
                onClick={async () => {
                  try {
                    onToast('Uploading local cars to Render…');
                    const res = await syncLocalCarsToServer('https://typerush-arena.onrender.com');
                    if (res.uploaded === 0 && res.skippedExisting > 0 && res.skippedNoData === 0) {
                      onToast(`All ${res.skippedExisting} cars are already on Render (${res.totalRemote} total)!`);
                    } else {
                      onToast(
                        `Uploaded ${res.uploaded} of ${res.totalLocal} cars to Render` +
                          (res.skippedExisting ? ` (${res.skippedExisting} already on Render)` : '') +
                          (res.skippedNoData ? ` (${res.skippedNoData} empty)` : '') +
                          '!'
                      );
                    }
                  } catch (e) {
                    onToast(e.message || 'Render upload failed');
                  }
                }}
              >
                Push Local Cars → Render
              </button>
              {hasGlb && (
                <button
                  className="g"
                  onClick={() => {
                    updateCfg({ customGlbId: null, flip180: false });
                    onClearGlb();
                  }}
                >
                  Clear preview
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
                  if (f) onLoadGlb(f);
                }}
              />
            </div>

            {pendingGlb && (
              <div style={{ display: 'grid', gap: 8 }}>
                <label>
                  Car name
                  <input
                    type="text"
                    maxLength={32}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Lamborghini Revuelto"
                  />
                </label>
                <div className="gr">
                  <label style={{ flex: 1 }}>
                    Tier / Class
                    <select value={customClass} onChange={(e) => setCustomClass(e.target.value)}>
                      {['D', 'C', 'B', 'A', 'S'].map((cls) => (
                        <option key={cls} value={cls}>
                          Class {cls}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label style={{ flex: 1 }}>
                    Stars (1-6)
                    <select value={customStars} onChange={(e) => setCustomStars(+e.target.value)}>
                      {[1, 2, 3, 4, 5, 6].map((st) => (
                        <option key={st} value={st}>
                          {st} ★
                        </option>
                      ))}
                    </select>
                  </label>
                  <label style={{ flex: 1 }}>
                    Rank
                    <input
                      type="number"
                      min={100}
                      max={9999}
                      value={customRank}
                      onChange={(e) => setCustomRank(+e.target.value)}
                    />
                  </label>
                </div>
                <div className="row">
                  <input
                    type="checkbox"
                    checked={customFlip}
                    onChange={(e) => {
                      setCustomFlip(e.target.checked);
                      updateCfg({ flip180: e.target.checked });
                    }}
                  />
                  <span>Flip 180° (fix backwards front/back)</span>
                </div>
                <button onClick={handleSaveCustom}>Save custom car</button>
              </div>
            )}

            {!pendingGlb && activeSaved && (
              <div style={{ display: 'grid', gap: 8, borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 8 }}>
                <span className="sub">Edit selected car ({activeSaved.name})</span>
                <label>
                  Car name
                  <input
                    type="text"
                    maxLength={32}
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                  />
                </label>
                <div className="gr">
                  <label style={{ flex: 1 }}>
                    Tier / Class
                    <select value={editClass} onChange={(e) => setEditClass(e.target.value)}>
                      {['D', 'C', 'B', 'A', 'S'].map((cls) => (
                        <option key={cls} value={cls}>
                          Class {cls}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label style={{ flex: 1 }}>
                    Stars (1-6)
                    <select value={editStars} onChange={(e) => setEditStars(+e.target.value)}>
                      {[1, 2, 3, 4, 5, 6].map((st) => (
                        <option key={st} value={st}>
                          {st} ★
                        </option>
                      ))}
                    </select>
                  </label>
                  <label style={{ flex: 1 }}>
                    Rank
                    <input
                      type="number"
                      min={100}
                      max={9999}
                      value={editRank}
                      onChange={(e) => setEditRank(+e.target.value)}
                    />
                  </label>
                </div>
                <div className="row">
                  <input
                    type="checkbox"
                    checked={editFlip}
                    onChange={(e) => {
                      setEditFlip(e.target.checked);
                      updateCfg({ flip180: e.target.checked });
                    }}
                  />
                  <span>Flip 180° (fix backwards front/back)</span>
                </div>
                <button onClick={handleUpdateSaved}>Save Changes</button>
              </div>
            )}
          </div>
        )}

        <div className="gr">
          <button style={{ flex: 1 }} onClick={onDone}>
            Select this car
          </button>
          <button className="g" onClick={onDone}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}
