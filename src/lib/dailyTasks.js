const DAILY_KEY = 'tra_daily_v1';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function yesterdayStr() {
  const d = new Date(Date.now() - 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function loadDailyState() {
  const today = todayStr();
  let state = {
    date: today,
    racesToday: 0,
    bestWpmToday: 0,
    bestAccToday: 0,
    streak: 0,
    lastStreakDate: '',
    streakPoints: 0,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(DAILY_KEY));
    if (saved) {
      state = { ...state, ...saved };
      if (state.date !== today) {
        // New day: reset daily counters, keep streak if yesterday was completed
        if (state.lastStreakDate && state.lastStreakDate !== yesterdayStr() && state.lastStreakDate !== today) {
          state.streak = 0;
        }
        state.date = today;
        state.racesToday = 0;
        state.bestWpmToday = 0;
        state.bestAccToday = 0;
      }
    }
  } catch {}
  return state;
}

export function saveDailyState(state) {
  try {
    localStorage.setItem(DAILY_KEY, JSON.stringify(state));
  } catch {}
}

export function getDailyTasks(state = loadDailyState()) {
  return [
    {
      id: 'races',
      title: 'Daily Warmup',
      desc: 'Complete 2 races today',
      progress: Math.min(2, state.racesToday),
      target: 2,
      done: state.racesToday >= 2,
    },
    {
      id: 'wpm',
      title: 'Speed Demon',
      desc: 'Reach 45+ WPM in a race today',
      progress: Math.min(45, Math.round(state.bestWpmToday)),
      target: 45,
      done: state.bestWpmToday >= 45,
    },
    {
      id: 'acc',
      title: 'Precision Driver',
      desc: 'Finish with 95%+ accuracy today',
      progress: Math.min(95, Math.round(state.bestAccToday)),
      target: 95,
      done: state.bestAccToday >= 95,
    },
  ];
}

export function recordRaceForDaily(wpm, acc) {
  const state = loadDailyState();
  const today = todayStr();
  state.racesToday += 1;
  state.bestWpmToday = Math.max(state.bestWpmToday, Math.round(wpm));
  state.bestAccToday = Math.max(state.bestAccToday, Math.round(acc));

  const tasks = getDailyTasks(state);
  const allDone = tasks.every((t) => t.done);
  if (allDone && state.lastStreakDate !== today) {
    state.streak = state.lastStreakDate === yesterdayStr() ? state.streak + 1 : 1;
    state.lastStreakDate = today;
    state.streakPoints += 100;
  }
  saveDailyState(state);
  return { state, tasks, allDone };
}
