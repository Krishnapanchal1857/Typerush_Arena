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
          <div className="bars">
            <div className="bar" id="nb">
              <div style={{ width: `${hud.nitroPct}%` }} />
            </div>
            <div className="bar" id="pb">
              <div style={{ width: `${hud.progPct}%` }} />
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
