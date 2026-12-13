import { APP_NAME, AV, CT, TN, loadStats } from '../lib/shared';
import { getDailyTasks, loadDailyState } from '../lib/dailyTasks';

export default function HomeSetup({ cfg, showSplash, onDismissSplash, onQuickPlay, onModeSelect, onNavigate }) {
  const stats = loadStats();
  const daily = loadDailyState();
  const tasksDone = getDailyTasks(daily).filter((t) => t.done).length;
  const level = Math.max(1, Math.floor(stats.races / 3) + 1);
  const trackName = cfg.customMapId ? 'Custom .GLB' : TN[cfg.trk]?.[0] || cfg.trk;
  const carName = cfg.customGlbId ? 'Custom .GLB' : CT[cfg.car]?.n || 'Apex GT';
  const avatar = AV[cfg.av | 0] || AV[0];

  if (showSplash) {
    return (
      <div className="splash-screen" onClick={onDismissSplash}>
        <div className="splash-badge">ASPHALT EDITION · 3D TYPING ARENA</div>
        <h1 className="splash-title">{APP_NAME}</h1>
        <p className="splash-sub">
          Type fast. Drive faster. High-speed 3D street racing powered by your keyboard.
        </p>
        <button className="splash-btn" onClick={onDismissSplash}>
          Launch Arena
        </button>
      </div>
    );
  }

  return (
    <div className="asphalt-home">
      <div className="asphalt-topbar">
        <div className="asphalt-brand">
          <span className="asphalt-logo">{APP_NAME}</span>
          <div className="asphalt-stats">
            <span className="ap-pill">
              {avatar} LV <b>{level}</b>
            </span>
            <span className="ap-pill">
              BEST <b>{stats.best} WPM</b>
            </span>
            <span className="ap-pill">
              🔥 <b>{daily.streak}d</b> ({tasksDone}/3)
            </span>
            <span className="ap-pill">
              CAR <b>{carName}</b>
            </span>
          </div>
        </div>
        <div className="asphalt-top-actions">
          <button className="g" onClick={() => onNavigate('prof')}>
            Profile
          </button>
          <button className="g" onClick={() => onNavigate('lbp')}>
            Leaderboard
          </button>
          <button className="g" onClick={() => onNavigate('sett')}>
            Settings
          </button>
        </div>
      </div>

      <div className="asphalt-mid">
        <div className="asphalt-cta">
          <button className="asphalt-play" onClick={onQuickPlay}>
            Play Race
          </button>
          <div className="asphalt-meta">
            <div className="asphalt-meta-box">
              Track
              <b>{trackName}</b>
            </div>
            <div className="asphalt-meta-box">
              Mode
              <b>{cfg.mode === 'timed' ? `${cfg.dur}s Timed` : 'Passage'}</b>
            </div>
          </div>
          <button className="g" onClick={() => onModeSelect('solo')}>
            Customize Race
          </button>
        </div>
      </div>

      <div className="asphalt-dock">
        <button className="asphalt-tab primary" onClick={() => onModeSelect('solo')}>
          Solo Race
          <small>1-7 AI Bots</small>
        </button>
        <button className="asphalt-tab" onClick={() => onModeSelect('mp')}>
          Multiplayer
          <small>Live Rooms</small>
        </button>
        <button className="asphalt-tab" onClick={() => onModeSelect('ai')}>
          AI Challenge
          <small>All 6 Tiers</small>
        </button>
        <button className="asphalt-tab" onClick={() => onNavigate('trkp')}>
          Tracks
          <small>{trackName}</small>
        </button>
        <button className="asphalt-tab" onClick={() => onNavigate('gar')}>
          Garage
          <small>{carName}</small>
        </button>
      </div>
    </div>
  );
}
