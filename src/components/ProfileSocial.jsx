import { useEffect, useState } from 'react';
import { AV, achievements, loadStats } from '../lib/shared';
import { getDailyTasks, loadDailyState } from '../lib/dailyTasks';
import {
  acceptFriendRequest,
  checkDatabaseStatus,
  deleteUserAccount,
  exportUserData,
  fetchLeaderboard,
  fetchSocialData,
  loginAccount,
  registerAccount,
  removeFriendship,
  saveAvatarToDb,
  saveUsername,
  sendFriendRequest,
} from '../lib/api';

export function ProfileScreen({ cfg, updateCfg, user, tok, onAuthSuccess, onUserUpdate, onSignOut, onOpenSocial, onBack }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dbConfigured, setDbConfigured] = useState(false);
  const [username, setUsername] = useState(() => {
    try {
      return localStorage.getItem('tra_name') || '';
    } catch {
      return '';
    }
  });
  const [msg, setMsg] = useState('');

  useEffect(() => {
    checkDatabaseStatus().then((s) => setDbConfigured(!!s.configured));
  }, []);

  useEffect(() => {
    if (user?.username) {
      setUsername(user.username);
      try {
        localStorage.setItem('tra_name', user.username);
      } catch {}
    }
  }, [user?.username]);

  const s = loadStats();
  const ach = achievements(s);
  const dailyState = loadDailyState();
  const dailyTasks = getDailyTasks(dailyState);

  const repLevel = Math.max(1, Math.floor((s.races * 2 + s.wins * 3 + dailyState.streak * 5) / 4) + 1);
  const garageLevel = Math.max(1, Math.floor(s.races / 3) + 1);
  const avgWpm = s.races ? Math.round(s.wpmSum / s.races) : 0;
  const avatar = AV[cfg?.av | 0] || AV[0];

  const handleSaveName = async () => {
    const clean = username.trim().slice(0, 16);
    if (!/^[A-Za-z0-9_ -]{3,16}$/.test(clean)) {
      setMsg('Username must be 3-16 characters.');
      return;
    }
    if (dbConfigured && user && tok) {
      try {
        const res = await saveUsername(tok, clean);
        setMsg(res.message);
        if (res.ok) {
          localStorage.setItem('tra_name', res.username);
          onUserUpdate?.({ username: res.username, nameChanged: true });
        }
        return;
      } catch {
        setMsg('Could not save username.');
        return;
      }
    }
    try {
      localStorage.setItem('tra_name', clean);
    } catch {}
    setMsg('Driver name locked!');
  };

  const handleLogin = async () => {
    try {
      const res = await loginAccount(email, password);
      onAuthSuccess(res);
      setMsg('Signed in!');
    } catch (e) {
      setMsg(e.message);
    }
  };

  const handleRegister = async () => {
    try {
      const res = await registerAccount(email, password, username);
      onAuthSuccess(res);
      setMsg('Account created!');
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <div id="prof" className="panel">
      <h1>Player Profile</h1>
      <div className="card" style={{ width: 'min(680px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 12 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 12,
                background: 'linear-gradient(135deg, var(--pk), #4f2bd6)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 30,
                border: '2px solid var(--cy)',
              }}
            >
              {avatar}
            </div>
            <div style={{ textAlign: 'left' }}>
              <span
                style={{
                  background: '#5dffa0',
                  color: '#07140d',
                  fontSize: 10,
                  fontWeight: 900,
                  padding: '2px 6px',
                  borderRadius: 2,
                }}
              >
                ONLINE
              </span>
              <div style={{ fontSize: 20, fontWeight: 900, color: '#fff', fontStyle: 'italic' }}>
                {username}
              </div>
              <div className="sub">
                Rep LV {repLevel} · Garage LV {garageLevel} · 🔥 {dailyState.streak} Day Streak
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="sub">BEST TYPING SPEED</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: 'var(--cy)' }}>{s.best} WPM</div>
          </div>
        </div>

        <b>Select Asphalt Avatar</b>
        <div className="gr">
          {AV.map((a, i) => (
            <button
              key={a}
              className={i === (cfg?.av | 0) ? '' : 'g'}
              style={{ fontSize: 20, padding: '8px 12px' }}
              onClick={async () => {
                updateCfg?.({ av: i });
                if (user && tok) {
                  try {
                    await saveAvatarToDb(tok, AV[i]);
                  } catch {}
                }
                setMsg('Avatar updated!');
              }}
            >
              {a}
            </button>
          ))}
        </div>

        {user?.nameChanged || (!user && username) ? (
          <div className="row" style={{ justifyContent: 'space-between', padding: '8px 12px', background: 'rgba(255,255,255,0.04)', borderRadius: 8 }}>
            <span>🔒 Driver Name (permanent)</span>
            <b style={{ color: 'var(--cy)' }}>{user?.username || username}</b>
          </div>
        ) : (
          <div className="gr">
            <input
              type="text"
              maxLength={16}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="New driver name (3-16 chars, 1 change allowed)"
              style={{ flex: 1 }}
            />
            <button onClick={handleSaveName}>Change Name (1 left)</button>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
          <div className="asphalt-meta-box">
            Best WPM
            <b>{s.best}</b>
          </div>
          <div className="asphalt-meta-box">
            Avg WPM
            <b>{avgWpm}</b>
          </div>
          <div className="asphalt-meta-box">
            Best Accuracy
            <b>{s.bestAcc}%</b>
          </div>
          <div className="asphalt-meta-box">
            Races / Wins
            <b>
              {s.races} / {s.wins}
            </b>
          </div>
          <div className="asphalt-meta-box">
            Daily Streak
            <b>🔥 {dailyState.streak}d</b>
          </div>
          <div className="asphalt-meta-box">
            Chars Typed
            <b>{s.chars}</b>
          </div>
        </div>

        <b>Daily Tasks (Earn Streak &amp; Leaderboard Rank)</b>
        <div style={{ display: 'grid', gap: 8 }}>
          {dailyTasks.map((t) => (
            <div
              key={t.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '8px 12px',
                borderRadius: 8,
                background: t.done ? 'rgba(93, 255, 160, 0.12)' : 'rgba(255,255,255,0.04)',
                border: `1px solid ${t.done ? 'var(--ok)' : '#3a3470'}`,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#fff' }}>
                  {t.done ? '✅ ' : '⏳ '}
                  {t.title}
                </div>
                <div className="sub">{t.desc}</div>
              </div>
              <b style={{ color: t.done ? 'var(--ok)' : 'var(--cy)', fontSize: 13 }}>
                {t.progress}/{t.target}
              </b>
            </div>
          ))}
        </div>

        <b>Achievements</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 6 }}>
          {ach.map((x) => (
            <div key={x.n} className="row">
              {x.ok ? '🏆' : '🔒'} {x.n}
            </div>
          ))}
        </div>

        <b>Cloud Account</b>
        {!dbConfigured ? (
          <span className="sub">Cloud sync is currently offline.</span>
        ) : user ? (
          <button
            className="g"
            onClick={() => {
              onSignOut();
              setMsg('Signed out');
            }}
          >
            Sign out ({user.email})
          </button>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            <div className="gr">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                style={{ flex: 1 }}
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (6+ chars)"
                style={{ flex: 1 }}
              />
            </div>
            <div className="gr">
              <button style={{ flex: 1 }} onClick={handleLogin}>
                Sign in
              </button>
              <button className="g" style={{ flex: 1 }} onClick={handleRegister}>
                Create account
              </button>
            </div>
          </div>
        )}

        {msg && <span className="sub">{msg}</span>}
        <div className="gr">
          <button className="g" style={{ flex: 1 }} onClick={onOpenSocial}>
            Friends &amp; Data
          </button>
          <button className="g" style={{ flex: 1 }} onClick={onBack}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

const LB_MODES = [
  ['all', 'All Modes'],
  ['passage', 'Passage'],
  ['timed', 'Timed'],
];

const LB_DIFFS = [
  ['all', 'All'],
  ['easy', 'Easy'],
  ['medium', 'Medium'],
  ['hard', 'Hard'],
  ['expert', 'Expert'],
];

export function LeaderboardScreen({ cfg, onBack }) {
  const [rows, setRows] = useState(null);
  const [dbConfigured, setDbConfigured] = useState(false);
  const [mode, setMode] = useState('all');
  const [difficulty, setDifficulty] = useState('all');

  const s = loadStats();
  const daily = loadDailyState();
  let driverName = 'You';
  try {
    driverName = localStorage.getItem('tra_name') || 'You';
  } catch {}
  const myAvatar = AV[cfg?.av | 0] || AV[0];

  const localEntry = {
    username: driverName,
    avatar: myAvatar,
    best_wpm: s.best,
    avg_accuracy: null,
    races: s.races,
    wins: s.wins,
    streak: daily.streak,
    isMe: true,
  };

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    checkDatabaseStatus().then((st) => {
      if (cancelled) return;
      setDbConfigured(!!st.configured);
      if (!st.configured) {
        setRows([]);
        return;
      }
      fetchLeaderboard({ mode, difficulty })
        .then((data) => {
          if (!cancelled) setRows(data);
        })
        .catch(() => {
          if (!cancelled) setRows([]);
        });
    });
    return () => {
      cancelled = true;
    };
  }, [mode, difficulty]);

  const showLocalFallback = mode === 'all' && difficulty === 'all';
  const combined = [
    ...(rows || []).map((r) => {
      const isMe = r.username === driverName;
      return {
        ...r,
        streak: isMe ? Math.max(r.streak ?? 0, daily.streak || 0) : r.streak ?? 0,
        isMe,
      };
    }),
    ...(showLocalFallback && rows && !rows.some((r) => r.username === driverName) ? [localEntry] : []),
  ].sort((a, b) => b.best_wpm - a.best_wpm || (b.wins || 0) - (a.wins || 0) || (b.streak || 0) - (a.streak || 0));

  return (
    <div id="lbp" className="panel">
      <div className="lb-header">
        <h1>Leaderboard</h1>
        <div className="lb-filters">
          <div className="lb-tabs" role="tablist" aria-label="Race mode">
            {LB_MODES.map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`lb-tab${mode === val ? ' active' : ''}`}
                onClick={() => setMode(val)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="lb-tabs" role="tablist" aria-label="Difficulty">
            {LB_DIFFS.map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`lb-tab${difficulty === val ? ' active' : ''}`}
                onClick={() => setDifficulty(val)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="card" style={{ width: 'min(700px, 100%)' }}>
        {rows === null ? (
          <span className="sub">Loading…</span>
        ) : combined.length === 0 ? (
          <span className="sub">No races recorded for this mode yet.</span>
        ) : (
          <table style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>#</th>
                <th>Racer</th>
                <th>Best</th>
                <th>Accuracy</th>
                <th>Streak</th>
                <th>Races</th>
                <th>Wins</th>
              </tr>
            </thead>
            <tbody>
              {combined.map((x, i) => (
                <tr key={x.username + i} className={x.isMe ? 'me' : ''}>
                  <td>{i + 1}</td>
                  <td>
                    {x.avatar || '🏎️'} {x.username}
                  </td>
                  <td>{x.best_wpm} wpm</td>
                  <td>{x.avg_accuracy != null ? `${x.avg_accuracy}%` : '—'}</td>
                  <td>🔥 {x.streak || 0}</td>
                  <td>{x.races}</td>
                  <td>{x.wins}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!dbConfigured && (
          <span className="sub">
            Complete Daily Tasks to grow your 🔥 Streak and climb the leaderboard.
          </span>
        )}
        <button className="g" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}

export function SocialScreen({ cfg, updateCfg, user, tok, onAccountDeleted, onBack }) {
  const [data, setData] = useState(null);
  const [friendName, setFriendName] = useState('');
  const [msg, setMsg] = useState('');
  const [delArm, setDelArm] = useState(false);

  const reload = async () => {
    if (!user || !tok) return;
    try {
      setData(await fetchSocialData(tok));
    } catch {
      setMsg('Could not load friends.');
    }
  };

  useEffect(() => {
    reload();
  }, [user, tok]);

  const nn = (id) => {
    const p = data?.profilesById?.[id];
    return p ? `${p.avatar || ''} ${p.username}` : 'Unknown';
  };

  return (
    <div id="soc" className="panel">
      <h1>Social</h1>
      <div className="card">
        <b>Avatar</b>
        <div className="gr">
          {AV.map((a, i) => (
            <button
              key={a}
              className={i === (cfg.av | 0) ? '' : 'g'}
              onClick={async () => {
                updateCfg({ av: i });
                if (user && tok) {
                  try {
                    await saveAvatarToDb(tok, AV[i]);
                  } catch {}
                }
                setMsg('Avatar saved.');
              }}
            >
              {a}
            </button>
          ))}
        </div>

        {!user ? (
          <span className="sub">Sign in (Profile screen) to use friends, data export and account deletion.</span>
        ) : data ? (
          <>
            <label>
              Add friend by username
              <input type="text" maxLength={16} value={friendName} onChange={(e) => setFriendName(e.target.value)} />
            </label>
            <button
              onClick={async () => {
                try {
                  setMsg(await sendFriendRequest(tok, friendName));
                  setFriendName('');
                  reload();
                } catch {
                  setMsg('Network error');
                }
              }}
            >
              Send request
            </button>

            {data.incoming.length > 0 && (
              <>
                <b>Requests</b>
                {data.incoming.map((id) => (
                  <div key={id} className="row" style={{ justifyContent: 'space-between' }}>
                    <span>{nn(id)}</span>
                    <span>
                      <button
                        className="sm"
                        onClick={async () => {
                          await acceptFriendRequest(tok, id);
                          setMsg('Friend added.');
                          reload();
                        }}
                      >
                        Accept
                      </button>{' '}
                      <button
                        className="g sm"
                        onClick={async () => {
                          await removeFriendship(tok, id);
                          setMsg('Removed.');
                          reload();
                        }}
                      >
                        Decline
                      </button>
                    </span>
                  </div>
                ))}
              </>
            )}

            <b>Friends</b>
            {data.friends.length ? (
              data.friends.map((id) => (
                <div key={id} className="row" style={{ justifyContent: 'space-between' }}>
                  <span>{nn(id)}</span>
                  <button
                    className="g sm"
                    onClick={async () => {
                      await removeFriendship(tok, id);
                      setMsg('Removed.');
                      reload();
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))
            ) : (
              <span className="sub">No friends yet.</span>
            )}

            <b>Friends leaderboard</b>
            {data.leaderboard.length ? (
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Player</th>
                    <th>Best WPM</th>
                    <th>Races</th>
                  </tr>
                </thead>
                <tbody>
                  {data.leaderboard.map((x, i) => (
                    <tr key={x.username + i}>
                      <td>{i + 1}</td>
                      <td>
                        {x.avatar || ''} {x.username}
                      </td>
                      <td>{x.best_wpm}</td>
                      <td>{x.races}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <span className="sub">No ranked races among you and your friends yet.</span>
            )}

            <b>Your data</b>
            <button
              className="g"
              onClick={async () => {
                try {
                  await exportUserData(tok);
                  setMsg('Exported.');
                } catch {
                  setMsg('Network error');
                }
              }}
            >
              Export my data (JSON)
            </button>
            <button
              className="g"
              onClick={async () => {
                if (!delArm) {
                  setDelArm(true);
                  setTimeout(() => setDelArm(false), 8000);
                  setMsg('This permanently deletes your account, profile, race history and friendships.');
                  return;
                }
                try {
                  const r = await deleteUserAccount(tok);
                  setDelArm(false);
                  if (r.ok) onAccountDeleted();
                  else setMsg(`Deletion failed (${r.status}).`);
                } catch {
                  setMsg('Network error');
                }
              }}
            >
              {delArm ? 'Click again to permanently delete' : 'Delete my account'}
            </button>
          </>
        ) : null}

        {msg && <span className="sub">{msg}</span>}
        <button className="g" onClick={onBack}>
          Back
        </button>
      </div>
    </div>
  );
}
