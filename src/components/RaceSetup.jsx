import { TN } from '../lib/shared';

export default function RaceSetup({ cfg, updateCfg, onOpenTracks, onStart, onBack }) {
  return (
    <div id="rsetup" className="panel">
      <h1>Race setup</h1>
      <div className="card" id="rc">
        <label>
          Opponents: <b>{cfg.bots}</b>
          <input
            type="range"
            min="1"
            max="7"
            value={cfg.bots}
            onChange={(e) => updateCfg({ bots: +e.target.value })}
          />
        </label>
        <label>
          Bot skill tier
          <select value={cfg.tier} onChange={(e) => updateCfg({ tier: e.target.value })}>
            <option>Beginner</option>
            <option>Easy</option>
            <option>Medium</option>
            <option>Hard</option>
            <option>Expert</option>
            <option>Pro</option>
            <option value="Mixed">Mixed (all 6 tiers)</option>
          </select>
        </label>
        <label>
          Passage difficulty
          <select value={cfg.diff} onChange={(e) => updateCfg({ diff: e.target.value })}>
            <option>easy</option>
            <option>medium</option>
            <option>hard</option>
            <option>expert</option>
          </select>
        </label>
        <label>
          Text type
          <select value={cfg.tt || 'words'} onChange={(e) => updateCfg({ tt: e.target.value })}>
            <option value="words">Random words</option>
            <option value="sentences">Sentences</option>
            <option value="paragraphs">Paragraphs</option>
          </select>
        </label>
        <label>
          Mode
          <select value={cfg.mode} onChange={(e) => updateCfg({ mode: e.target.value })}>
            <option value="passage">Passage race</option>
            <option value="timed">Timed</option>
          </select>
        </label>
        <label>
          Duration (s)
          <select
            value={cfg.dur}
            disabled={cfg.mode !== 'timed'}
            onChange={(e) => updateCfg({ dur: +e.target.value })}
          >
            <option value={15}>15</option>
            <option value={30}>30</option>
            <option value={60}>60</option>
            <option value={120}>120</option>
          </select>
        </label>
        <label className="full">
          Custom text (optional, 10-600 chars, overrides text type)
          <textarea
            rows={2}
            maxLength={600}
            value={cfg.ct || ''}
            onChange={(e) => updateCfg({ ct: e.target.value })}
          />
        </label>
        <button className="g full" onClick={onOpenTracks}>
          Track: {TN[cfg.trk]?.[0] || cfg.trk} (browse tracks)
        </button>
        <button className="full" onClick={onStart}>
          Start race
        </button>
        <button className="g full" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}
