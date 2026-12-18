import { useEffect, useState } from 'react';
import { TIERS, TN } from '../lib/shared';
import { getServerUrl } from '../lib/api';

export function MultiplayerLobby({ initialJoinCode, user, onCreateRoom, onJoinRoom, onWatchRoom, onBack }) {
  const lockedName = user?.username || '';
  const [name, setName] = useState(() => {
    if (lockedName) return lockedName;
    try {
      return localStorage.getItem('tra_name') || '';
    } catch {
      return '';
    }
  });
  const [code, setCode] = useState(initialJoinCode || '');

  useEffect(() => {
    if (lockedName) setName(lockedName);
  }, [lockedName]);

  const saveName = (val) => {
    if (lockedName) return;
    setName(val);
    try {
      localStorage.setItem('tra_name', val.trim());
    } catch {}
  };

  return (
    <div id="mp" className="panel">
      <h1>Multiplayer</h1>
      <div className="card">
        <label>
          {lockedName ? 'Your name (locked to account)' : 'Your name'}
          <input
            type="text"
            maxLength={16}
            value={name}
            readOnly={!!lockedName}
            onChange={(e) => saveName(e.target.value)}
          />
        </label>
        <button onClick={() => onCreateRoom(name.trim())}>
          Create room (uses setup options)
        </button>
        <label>
          Room code
          <input
            type="text"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
        </label>
        <button className="g" onClick={() => onJoinRoom(code, name.trim())}>
          Join room
        </button>
        <button className="g" onClick={() => onWatchRoom(code)}>
          Stage / Projector View (Watch Live)
        </button>
        <button className="g" onClick={onBack}>
          Back
        </button>
        <span className="sub">Server: {getServerUrl()}</span>
      </div>
    </div>
  );
}

export function RoomScreen({ room, myId, onCall, onLeave, onToast }) {
  const [botTier, setBotTier] = useState('Beginner');
  const [rsTrk, setRsTrk] = useState(room?.settings?.trackId || 'neon');
  const [rsMode, setRsMode] = useState(room?.settings?.mode || 'passage');
  const [rsDur, setRsDur] = useState(room?.settings?.durationSec || 60);
  const [rsDiff, setRsDiff] = useState(room?.settings?.difficulty || 'medium');
  const [rsTt, setRsTt] = useState(room?.settings?.textType || 'words');
  const [rsKb, setRsKb] = useState(!!room?.settings?.keyboardOnly);
  const [rct, setRct] = useState('');

  useEffect(() => {
    if (room?.settings) {
      setRsTrk(room.settings.trackId);
      setRsMode(room.settings.mode);
      setRsDur(room.settings.durationSec);
      setRsDiff(room.settings.difficulty);
      setRsTt(room.settings.textType || 'words');
      setRsKb(!!room.settings.keyboardOnly);
    }
  }, [room]);

  if (!room) return null;

  const host = room.hostId === myId;
  const me = room.players.find((p) => p.id === myId) || {};
  const sv = new URLSearchParams(window.location.search).get('server');
  const link =
    window.location.origin +
    window.location.pathname +
    '?join=' +
    room.code +
    (sv ? '&server=' + encodeURIComponent(sv) : '');

  const watchLink =
    window.location.origin +
    window.location.pathname +
    '?watch=' +
    room.code +
    (sv ? '&server=' + encodeURIComponent(sv) : '');

  const copyText = (t) => {
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(t)
        .then(() => onToast('Copied'))
        .catch(() => window.prompt('Copy:', t));
    } else {
      window.prompt('Copy:', t);
    }
  };

  const applySettings = (clearCustom = false) => {
    const o = {
      trackId: rsTrk,
      mode: rsMode,
      durationSec: +rsDur,
      difficulty: rsDiff,
      textType: rsTt,
      keyboardOnly: rsKb,
    };
    if (clearCustom) o.customText = '';
    else if (rct.trim()) o.customText = rct.trim();
    onCall('room:settings', o);
  };

  const st = room.settings;

  return (
    <div id="room" className="panel">
      <h1>{room.code}</h1>
      <p className="sub">
        {room.count}/{room.max} players ·{' '}
        {st.mode === 'timed' ? `${st.durationSec}s timed` : 'passage race'} · {st.trackId}
      </p>
      <div className="card">
        {room.players.map((p) => (
          <div key={p.id} className="row" style={{ justifyContent: 'space-between' }}>
            <span style={{ color: p.color }}>
              {p.avatar || ''} ● {p.name}
              {p.id === room.hostId ? ' ★' : ''}
              {p.isBot ? ` 🤖 ${p.tier}` : ''}
            </span>
            <span>
              {p.device === 'touch' ? '📱' : '⌨️'} {p.ready ? 'Ready' : 'Not ready'}
              {p.connected ? '' : ' (offline)'}
              {host && p.id !== myId && (
                <>
                  {' '}
                  <button
                    className="g sm"
                    onClick={() =>
                      onCall(p.isBot ? 'room:removeBot' : 'room:kick', p.isBot ? { botId: p.id } : { playerId: p.id })
                    }
                  >
                    ✕
                  </button>
                </>
              )}
            </span>
          </div>
        ))}

        <div className="gr">
          <button className="g" onClick={() => copyText(link)}>
            Copy link
          </button>
          <button className="g" onClick={() => copyText(watchLink)}>
            Stage / Projector Link
          </button>
          <button className="g" onClick={() => copyText(room.code)}>
            Copy code
          </button>
          <button
            className="g"
            onClick={() =>
              window.open(
                'https://wa.me/?text=' + encodeURIComponent(`Race me on TypeRush Arena! ${link}`),
                '_blank'
              )
            }
          >
            WhatsApp
          </button>
        </div>

        {host ? (
          <>
            <div className="gr">
              <select value={botTier} onChange={(e) => setBotTier(e.target.value)}>
                {Object.keys(TIERS).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <button className="g" onClick={() => onCall('room:addBot', { tier: botTier })}>
                Add bot
              </button>
            </div>
            <button onClick={() => onCall('race:start')}>Start race</button>
          </>
        ) : (
          <span className="sub">Waiting for the host to start…</span>
        )}

        <button className="g" onClick={() => onCall('room:ready', { ready: !me.ready })}>
          {me.ready ? 'Not ready' : 'Ready'}
        </button>
        <button className="g" onClick={onLeave}>
          Leave
        </button>

        {room.state === 'finished' && (
          <>
            <b>Race finished</b>
            <button onClick={() => onCall('room:rematch')}>
              {me.rematch ? 'Rematch requested' : host ? 'Rematch (back to waiting room)' : 'Request rematch'}
            </button>
            <span className="sub">
              {host
                ? 'You are the host: this returns everyone to the waiting room.'
                : 'The host confirms the rematch.'}
            </span>
          </>
        )}

        {host && room.state === 'lobby' ? (
          <>
            <b>Room settings</b>
            <div className="gr">
              <select value={rsTrk} onChange={(e) => setRsTrk(e.target.value)}>
                {Object.keys(TN).map((k) => (
                  <option key={k} value={k}>
                    {TN[k][0]}
                  </option>
                ))}
              </select>
              <select value={rsMode} onChange={(e) => setRsMode(e.target.value)}>
                <option value="passage">Passage race</option>
                <option value="timed">Timed</option>
              </select>
              <select value={rsDur} onChange={(e) => setRsDur(+e.target.value)}>
                {[15, 30, 60, 120].map((x) => (
                  <option key={x} value={x}>
                    {x}s
                  </option>
                ))}
              </select>
              <select value={rsDiff} onChange={(e) => setRsDiff(e.target.value)}>
                {['easy', 'medium', 'hard', 'expert'].map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
              <select value={rsTt} onChange={(e) => setRsTt(e.target.value)}>
                <option value="words">Words</option>
                <option value="sentences">Sentences</option>
                <option value="paragraphs">Paragraphs</option>
              </select>
            </div>
            <div className="row">
              <input type="checkbox" checked={rsKb} onChange={(e) => setRsKb(e.target.checked)} />
              <span>Keyboard only</span>
            </div>
            <textarea
              rows={2}
              maxLength={600}
              placeholder={
                st.customText ? 'A custom text is set. Type here to replace it.' : 'Custom text (optional, 10-600 chars)'
              }
              value={rct}
              onChange={(e) => setRct(e.target.value)}
            />
            <div className="gr">
              <button onClick={() => applySettings(false)}>Apply settings</button>
              <button className="g" onClick={() => applySettings(true)}>
                Use generated text
              </button>
            </div>
          </>
        ) : (
          room.state === 'lobby' && (
            <span className="sub">
              {TN[st.trackId] ? TN[st.trackId][0] : st.trackId} ·{' '}
              {st.mode === 'timed' ? `${st.durationSec}s timed` : 'passage race'} · {st.difficulty} ·{' '}
              {st.textType || 'words'}
              {st.customText ? ' · custom text' : ''}
              {st.keyboardOnly ? ' · keyboard only' : ''}
            </span>
          )
        )}
      </div>
    </div>
  );
}
