import { useCallback, useEffect, useRef, useState } from 'react';
import { TypeRushEngine } from './engine/TypeRushEngine';
import { getDefaultCfg, saveCfg } from './lib/shared';
import { restoreSession, checkDatabaseStatus, recordSoloRaceToDb } from './lib/api';
import { loadDailyState } from './lib/dailyTasks';
import { getGlbMap, getGlbModel } from './lib/glbStorage';
import AuthGate from './components/AuthGate';
import HomeSetup from './components/HomeSetup';
import RaceSetup from './components/RaceSetup';
import TrackSelect from './components/TrackSelect';
import Garage from './components/Garage';
import Settings from './components/Settings';
import Hud from './components/Hud';
import Results from './components/Results';
import { MultiplayerLobby, RoomScreen } from './components/Multiplayer';
import SpectatorStage from './components/SpectatorStage';
import { LeaderboardScreen, ProfileScreen, SocialScreen } from './components/ProfileSocial';

const INITIAL_HUD = {
  time: '0.0',
  pos: '1/1',
  wpm: 0,
  acc: '100%',
  speedKmh: 0,
  nitroPct: 0,
  progPct: 0,
  chars: [],
  leaderboard: [],
};

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const toastTimerRef = useRef(null);

  const [cfg, setCfg] = useState(getDefaultCfg);
  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  const params = new URLSearchParams(window.location.search);
  const initialJoin = params.get('join');
  const initialWatch = params.get('watch');
  const [showSplash, setShowSplash] = useState(!initialJoin && !initialWatch);
  const [screen, setScreen] = useState(initialWatch ? 'watch' : initialJoin ? 'mp' : 'setup');
  const [hud, setHud] = useState(INITIAL_HUD);
  const [spectatorHud, setSpectatorHud] = useState(null);
  const [countdown, setCountdown] = useState('');
  const [fps, setFps] = useState(60);
  const [results, setResults] = useState(null);
  const [roomState, setRoomState] = useState({ room: null, myId: null });
  const [pauseState, setPauseState] = useState({ open: false, isMp: false });
  const [hasGlb, setHasGlb] = useState(false);
  const [pendingGlb, setPendingGlb] = useState(null);
  const [hasMapGlb, setHasMapGlb] = useState(false);
  const [pendingMapGlb, setPendingMapGlb] = useState(null);
  const [isAdmin, setIsAdmin] = useState(() => {
    try {
      return sessionStorage.getItem('tra_admin') === '1';
    } catch {
      return false;
    }
  });
  const [toast, setToast] = useState('');
  const [auth, setAuth] = useState({ user: null, tok: null });
  const tokRef = useRef(auth.tok);
  tokRef.current = auth.tok;
  const [authChecked, setAuthChecked] = useState(false);
  const [dbConfigured, setDbConfigured] = useState(false);
  const [offlineBypass, setOfflineBypass] = useState(false);

  const showToast = useCallback((msg, ms = 3500) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    if (msg && ms) {
      toastTimerRef.current = setTimeout(() => setToast(''), ms);
    }
  }, []);

  const updateCfg = useCallback((patch) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      saveCfg(next);
      cfgRef.current = next;
      engineRef.current?.setConfig(next);
      if (engineRef.current?.state === 'garage') {
        engineRef.current.showPv();
      } else if (engineRef.current?.state === 'idle') {
        engineRef.current.refreshHeroCar();
      }
      return next;
    });
  }, []);

  useEffect(() => {
    Promise.all([restoreSession(), checkDatabaseStatus()]).then(([res, st]) => {
      setAuth(res);
      if (res.user?.username) {
        try {
          localStorage.setItem('tra_name', res.user.username);
        } catch {}
      }
      setDbConfigured(!!st.configured);
      setAuthChecked(true);
      engineRef.current?.setAuthToken(res.tok);
    });
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    const engine = new TypeRushEngine(canvasRef.current, {
      getCfg: () => cfgRef.current,
      onScreenChange: (s) => setScreen(s),
      onHudUpdate: (data) =>
        setHud((prev) => ({
          ...prev,
          ...data,
          leaderboard: data.leaderboard || prev.leaderboard,
        })),
      onSpectatorHud: (data) => setSpectatorHud(data),
      onCountdown: (c) => setCountdown(c),
      onResults: (r) => {
        setResults(r);
        if (r && !r.isMp && r.soloMeta && tokRef.current) {
          recordSoloRaceToDb(tokRef.current, { ...r.soloMeta, streak: loadDailyState().streak });
        }
      },
      onRoomUpdate: (room, myId) => setRoomState({ room, myId }),
      onToast: showToast,
      onFps: (f) => setFps(f),
      onPauseChange: (open, isMp) => {
        if (open === 'toggle') {
          setPauseState((prev) => ({ open: !prev.open, isMp }));
        } else {
          setPauseState({ open: !!open, isMp: !!isMp });
        }
      },
      onGlbChange: (v, pending) => {
        setHasGlb(v);
        setPendingGlb(pending || null);
      },
      onMapGlbChange: (v, pending) => {
        setHasMapGlb(v);
        setPendingMapGlb(pending || null);
      },
    });
    engineRef.current = engine;
    if (initialWatch) {
      engine.watchRoom(initialWatch);
    }
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [showToast]);

  const handleModeSelect = (m) => {
    if (m === 'mp') {
      setScreen('mp');
      return;
    }
    if (m === 'ai') {
      updateCfg({ tier: 'Mixed', bots: 6 });
    } else if (cfg.tier === 'Mixed') {
      updateCfg({ tier: 'Medium' });
    }
    setScreen('rsetup');
  };

  const openGarage = () => {
    engineRef.current?.enterGarage();
    setScreen('gar');
  };

  const closeGarage = () => {
    engineRef.current?.exitGarage();
    setScreen('setup');
  };

  return (
    <>
      <canvas ref={canvasRef} id="c" />

      {cfg.fps && <div id="fps">{fps} FPS</div>}
      {toast && <div className="toast">{toast}</div>}

      {screen === 'setup' && (
        !showSplash && authChecked && !auth.user && !offlineBypass && dbConfigured ? (
          <AuthGate
            dbConfigured={dbConfigured}
            onAuthSuccess={(res) => {
              setAuth(res);
              engineRef.current?.setAuthToken(res.tok);
            }}
            onContinueOffline={() => setOfflineBypass(true)}
          />
        ) : (
          <HomeSetup
            cfg={cfg}
            showSplash={showSplash}
            onDismissSplash={() => setShowSplash(false)}
            onQuickPlay={() => engineRef.current?.startSolo()}
            onModeSelect={handleModeSelect}
            onNavigate={(s) => (s === 'gar' ? openGarage() : setScreen(s))}
          />
        )
      )}

      {screen === 'rsetup' && (
        <RaceSetup
          cfg={cfg}
          updateCfg={updateCfg}
          onOpenTracks={() => setScreen('trkp')}
          onStart={() => engineRef.current?.startSolo()}
          onBack={() => setScreen('setup')}
        />
      )}

      {screen === 'trkp' && (
        <TrackSelect
          cfg={cfg}
          updateCfg={updateCfg}
          isAdmin={isAdmin}
          onSelectTrack={(trk) => updateCfg({ trk })}
          hasMapGlb={hasMapGlb}
          pendingMapGlb={pendingMapGlb}
          onLoadMapGlb={(file) => engineRef.current?.loadMapGlb(file)}
          onSelectSavedMap={async (rec, clearPending) => {
            if (!engineRef.current) return;
            if (clearPending) engineRef.current.pendingMapGlb = null;
            const full = rec.data ? rec : await getGlbMap(rec.id);
            if (full?.data) engineRef.current.loadMapBuffer(full.data, false);
          }}
          onClearMapGlb={() => engineRef.current?.clearMapGlb()}
          onToast={showToast}
          onBack={() => setScreen('setup')}
        />
      )}

      {screen === 'gar' && (
        <Garage
          cfg={cfg}
          updateCfg={updateCfg}
          isAdmin={isAdmin}
          hasGlb={hasGlb}
          pendingGlb={pendingGlb}
          onLoadGlb={(file) => engineRef.current?.loadGlb(file)}
          onSelectSavedGlb={async (rec, clearPending) => {
            if (!engineRef.current) return;
            if (clearPending) engineRef.current.pendingGlb = null;
            const full = rec.data ? rec : await getGlbModel(rec.id);
            if (full?.data) engineRef.current.loadGlbBuffer(full.data, false);
          }}
          onClearGlb={() => engineRef.current?.clearGlb()}
          onToast={showToast}
          onRaceNow={() => {
            engineRef.current?.exitGarage();
            engineRef.current?.startSolo();
          }}
          onDone={closeGarage}
        />
      )}

      {screen === 'sett' && (
        <Settings
          cfg={cfg}
          updateCfg={updateCfg}
          isAdmin={isAdmin}
          onToggleAdmin={(val) => {
            setIsAdmin(val);
            try {
              if (val) sessionStorage.setItem('tra_admin', '1');
              else sessionStorage.removeItem('tra_admin');
            } catch { }
          }}
          onDone={() => setScreen('setup')}
        />
      )}

      {screen === 'race' && (
        <Hud
          hud={hud}
          countdown={countdown}
          pauseState={pauseState}
          onTogglePause={() => engineRef.current?.toggleMenu()}
          onResume={() => {
            if (pauseState.isMp) setPauseState({ open: false, isMp: true });
            else engineRef.current?.setPause(false);
          }}
          onRestart={() => {
            engineRef.current?.setPause(false);
            engineRef.current?.startSolo();
          }}
          onQuit={() => engineRef.current?.quitRace()}
          onChar={(ch) => engineRef.current?.pushInputChar(ch)}
          onNitro={() => engineRef.current?.triggerNitro()}
        />
      )}

      {screen === 'res' && (
        <Results
          results={results}
          onAgain={() =>
            results?.isMp ? engineRef.current?.callRoom('room:rematch') : engineRef.current?.startSolo()
          }
          onBackToRoom={() => setScreen('room')}
          onHome={() => {
            if (results?.isMp) engineRef.current?.mpLeave();
            else {
              if (engineRef.current) engineRef.current.state = 'idle';
              setScreen('setup');
            }
          }}
        />
      )}

      {screen === 'mp' && (
        <MultiplayerLobby
          initialJoinCode={initialJoin ? initialJoin.toUpperCase().slice(0, 6) : ''}
          user={auth.user}
          onCreateRoom={(name) => engineRef.current?.createRoom(name)}
          onJoinRoom={(code, name) => engineRef.current?.joinRoom(code, name)}
          onWatchRoom={(code) => engineRef.current?.watchRoom(code)}
          onBack={() => setScreen('setup')}
        />
      )}

      {screen === 'watch' && (
        <SpectatorStage
          room={roomState.room}
          spectatorHud={spectatorHud}
          countdown={countdown}
          results={results}
          onExit={() => engineRef.current?.leaveWatch()}
        />
      )}

      {screen === 'room' && (
        <RoomScreen
          room={roomState.room}
          myId={roomState.myId}
          onCall={(ev, data) => engineRef.current?.callRoom(ev, data)}
          onLeave={() => engineRef.current?.mpLeave()}
          onToast={showToast}
        />
      )}

      {screen === 'prof' && (
        <ProfileScreen
          cfg={cfg}
          updateCfg={updateCfg}
          user={auth.user}
          tok={auth.tok}
          onAuthSuccess={(res) => {
            setAuth(res);
            engineRef.current?.setAuthToken(res.tok);
          }}
          onUserUpdate={(patch) => {
            setAuth((prev) => ({ ...prev, user: prev.user ? { ...prev.user, ...patch } : prev.user }));
          }}
          onSignOut={() => {
            setAuth({ user: null, tok: null });
            engineRef.current?.setAuthToken(null);
            try {
              localStorage.removeItem('tra_tok');
            } catch { }
          }}
          onOpenSocial={() => setScreen('soc')}
          onBack={() => setScreen('setup')}
        />
      )}

      {screen === 'lbp' && <LeaderboardScreen cfg={cfg} onBack={() => setScreen('setup')} />}

      {screen === 'soc' && (
        <SocialScreen
          cfg={cfg}
          updateCfg={updateCfg}
          user={auth.user}
          tok={auth.tok}
          onAccountDeleted={() => {
            setAuth({ user: null, tok: null });
            engineRef.current?.setAuthToken(null);
            try {
              localStorage.removeItem('tra_tok');
              localStorage.removeItem('tra_stats');
            } catch { }
            setScreen('prof');
          }}
          onBack={() => setScreen('prof')}
        />
      )}
    </>
  );
}
