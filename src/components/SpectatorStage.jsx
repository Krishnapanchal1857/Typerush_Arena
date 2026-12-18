import { TN } from '../lib/shared';

export default function SpectatorStage({ room, spectatorHud, countdown, results, onExit }) {
  if (!room) return null;

  const trackName = TN[room.settings?.trackId]?.[0] || room.settings?.trackId || 'Arena';
  const modeLabel =
    room.settings?.mode === 'timed' ? `${room.settings.durationSec}s TIMED` : 'PASSAGE RACE';

  const rows =
    spectatorHud?.rows?.length
      ? spectatorHud.rows
      : room.players.map((p, i) => ({
        id: p.id,
        rank: i + 1,
        name: p.name,
        avatar: p.avatar || '🏎️',
        colorHex: p.color || '#22e6ff',
        wpm: 0,
        acc: 100,
        pct: 0,
        nitro: false,
        finished: false,
      }));

  const focusedRow = rows.find((r) => r.id === spectatorHud?.focusedId) || rows[0];

  return (
    <div className="stage-overlay">
      {/* Top Broadcast Header */}
      <div className="stage-topbar">
        <div className="stage-brand">
          <span className="stage-live-dot">LIVE</span>
          <div>
            <div className="stage-title">TYPERUSH ARENA · STAGE BROADCAST</div>
            <div className="stage-sub">
              ROOM <b>{room.code}</b> · {trackName} · {modeLabel}
            </div>
          </div>
        </div>
        <div className="stage-right">
          {spectatorHud?.time && (
            <div className="stage-timer">
              <span>RACE TIME</span>
              <b>{spectatorHud.time}s</b>
            </div>
          )}
          <button className="g sm" onClick={onExit}>
            Exit Stage
          </button>
        </div>
      </div>

      {/* Countdown */}
      {countdown ? <div id="cd">{countdown}</div> : null}

      {/* Main Broadcast Content */}
      {room.state === 'lobby' && !results ? (
        <div className="stage-lobby-card">
          <h2>WAITING FOR RACERS · ROOM {room.code}</h2>
          <p className="sub">
            {room.count}/{room.max} Racers Joined · Host will start the race soon!
          </p>
          <div className="stage-lobby-grid">
            {room.players.map((p) => (
              <div key={p.id} className="stage-racer-pill" style={{ borderLeftColor: p.color || '#22e6ff' }}>
                <span>
                  {p.avatar || '🏎️'} <b>{p.name}</b> {p.isBot ? '🤖' : ''}
                </span>
                <span style={{ color: p.ready ? 'var(--ok)' : '#ffd400', fontWeight: 800 }}>
                  {p.ready ? 'READY' : 'PREPARING'}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : results ? (
        <div className="stage-results-card">
          <div className="stage-podium-badge">OFFICIAL RACE RESULTS</div>
          <h1>{results.winnerText}</h1>
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Racer</th>
                <th>WPM</th>
                <th>Accuracy</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {results.rows.map((a) => (
                <tr key={a.id + a.rank} className={a.rank === 1 ? 'me' : ''}>
                  <td>{a.rank}</td>
                  <td>
                    {a.name}
                    {a.isBot ? ' 🤖' : ''}
                  </td>
                  <td>{a.wpm}</td>
                  <td>{a.accuracy}%</td>
                  <td>
                    {a.finishTimeMs != null
                      ? (a.finishTimeMs / 1000).toFixed(1) + 's'
                      : a.dnf
                        ? 'DNF'
                        : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className="sub">Waiting for host to start next rematch…</span>
        </div>
      ) : (
        <div className="stage-race-layout">
          {/* Left Gran Turismo-style Live Leaderboard */}
          <div className="stage-board">
            <div className="stage-board-head">
              <span>POS</span>
              <span>RACER</span>
              <span>WPM</span>
              <span>ACC</span>
              <span>TRACK</span>
            </div>
            {rows.map((r) => (
              <div key={r.id} className={`stage-row ${r.rank === 1 ? 'lead' : ''}`}>
                <span className="stage-pos">{r.rank}</span>
                <span className="stage-name">
                  <i className="stage-colbar" style={{ background: r.colorHex }} />
                  {r.avatar} {r.name}
                  {r.nitro && <em className="stage-nitro">NITRO</em>}
                </span>
                <span className="stage-wpm">{r.wpm}</span>
                <span className="stage-acc">{r.acc}%</span>
                <span className="stage-prog">
                  <span className="stage-prog-bar">
                    <span style={{ width: `${r.pct}%`, background: r.colorHex }} />
                  </span>
                  <b>{r.pct}%</b>
                </span>
              </div>
            ))}
          </div>

          {/* Floating Camera Spotlight Tag */}
          {focusedRow && (
            <div className="stage-leader-banner">
              <span>CAMERA SPOTLIGHT (5s CYCLE)</span>
              <b>
                #{focusedRow.rank} {focusedRow.avatar} {focusedRow.name} · {focusedRow.wpm} WPM ({focusedRow.pct}%)
              </b>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
