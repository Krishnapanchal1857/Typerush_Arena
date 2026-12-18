import { useEffect, useRef } from 'react';

export default function Hud({
  hud,
  countdown,
  pauseState,
  onTogglePause,
  onResume,
  onRestart,
  onQuit,
  onChar,
  onNitro,
}) {
  const inpRef = useRef(null);
  const onCharRef = useRef(onChar);
  const onNitroRef = useRef(onNitro);
  onCharRef.current = onChar;
  onNitroRef.current = onNitro;

  useEffect(() => {
    if (!pauseState.open) {
      inpRef.current?.focus();
    }
  }, [pauseState.open]);

  useEffect(() => {
    const el = inpRef.current;
    if (!el) return;

    const onBeforeInput = (e) => {
      e.preventDefault();
      if (e.inputType === 'insertText' && e.data && e.data.length === 1) {
        onCharRef.current(e.data);
      } else if (e.inputType === 'deleteContentBackward') {
        onCharRef.current('\b');
      }
    };

    const onKeyDown = (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        onNitroRef.current();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        onCharRef.current('\b');
      }
    };

    const onWindowKeyDown = (e) => {
      if (pauseState.open) return;
      if (document.activeElement !== el) {
        el.focus();
      }
    };

    el.addEventListener('beforeinput', onBeforeInput);
    el.addEventListener('keydown', onKeyDown);
    window.addEventListener('keydown', onWindowKeyDown);
    return () => {
      el.removeEventListener('beforeinput', onBeforeInput);
      el.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keydown', onWindowKeyDown);
    };
  }, [pauseState.open]);

  useEffect(() => {
    if (!window.visualViewport) return;
    const u = () => {
      const v = window.visualViewport;
      document.documentElement.style.setProperty(
        '--kb',
        Math.max(0, window.innerHeight - v.height - v.offsetTop) + 'px'
      );
    };
    window.visualViewport.addEventListener('resize', u);
    window.visualViewport.addEventListener('scroll', u);
    return () => {
      window.visualViewport.removeEventListener('resize', u);
      window.visualViewport.removeEventListener('scroll', u);
    };
  }, []);

  const kmh = Math.max(0, hud.speedKmh || 0);
  const gear = kmh < 5 ? 'N' : Math.min(6, Math.max(1, Math.ceil(kmh / 52)));
  const covered = Math.min(100, Math.max(0, Math.round(hud.progPct || 0)));
  const remaining = Math.max(0, 100 - covered);
  const speedRatio = Math.min(1, kmh / 300);
  const arcLen = 220; // SVG arc length for 240deg sweep
  const speedDash = speedRatio * arcLen;
  const nitroRatio = Math.min(1, Math.max(0, (hud.nitroPct || 0) / 100));

  return (
    <>
      <div id="hud">
        <button id="pbtn" aria-label="Pause or menu" title="Pause / menu (Esc)" onClick={onTogglePause}>
          <svg width="16" height="16" viewBox="0 0 16 16">
            <rect x="3" y="2" width="4" height="12" fill="#fff" />
            <rect x="9" y="2" width="4" height="12" fill="#fff" />
          </svg>
        </button>

        <div id="top">
          <div className="st">
            <b>{hud.time}</b>
            <i>TIME</i>
          </div>
          <div className="st">
            <b>{hud.pos}</b>
            <i>POS</i>
          </div>
          <div className="st">
            <b>{hud.wpm}</b>
            <i>WPM</i>
          </div>
          <div className="st">
            <b>{hud.acc}</b>
            <i>ACC</i>
          </div>
          <div className="st">
            <b>{covered}%</b>
            <i>LEFT {remaining}%</i>
          </div>
        </div>

        <div id="lb">
          {hud.leaderboard.map((row) => (
            <div key={row.name + row.rank} className={row.me ? 'me' : ''}>
              <span>{row.rank}</span>
              <span>{row.name}</span>
              <span>
                {row.wpm} · {row.acc}%
              </span>
            </div>
          ))}
        </div>

        <div id="speedo" aria-label="Speedometer">
          <svg viewBox="0 0 120 120">
            <defs>
              <linearGradient id="spGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#22e6ff" />
                <stop offset="65%" stopColor="#ffd400" />
                <stop offset="100%" stopColor="#ff2bd6" />
              </linearGradient>
            </defs>
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="rgba(7, 5, 20, 0.72)"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="7"
              strokeDasharray={`${arcLen} 360`}
              strokeLinecap="round"
              transform="rotate(150 60 60)"
            />
            <circle
              cx="60"
              cy="60"
              r="46"
              fill="none"
              stroke="url(#spGrad)"
              strokeWidth="7"
              strokeDasharray={`${speedDash} 360`}
              strokeLinecap="round"
              transform="rotate(150 60 60)"
            />
            <circle
              cx="60"
              cy="60"
              r="53"
              fill="none"
              stroke="rgba(34, 230, 255, 0.2)"
              strokeWidth="3"
              strokeDasharray="70 360"
              strokeLinecap="round"
              transform="rotate(-35 60 60)"
            />
            <circle
              cx="60"
              cy="60"
              r="53"
              fill="none"
              stroke="#22e6ff"
              strokeWidth="3"
              strokeDasharray={`${nitroRatio * 70} 360`}
              strokeLinecap="round"
              transform="rotate(-35 60 60)"
            />
          </svg>
          <div className="speedo-inner">
            <span className="speedo-gear">{gear}</span>
            <b className="speedo-val">{kmh}</b>
            <i className="speedo-unit">KM/H</i>
          </div>
        </div>

        <div
          id="bot"
          onPointerDown={(e) => {
            if (e.target.id !== 'nit') setTimeout(() => inpRef.current?.focus(), 0);
          }}
        >
          <div id="txt">
            <span id="tv">
              {hud.chars.map((item, idx) => (
                <span key={idx} className={item.cl}>
                  {item.ch}
                </span>
              ))}
            </span>
            <input
              ref={inpRef}
              id="inp"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              inputMode="text"
              aria-label="Type here"
              value=""
              onChange={() => {}}
              onPaste={(e) => e.preventDefault()}
              onDrop={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
            />
          </div>
          <div className="track-pct-row">
            <span>Covered: <b>{covered}%</b></span>
            <span>Remaining: <b>{remaining}%</b></span>
          </div>
          <div className="bars">
            <div className="bar" id="nb">
              <div style={{ width: `${hud.nitroPct}%` }} />
            </div>
            <div className="bar" id="pb">
              <div style={{ width: `${covered}%` }} />
            </div>
            <button
              id="nit"
              className="g"
              onClick={() => {
                onNitro();
                inpRef.current?.focus();
              }}
            >
              Nitro (Tab)
            </button>
          </div>
        </div>
      </div>

      {countdown ? <div id="cd">{countdown}</div> : null}

      {pauseState.open && (
        <div id="pause" className="panel">
          <h1>{pauseState.isMp ? 'Menu' : 'Paused'}</h1>
          <div className="card">
            {pauseState.isMp && (
              <span className="sub">The race keeps running: multiplayer cannot be paused.</span>
            )}
            <button
              onClick={() => {
                onResume();
                inpRef.current?.focus();
              }}
            >
              Resume
            </button>
            {!pauseState.isMp && (
              <button className="g" onClick={onRestart}>
                Restart race
              </button>
            )}
            <button className="g" onClick={onQuit}>
              {pauseState.isMp ? 'Leave race' : 'Quit to menu'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
