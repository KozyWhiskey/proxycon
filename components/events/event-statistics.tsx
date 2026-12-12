'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { buildEventStats, commanderKey, isCommanderFormat, placeLabel, quickGameLabel, streakFor, type Result, type StatGame } from '@/lib/weekend';
import { encounterStats, inStatsFormat } from '@/lib/weekend-statistics';
import { DeckArt, PlayerAvatar } from './arena-ui';
import { displayDay } from '@/lib/display-day';
import { ManaDivider } from '@/components/ui/mana-identity';

type Place = { tournamentId: string; profileId: string; place: number | null; points: number; wins: number; losses: number; draws: number };
type Member = { id: string; name: string; color: string | null };
type Props = {
  event: { id: string; name: string; start_date: string | null; end_date: string | null };
  members: Member[];
  games: StatGame[];
  places: Place[];
  tournaments: { id: string; name: string; status: string }[];
  decks: { commander_name: string | null; partner_name: string | null; image_url?: string | null }[];
  matchTournaments: Record<string, string>;
  userId?: string | null;
  preview?: boolean;
};

type SeatView = {
  profileId: string;
  name: string;
  color: string | null;
  result: Result | null;
  bye: boolean;
  commander: string | null;
  gamesWon: number | null;
};

type MatchView = {
  id: string;
  playedOn: string;
  createdAt: string;
  gameType: string;
  tournament: boolean;
  bye: boolean;
  round: number | null;
  final: boolean;
  seats: SeatView[];
};

type DraftTotal = {
  id: string;
  name: string;
  color: string | null;
  drafts: number;
  matches: number;
  byes: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  gamesWon: number;
  gamesPlayed: number;
};

const draftSorts = ['points', 'matches', 'wins', 'games', 'drafts', 'name'] as const;
type DraftSort = typeof draftSorts[number];

const formats = [['commander', 'Commander'], ['tournament', 'Tournament matches'], ['team', 'Team games'], ['other', 'Other games']] as const;
const views = [['overview', 'Overview'], ['players', 'Players'], ['head-to-head', 'Head to head'], ['tournaments', 'Tournaments']] as const;

export function EventStatistics({ event, members, games, places, tournaments, decks, matchTournaments, userId, preview = false }: Props) {
  const router = useRouter();
  const query = useSearchParams();
  const rawView = query.get('view');
  const view = views.some(v => v[0] === rawView) ? rawView! : 'overview';
  const rawFormat = query.get('format');
  const drafted = games.some(g => g.tournament);
  const format = formats.some(f => f[0] === rawFormat) ? rawFormat! : (drafted ? 'tournament' : 'commander');
  const rawSort = query.get('sort');
  const sort: DraftSort = (draftSorts as readonly string[]).includes(rawSort || '') ? rawSort as DraftSort : 'points';
  const dir: 'asc' | 'desc' = query.get('dir') === 'asc' ? 'asc' : 'desc';
  const full = buildEventStats({ games, start: event.start_date, end: event.end_date, profiles: members.map(m => m.id), tournamentPlaces: places });
  const rawDay = query.get('day');
  const day = rawDay && full.days.includes(rawDay) ? rawDay : 'all';
  const rawPlayer = query.get('player');
  const explicitPlayer = rawPlayer === 'all' || members.some(m => m.id === rawPlayer) ? rawPlayer! : null;
  const player = explicitPlayer ?? (view === 'head-to-head' ? userId || 'all' : 'all');

  function statsHref(values: Record<string, string>) {
    const q = new URLSearchParams(query.toString());
    for (const [key, value] of Object.entries(values)) q.set(key, value);
    return (preview ? '/dev/weekend' : '/events/' + event.id + '/stats') + '?' + q.toString();
  }

  function change(key: string, value: string) {
    router.replace(statsHref({ [key]: value }), { scroll: false });
  }

  function setSort(key: DraftSort) {
    const next = sort === key ? (dir === 'asc' ? 'desc' : 'asc') : (key === 'name' ? 'asc' : 'desc');
    router.replace(statsHref({ sort: key, dir: next }), { scroll: false });
  }

  useEffect(() => {
    const id = window.location.hash.replace('#player-', '');
    if (window.location.hash.startsWith('#player-') && members.some(m => m.id === id)) {
      const q = new URLSearchParams(window.location.search);
      q.set('view', 'players');
      q.set('player', id);
      router.replace('/events/' + event.id + '/stats?' + q.toString(), { scroll: false });
    }
  }, [event.id, members, router]);

  const rawDraft = query.get('draft');
  const draft = rawDraft && tournaments.some(t => t.id === rawDraft) ? rawDraft : 'all';
  const knownDrafts = tournaments.filter(t => games.some(g => g.tournament && matchTournaments[g.matchId] === t.id));
  const dayGames = games.filter(g => day === 'all' || g.playedOn === day);
  const selected = dayGames.filter(g => inStatsFormat(g, format) && (format !== 'tournament' || draft === 'all' || matchTournaments[g.matchId] === draft));
  const ledger = groupMatches(selected, members);
  const weekendLedger = groupMatches(dayGames, members);
  const ranked = members.map(m => {
    const results = selected.filter(g => g.profileId === m.id).sort((a, b) => a.playedOn.localeCompare(b.playedOn) || a.createdAt.localeCompare(b.createdAt));
    const wins = results.filter(g => g.bye || g.result === 'win').length;
    return {
      ...m,
      results,
      wins,
      losses: results.filter(g => g.result === 'loss' && !g.bye).length,
      draws: results.filter(g => g.result === 'draw' && !g.bye).length,
      rate: results.length ? Math.round(wins / results.length * 100) : null,
      streak: streakFor(results.map(g => g.bye ? 'win' : g.result!)),
    };
  }).filter(p => p.results.length).sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name));
  const maxWins = Math.max(1, ...ranked.map(p => p.wins));
  const maxPlayed = Math.max(0, ...ranked.map(p => p.results.length));
  const leaders = ranked.filter(p => p.wins === maxWins);
  const mostPlayed = ranked.filter(p => p.results.length === maxPlayed);
  const scope = day === 'all' ? 'This event' : displayDay(day);
  const stats = buildEventStats({ games: dayGames, start: event.start_date, end: event.end_date, profiles: members.map(m => m.id), tournamentPlaces: [] });
  const pairs = encounterStats(dayGames).filter(r => player === 'all' || r.a === player || r.b === player);
  const tournamentName = (matchId: string) => tournaments.find(t => t.id === matchTournaments[matchId])?.name || null;
  const hrefFor = (match: MatchView) => match.tournament && matchTournaments[match.id]
    ? '/tournament/' + matchTournaments[match.id] + '/match/' + match.id
    : '/events/' + event.id + '/match/' + match.id;
  const shownDays = day === 'all' && full.days.length > 0 && full.days.length <= 8
    ? full.days
    : [...new Set(ledger.map(m => m.playedOn))].sort();
  const bestStreak = ranked.length ? Math.max(...ranked.map(p => p.streak.best)) : 0;
  const playedNames = mostPlayed.length > 2 ? mostPlayed.length + ' players' : mostPlayed.map(p => p.name).join(', ');
  const winningCommanders = stats.commanderByCommander.filter(c => c.name !== 'No commander' && c.wins > 0);
  const shownPlayers = ranked.filter(p => player === 'all' || p.id === player);
  const draftRows = format === 'tournament' ? draftTotals(ledger, members, id => matchTournaments[id]).sort((a, b) => compareDraft(a, b, sort, dir)) : [];
  const showDraftColumn = draft === 'all' && knownDrafts.length > 1;
  const showByes = draftRows.some(row => row.byes > 0);
  const openId = player !== 'all' && draftRows.some(row => row.id === player) ? player : null;
  const openMatches = openId ? ledger.filter(match => match.seats.some(seat => seat.profileId === openId)) : [];
  const draftMatchCount = ledger.filter(match => match.tournament && !match.bye).length;
  const draftGameCount = ledger.filter(match => match.tournament && !match.bye).reduce((sum, match) => {
    const played = match.seats.reduce((total, seat) => total + (seat.gamesWon || 0), 0);
    return played > 0 ? sum + played : sum;
  }, 0);
  const draftCount = new Set(ledger.map(match => matchTournaments[match.id]).filter(Boolean)).size;
  const draftFocus = view === 'overview' && format === 'tournament' && draftRows.length > 0;

  return (
    <main className="page arena-stats">
      <header className="arena-event-header">
        <div>
          <ManaDivider />
          <p className="eyebrow">{event.name} / Statistics</p>
          <h1>The weekend,<br /><em>in play.</em></h1>
        </div>
      </header>
      <div className="arena-tabs stats-section-nav" aria-label="Statistics section">
        {views.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => change('view', id)}>{label}</button>)}
      </div>
      {view !== 'tournaments' && (
        <div className="stats-filter-bar">
          {view !== 'head-to-head' && (
            <label className="grid gap-1">Format
              <select className="input" aria-label="Statistics format" value={format} onChange={e => change('format', e.target.value)}>
                {formats.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </label>
          )}
          {view !== 'head-to-head' && format === 'tournament' && knownDrafts.length > 0 && (
            <label className="grid gap-1">Draft
              <select className="input" aria-label="Draft" value={draft} onChange={e => change('draft', e.target.value)}>
                <option value="all">All drafts</option>
                {knownDrafts.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
          )}
          <label className="grid gap-1">Day
            <select className="input" value={day} onChange={e => change('day', e.target.value)}>
              <option value="all">Whole weekend</option>
              {full.days.map(d => <option key={d} value={d}>{displayDay(d)}</option>)}
            </select>
          </label>
          {(view === 'players' || view === 'head-to-head') && (
            <label className="grid gap-1">Player
              <select className="input" value={player} onChange={e => change('player', e.target.value)}>
                <option value="all">Everyone</option>
                {members.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      <p className="subtle">{view === 'tournaments' ? 'Whole event' : scope}</p>
      {(view === 'overview' || view === 'players') && !ranked.length && (
        <section className="panel">
          <h2>No results in this selection</h2>
          <p>Completed {formats.find(f => f[0] === format)?.[1].toLowerCase()} will appear here.</p>
          <Link href={'/events/' + event.id + '/play?mode=record'}>Record a finished game →</Link>
        </section>
      )}
      {draftFocus && (
        <section className="draft-totals" aria-label="Draft totals">
          <h2>Draft totals</h2>
          <p className="scorebook-summary">
            <span><strong>{draftCount}</strong> {draftCount === 1 ? 'draft' : 'drafts'}</span>
            <span><strong>{draftMatchCount}</strong> {draftMatchCount === 1 ? 'match' : 'matches'}</span>
            {draftGameCount > 0 && <span><strong>{draftGameCount}</strong> {draftGameCount === 1 ? 'game' : 'games'} played</span>}
          </p>
          <p className="draft-note">A win or bye is 3 points. A draw is 1. A final does not add points. Games are games won out of games played, including a final. A bye counts as a win.</p>
          <div className="draft-scroll">
            <table>
              <thead>
                <tr>
                  <SortHead label="Player" sortKey="name" active={sort} direction={dir} onSort={setSort} />
                  {showDraftColumn && <SortHead label="Drafts" sortKey="drafts" active={sort} direction={dir} onSort={setSort} />}
                  <SortHead label="Matches" sortKey="matches" active={sort} direction={dir} onSort={setSort} />
                  <SortHead label="Record" sortKey="wins" active={sort} direction={dir} onSort={setSort} />
                  {showByes && <th scope="col">Byes</th>}
                  <SortHead label="Points" sortKey="points" active={sort} direction={dir} onSort={setSort} />
                  <SortHead label="Games" sortKey="games" active={sort} direction={dir} onSort={setSort} />
                </tr>
              </thead>
              <tbody>
                {draftRows.map(row => (
                  <tr className={row.id === openId ? 'is-open' : undefined} key={row.id}>
                    <th scope="row">
                      <button type="button" className="draft-player" aria-expanded={row.id === openId} onClick={() => change('player', row.id === openId ? 'all' : row.id)}>
                        <PlayerAvatar name={row.name} color={row.color} small />
                        <span>{row.name}</span>
                      </button>
                    </th>
                    {showDraftColumn && <td>{row.drafts}</td>}
                    <td>{row.matches}</td>
                    <td>{row.wins}–{row.losses}–{row.draws}</td>
                    {showByes && <td>{row.byes}</td>}
                    <td>{row.points}</td>
                    <td>{row.gamesPlayed ? row.gamesWon + '/' + row.gamesPlayed : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {openId && (
            <div className="draft-detail">
              <h3>{memberName(members, openId)}</h3>
              <ul className="player-games">
                {openMatches.map(match => {
                  const seat = match.seats.find(item => item.profileId === openId);
                  const points = seat ? swissPoints(seat, match) : null;
                  return (
                    <li key={match.id}>
                      <Link href={hrefFor(match)}>
                        <span>{displayDay(match.playedOn)} · {matchKind(match, tournamentName(match.id))}</span>
                        <strong>{personalOutcome(openId, match)}</strong>
                        {points !== null && <small>{points === 1 ? '1 point' : points + ' points'}</small>}
                        {match.final && <small>Final · no match points</small>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>
      )}
      {view === 'overview' && ranked.length > 0 && (
        <div className={draftFocus ? 'draft-follow' : 'stats-layout'}>
          <section className="scorebook" aria-label="Games by day">
            <h2>Each day</h2>
            <p className="scorebook-summary">
              <span><strong>{ledger.length}</strong> {format === 'commander' ? (ledger.length === 1 ? 'pod' : 'pods') : (ledger.length === 1 ? 'match' : 'matches')}</span>
              <span><strong>{ranked.length}</strong> {ranked.length === 1 ? 'player' : 'players'}</span>
              <span>Most played{mostPlayed.length > 1 ? ' tied' : ''} · {playedNames}</span>
              <span>Best win streak · <strong>{bestStreak}</strong></span>
            </p>
            {shownDays.map(date => {
              const matches = ledger.filter(m => m.playedOn === date);
              return (
                <section className="score-day" key={date}>
                  <header>
                    <h3>{displayDay(date)}</h3>
                    <span>{dayCount(matches.length, format)}</span>
                  </header>
                  {matches.map(match => (
                    <Link className="score-match" href={hrefFor(match)} key={match.id}>
                      <p className="score-kicker">{matchKind(match, tournamentName(match.id))}</p>
                      <p className="score-headline">{winnerHeadline(match)}</p>
                      <ul className="score-seats">
                        {orderedSeats(match.seats).map(seat => (
                          <li className={'score-seat' + (seat.bye || seat.result === 'win' ? ' is-winner' : seat.result === 'draw' ? ' is-draw' : '')} key={seat.profileId}>
                            <PlayerAvatar name={seat.name} color={seat.color} small />
                            <span className="score-seat-name">
                              <strong>{seat.name}</strong>
                              {seat.commander && <small>{seat.commander}</small>}
                            </span>
                            <span className="score-seat-result">{resultWord(seat)}</span>
                          </li>
                        ))}
                      </ul>
                    </Link>
                  ))}
                </section>
              );
            })}
          </section>
          {!draftFocus && <div className="arena-stats-side">
            <section className="arena-ranking">
              <h2>Wins{leaders.length > 1 ? ' · leaders tied' : ''}</h2>
              <p className="subtle">Wins out of completed games. Tied players stay in name order.</p>
              {ranked.map(p => (
                <Link className="ranking-row" key={p.id} href={statsHref({ view: 'players', format, day, player: p.id })}>
                  <PlayerAvatar name={p.name} color={p.color} small />
                  <div className="ranking-name">
                    <strong>{p.name}</strong>
                    <div className="ranking-track"><span style={{ width: p.wins / maxWins * 100 + '%' }} /></div>
                  </div>
                  <span className="ranking-value">{p.wins} / {p.results.length}</span>
                  <span className="ranking-rate">{p.rate}%</span>
                </Link>
              ))}
            </section>
            {format === 'commander' && winningCommanders.length > 0 && (
              <section className="panel">
                <h2>Winning commanders</h2>
                {winningCommanders.map(c => (
                  <div className="commander-rank" key={c.name}>
                    <DeckArt src={decks.find(d => commanderKey(d.commander_name, d.partner_name) === c.name)?.image_url} name={c.name} />
                    <div>
                      <strong>{c.name}</strong>
                      <p>{countWord(c.wins, 'win')} · {countWord(c.losses, 'loss', 'losses')} · {countWord(selected.filter(g => g.commander === c.name).length, 'game')} played</p>
                    </div>
                  </div>
                ))}
              </section>
            )}
          </div>}
        </div>
      )}
      {view === 'players' && ranked.length > 0 && (
        <div className={'arena-player-grid' + (shownPlayers.length === 1 ? ' is-single' : '')}>
          {shownPlayers.map(p => {
            const commanders = [...new Set(p.results.map(g => g.commander).filter((c): c is string => Boolean(c && c !== 'No commander')))];
            const playerPlaces = places.filter(r => r.profileId === p.id);
            return (
              <article className="arena-player-card" id={'player-' + p.id} key={p.id}>
                <header>
                  <PlayerAvatar name={p.name} color={p.color} />
                  <div>
                    <Link href={'/players/' + p.id + '?event=' + event.id}><h2>{p.name}</h2></Link>
                    <p>{countWord(p.wins, 'win')} / {countWord(p.losses, 'loss', 'losses')} / {countWord(p.draws, 'draw')}</p>
                  </div>
                  <span className="player-rate-label">{p.rate}%</span>
                </header>
                <p className="player-streak">{day === 'all' ? 'Current streak' : 'Ending streak for this day'} {p.streak.current} · Best {p.streak.best}</p>
                {commanders.length > 0 && <p className="player-commanders">{commanders.length === 1 ? 'Commander' : 'Commanders'} · {commanders.join(' · ')}</p>}
                <ul className="player-games">
                  {p.results.map(g => {
                    const match = ledger.find(m => m.id === g.matchId);
                    const commander = match?.seats.find(s => s.profileId === p.id)?.commander;
                    return (
                      <li key={g.matchId}>
                        <Link href={match ? hrefFor(match) : '/events/' + event.id + '/match/' + g.matchId}>
                          <span>{displayDay(g.playedOn)}</span>
                          <strong>{match ? personalOutcome(p.id, match) : (g.bye ? 'Bye' : g.result)}</strong>
                          {match && <small>{matchKind(match, tournamentName(match.id))}{commanders.length > 1 && commander ? ' · ' + commander : ''}</small>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {playerPlaces.length > 0 && (
                  <div className="player-places">
                    <p>Places · Whole event</p>
                    {playerPlaces.map(r => (
                      <Link className="game-row" key={r.tournamentId} href={'/tournament/' + r.tournamentId}>
                        {tournaments.find(t => t.id === r.tournamentId)?.name}
                        <span>{r.place ? placeLabel(r.place) : r.points + ' points · places pending'}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
          {!shownPlayers.length && <p>No results for this player in this selection.</p>}
        </div>
      )}
      {view === 'head-to-head' && (
        <section className="panel">
          <h2>Head to head</h2>
          <p className="subtle">Commander counts wins in pods that included both players. Both losing or drawing awards neither a win. Tournament byes are excluded.</p>
          <div className="encounter-list">
            {pairs.map(r => {
              const shared = weekendLedger.filter(m => (m.tournament || isCommanderFormat(m.gameType)) && m.seats.some(s => s.profileId === r.a) && m.seats.some(s => s.profileId === r.b));
              return (
                <article className="encounter-card" key={r.a + r.b}>
                  <h3>{memberName(members, r.a)} <span className="subtle">vs</span> {memberName(members, r.b)}</h3>
                  <dl>
                    {(['commander', 'tournament'] as const).map(f => (
                      <div key={f}>
                        <dt>{f === 'commander' ? 'Commander' : 'Tournament matches'}</dt>
                        <dd>
                          <strong>{r[f].shared ? r[f].a + '–' + r[f].b : '—'}</strong>
                          <p>{r[f].shared} shared {f === 'commander' ? 'pods' : 'matches'}</p>
                          {r[f].shared > 0 && <p>{r[f].draws} draws · {r[f].neither} neither won</p>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {shared.length > 0 && (
                    <ul className="encounter-games">
                      {shared.map(match => (
                        <li key={match.id}>
                          <Link href={hrefFor(match)}>
                            <span>{displayDay(match.playedOn)} · {matchKind(match, tournamentName(match.id))}</span>
                            <strong>{winnerHeadline(match)}</strong>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
          {!pairs.length && <p>No shared results in this selection.</p>}
        </section>
      )}
      {view === 'tournaments' && (
        <section className="stats-tournaments">
          <h2>Tournament notebook · Whole event</h2>
          {tournaments.filter(t => t.status === 'completed' || places.some(p => p.tournamentId === t.id && (p.points > 0 || p.place))).map(t => {
            const rows = places.filter(p => p.tournamentId === t.id).sort((a, b) => (a.place || 999) - (b.place || 999) || b.points - a.points);
            const champion = rows.find(p => p.place === 1);
            return (
              <article className="panel" key={t.id}>
                <p className="eyebrow">{champion ? 'Winner' : 'Standings'}</p>
                <h3 className="score-headline">{champion ? memberName(members, champion.profileId) : 'Places pending'}</h3>
                <p><Link href={'/tournament/' + t.id}>{t.name}</Link> · {t.status === 'completed' ? 'Final placing' : 'Live Swiss standings · places pending'}</p>
                <p><Link href={statsHref({ view: 'overview', format: 'tournament', draft: t.id, day: 'all' })}>Totals for this draft</Link></p>
                {rows.map(p => {
                  const reported = reportedGames(games, p.profileId, t.id, matchTournaments);
                  return (
                    <p className="game-row" key={p.profileId}>
                      <span>{p.place ? placeLabel(p.place) + ' · ' : ''}{memberName(members, p.profileId)}</span>
                      <span>{p.points} match points · {p.wins}–{p.losses}–{p.draws}{reported.played ? ' · ' + countWord(reported.won, 'game') + ' won' : ''}</span>
                    </p>
                  );
                })}
              </article>
            );
          })}
          {!tournaments.some(t => t.status === 'completed' || places.some(p => p.tournamentId === t.id && p.points > 0)) && <p>No tournament results yet.</p>}
        </section>
      )}
    </main>
  );
}

function groupMatches(games: StatGame[], members: Member[]): MatchView[] {
  const people = new Map(members.map(m => [m.id, m]));
  const byMatch = new Map<string, StatGame[]>();
  for (const game of games) {
    const rows = byMatch.get(game.matchId);
    if (rows) rows.push(game);
    else byMatch.set(game.matchId, [game]);
  }
  return [...byMatch.values()].map(rows => {
    const first = rows[0];
    return {
      id: first.matchId,
      playedOn: first.playedOn,
      createdAt: first.createdAt,
      gameType: first.gameType,
      tournament: first.tournament,
      bye: first.bye,
      round: first.round ?? null,
      final: Boolean(first.final),
      seats: rows.map(row => {
        const person = people.get(row.profileId);
        const commander = row.commander && row.commander !== 'No commander' ? row.commander : null;
        return {
          profileId: row.profileId,
          name: person?.name || 'Player',
          color: person?.color ?? null,
          result: row.result,
          bye: row.bye,
          commander,
          gamesWon: row.gamesWon ?? null,
        };
      }),
    };
  }).sort((a, b) => a.playedOn.localeCompare(b.playedOn) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

function orderedSeats(seats: SeatView[]) {
  return [...seats].sort((a, b) => Number(b.bye || b.result === 'win') - Number(a.bye || a.result === 'win'));
}

function resultWord(seat: SeatView) {
  if (seat.bye) return 'Bye';
  if (seat.result === 'win') return 'Won';
  if (seat.result === 'draw') return 'Draw';
  if (seat.result === 'loss') return 'Lost';
  return '';
}

function matchKind(match: MatchView, tournamentName?: string | null) {
  const name = tournamentName ? ' · ' + tournamentName : '';
  if (match.bye) return 'Bye' + name;
  if (match.final) return 'Final' + name;
  if (match.round) return 'Round ' + match.round + name;
  if (match.tournament) return 'Tournament match' + name;
  return quickGameLabel(match.gameType);
}

function scoreSuffix(match: MatchView) {
  if (!match.tournament || match.bye || match.seats.length !== 2) return '';
  if (!match.seats.some(s => (s.gamesWon || 0) > 0)) return '';
  const winner = match.seats.find(s => s.result === 'win');
  const ordered = winner ? [winner, ...match.seats.filter(s => s !== winner)] : match.seats;
  return ' · ' + ordered.map(s => s.gamesWon || 0).join('–');
}

function winnerHeadline(match: MatchView) {
  const bye = match.seats.find(s => s.bye);
  if (bye) return bye.name + ' received a bye';
  const score = scoreSuffix(match);
  if (match.seats.every(s => s.result === 'draw')) return 'Draw' + score;
  const winners = match.seats.filter(s => s.result === 'win');
  if (winners.length === 1 && match.seats.length === 2) {
    const loser = match.seats.find(s => s !== winners[0]);
    return winners[0].name + ' defeated ' + (loser?.name || 'Player') + score;
  }
  if (winners.length) return winners.map(s => s.name).join(' & ') + ' won' + score;
  return 'No winner';
}

function personalOutcome(selfId: string, match: MatchView) {
  const self = match.seats.find(s => s.profileId === selfId);
  const others = match.seats.filter(s => s.profileId !== selfId);
  const score = scoreSuffix(match);
  if (!self || self.bye) return 'Bye';
  if (match.seats.every(s => s.result === 'draw')) return 'Draw with ' + joinNames(others.map(s => s.name)) + score;
  if (self.result === 'win') {
    const allies = others.filter(s => s.result === 'win');
    const foes = others.filter(s => s.result !== 'win');
    if (allies.length && foes.length) return 'Won with ' + joinNames(allies.map(s => s.name)) + ' against ' + joinNames(foes.map(s => s.name));
    if (foes.length === 1) return 'Defeated ' + foes[0].name + score;
    return 'Won against ' + joinNames(foes.map(s => s.name));
  }
  const winners = match.seats.filter(s => s.result === 'win');
  const rest = others.filter(s => s.result !== 'win');
  const lost = winners.length ? 'Lost to ' + joinNames(winners.map(s => s.name)) : 'Loss';
  return rest.length ? lost + ', with ' + joinNames(rest.map(s => s.name)) + score : lost + score;
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return names[0] + ' and ' + names[1];
  return names.slice(0, -1).join(', ') + ', and ' + names[names.length - 1];
}

function dayCount(count: number, format: string) {
  if (count === 0) {
    if (format === 'commander') return 'No Commander games';
    if (format === 'tournament') return 'No tournament matches';
    if (format === 'team') return 'No team games';
    return 'No other games';
  }
  if (format === 'commander') return count === 1 ? '1 pod' : count + ' pods';
  return count === 1 ? '1 match' : count + ' matches';
}

function memberName(members: Member[], id: string) {
  return members.find(m => m.id === id)?.name || 'Player';
}

function countWord(count: number, singular: string, plural = singular + 's') {
  return count + ' ' + (count === 1 ? singular : plural);
}

function SortHead({ label, sortKey, active, direction, onSort }: { label: string; sortKey: DraftSort; active: DraftSort; direction: 'asc' | 'desc'; onSort: (key: DraftSort) => void }) {
  const on = active === sortKey;
  return (
    <th scope="col" aria-sort={on ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(sortKey)}>
        {label}
        {on && <span aria-hidden="true">{direction === 'asc' ? ' ↑' : ' ↓'}</span>}
      </button>
    </th>
  );
}

function draftTotals(matches: MatchView[], members: Member[], tournamentOf: (matchId: string) => string | undefined): DraftTotal[] {
  const map = new Map<string, DraftTotal & { draftIds: Set<string> }>();
  const ensure = (id: string) => {
    let row = map.get(id);
    if (!row) {
      const person = members.find(member => member.id === id);
      row = { id, name: person?.name || 'Player', color: person?.color ?? null, drafts: 0, matches: 0, byes: 0, wins: 0, losses: 0, draws: 0, points: 0, gamesWon: 0, gamesPlayed: 0, draftIds: new Set() };
      map.set(id, row);
    }
    return row;
  };
  for (const match of matches) {
    if (!match.tournament) continue;
    const tournamentId = tournamentOf(match.id);
    for (const seat of match.seats) {
      const row = ensure(seat.profileId);
      if (tournamentId) row.draftIds.add(tournamentId);
      if (seat.bye) {
        if (!match.final) {
          row.byes += 1;
          row.wins += 1;
          row.points += 3;
        }
        continue;
      }
      row.matches += 1;
      if (seat.result === 'win') row.wins += 1;
      else if (seat.result === 'draw') row.draws += 1;
      else if (seat.result === 'loss') row.losses += 1;
      if (!match.final) {
        if (seat.result === 'win') row.points += 3;
        else if (seat.result === 'draw') row.points += 1;
      }
      const played = match.seats.reduce((total, other) => total + (other.gamesWon || 0), 0);
      if (played > 0) {
        row.gamesWon += seat.gamesWon || 0;
        row.gamesPlayed += played;
      }
    }
  }
  return [...map.values()]
    .map(({ draftIds, ...row }) => ({ ...row, drafts: draftIds.size }))
    .filter(row => row.matches + row.byes > 0);
}

function compareDraft(a: DraftTotal, b: DraftTotal, key: DraftSort, direction: 'asc' | 'desc') {
  const sign = direction === 'asc' ? 1 : -1;
  const diff = key === 'name' ? a.name.localeCompare(b.name)
    : key === 'matches' ? a.matches - b.matches
    : key === 'wins' ? a.wins - b.wins
    : key === 'games' ? a.gamesWon - b.gamesWon || a.gamesPlayed - b.gamesPlayed
    : key === 'drafts' ? a.drafts - b.drafts
    : a.points - b.points;
  return diff ? diff * sign : a.name.localeCompare(b.name);
}

function swissPoints(seat: SeatView, match: MatchView) {
  if (match.final) return null;
  if (seat.bye || seat.result === 'win') return 3;
  if (seat.result === 'draw') return 1;
  if (seat.result === 'loss') return 0;
  return null;
}

function reportedGames(games: StatGame[], profileId: string, tournamentId: string, matchTournaments: Record<string, string>) {
  const mine = games.filter(game => game.profileId === profileId && game.tournament && !game.bye && matchTournaments[game.matchId] === tournamentId);
  let won = 0;
  let played = 0;
  for (const game of mine) {
    const opponent = games.find(other => other.matchId === game.matchId && other.profileId !== profileId);
    const span = (game.gamesWon || 0) + (opponent?.gamesWon || 0);
    if (span > 0) {
      won += game.gamesWon || 0;
      played += span;
    }
  }
  return { won, played };
}
