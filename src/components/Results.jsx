export default function Results({ results, onAgain, onBackToRoom, onHome }) {
  if (!results) return null;
  return (
    <div id="res" className="panel">
      <h1>{results.winnerText}</h1>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Racer</th>
            <th>WPM</th>
            <th>CPM</th>
            <th>Acc</th>
            <th>Time</th>
            <th>OK/Err</th>
            <th>Words</th>
          </tr>
        </thead>
        <tbody>
          {results.rows.map((a) => (
            <tr key={a.id + a.rank} className={a.id === results.myId ? 'me' : ''}>
              <td>{a.rank}</td>
              <td>
                {a.name}
                {a.isBot ? ' 🤖' : ''} {a.device === 'touch' ? '📱' : ''}
              </td>
              <td>{a.wpm}</td>
              <td>{Math.round(a.wpm * 5)}</td>
              <td>{a.accuracy}%</td>
              <td>
                {a.finishTimeMs != null ? (a.finishTimeMs / 1000).toFixed(1) + 's' : a.dnf ? 'DNF' : ''}
              </td>
              <td>
                {a.correct}/{a.errors}
              </td>
              <td>{Math.round(a.correct / 5)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="gr">
        <button onClick={onAgain}>{results.isMp ? 'Rematch' : 'Race again'}</button>
        {results.isMp && (
          <button className="g" onClick={onBackToRoom}>
            Back to room
          </button>
        )}
        <button className="g" onClick={onHome}>
          Home
        </button>
      </div>
    </div>
  );
}
