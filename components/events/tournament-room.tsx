import {TableLabel} from '@/components/weekend/table-label';
import {OrientationLabel} from '@/components/weekend/orientation-label';
import {tableName, resultText} from '@/lib/weekend-view';
import { Button } from '@/components/ui/button';
import { AddPlayers } from '@/components/events/add-players';
import { addTournamentPlayer } from '@/app/weekend/actions';
import Link from 'next/link';
import { gamesWonFor, currentRound, matchPlayers, nameOf, recordsBeforeRound, standingsFor, type EventBoard } from '@/lib/event-board';
import { chartSeatCount, finalHasWinner, manualTieGroups, matchRecord, needsSeats, placeLabel, podForSeat, tournamentLabel, tournamentRoundPhase, type HistoryMatch } from '@/lib/weekend';
import {
  addSeat,
  clearPairings,
  joinTournament,
  postPairings,
  startRound,
} from '@/app/weekend/actions';
import { ActButton } from '@/components/weekend/act-button';
import { FinishForm } from '@/components/weekend/finish-form';
import { LiveSlip } from '@/components/weekend/live-slip';
import { MatchReporter } from '@/components/weekend/match-reporter';
import { RoundClock } from '@/components/weekend/round-clock';
import { SeatRandomizer } from '@/components/weekend/seat-randomizer';
import { SeatChart } from '@/components/weekend/seat-chart';
import { DropPlayerButton, RoundEditor, SealedSwap } from '@/components/weekend/tournament-tools';
import { GameStatus } from '@/components/events/arena-ui';
import { ManaIdentity } from '@/components/ui/mana-identity';
import { RoomDialog, MatchPages, RoomFocus, StandingsPages } from '@/components/events/arena-controls';

export function TournamentRoom({board,selected}:{board:EventBoard;selected?:string}){
  const id=board.event.id;const query={tournament:selected};
  const limited = board.tournaments.filter((tournament) =>
    ['set_draft', 'chaos_draft', 'cube', 'sealed', 'draft'].includes(tournament.format)
  );
  const featured = pickTournament(board, limited, query.tournament);

  return (
    <main className="page room-page arena-room">
      <header className="room-top">
        <div>
          <p className="eyebrow">House / Tournament room</p>
          <h1>{board.event.name}</h1>
          <p className="subtle mt-2">
            <Link prefetch={false} href={`/events/${id}`}>← Play</Link>
            {' · '}
            <Link href={`/events/${id}/manage`}>Event tools</Link>{' · '}<Link href="/events">Events</Link>
          </p>
        </div>
        <div className="room-top-actions"><RoomFocus /><Button asChild variant="outline"><Link href={`/events/${id}/tournaments/new`}>Create tournament</Link></Button></div>
      </header>

      {limited.length > 1 && (
        <nav className="room-switch" aria-label="Tournaments on this dashboard">
          {limited.filter(t=>t.status!=='completed').sort((a,b)=>Number(Boolean(b.field_locked))-Number(Boolean(a.field_locked))).map((tournament) => {
            const selected = featured?.id === tournament.id;
            return (
              <Link
                key={tournament.id}
                href={`/events/${id}/room?tournament=${tournament.id}`}
                aria-current={selected ? 'page' : undefined}
              >
                <span>{tournament.name}</span><small>{switchPhase(board, tournament).short}</small>
              </Link>
            );
          })}
        </nav>
      )}

      {limited.some(t=>t.status==='completed')&&<details className="room-finished-switch"><summary>Finished tournaments</summary><div className="action-row">{limited.filter(t=>t.status==='completed').map(t=><Link key={t.id} href={'/events/'+id+'/room?tournament='+t.id}>{t.name}</Link>)}</div></details>}
      {!featured && (
        <section className="empty-state">
          <h3>No tournament yet.</h3>
          <p>Create a draft, cube, or sealed to run from this screen. Quick games stay on the event Play page.</p>
          <Link className="text-link text-sm" href={`/events/${id}/tournaments/new`}>Create tournament →</Link>
        </section>
      )}

      {featured && <TournamentDesk board={board} eventId={id} tournamentId={featured.id} />}
    </main>
  );
}

function TournamentDesk({ board, eventId, tournamentId }: { board: EventBoard; eventId: string; tournamentId: string }) {
  const row = board.tournaments.find((item) => item.id === tournamentId);
  if (!row) return null;
  const roster = board.roster.filter((person) => person.tournament_id === tournamentId);
  const joined = roster.filter((person) => person.profile_id && !person.dropped);
  const mine = joined.find((person) => person.profile_id === board.userId);
  const round = currentRound(board, tournamentId);
  const posted = round.matches.length > 0 && round.matches.every((match) => !match.started_at);
  const started = round.matches.some((match) => match.started_at);
  const startedAt = round.matches.find((match) => match.started_at)?.started_at;
  const standings = standingsFor(board, tournamentId);
  const entering = round.round > 1 ? recordsBeforeRound(board, tournamentId, round.round) : null;
  const history = historyFor(board, tournamentId);
  const ties = row.status === 'completed' ? [] : manualTieGroups(standings, history);
  const finalMatch = board.matches.find((match) => match.tournament_id === tournamentId && match.is_final);
  const seatNumbers = roster.map((person) => person.draft_seat || 0);
  const seatCount = chartSeatCount(seatNumbers, joined.length);
  const seats = Array.from({ length: seatCount }, (_, index) => index + 1);
  const openNames = round.matches
    .filter((match) => match.started_at && matchPlayers(board, match.id).some((seat) => !seat.result))
    .sort((a,b)=>(a.table_number||0)-(b.table_number||0)).map((match) => tableName(match));
  const recent = board.matches
    .filter((match) => match.tournament_id === tournamentId && match.completed_at && !match.is_final && (match.round_number || 0) < round.round)
    .slice(0, 6);
  const prizeText = [row.prize_1st && `1st ${row.prize_1st}`, row.prize_2nd && `2nd ${row.prize_2nd}`, row.prize_3rd && `3rd ${row.prize_3rd}`].filter(Boolean).join(' · ');
  const seating = needsSeats(row.format) && round.round === 0 && row.status !== 'completed';
  const canRun = board.canManage && row.status !== 'completed';
  const showPost = canRun && !posted && (round.round === 0 || round.matches.every((match) => matchPlayers(board, match.id).every((seat) => seat.result))) && round.round < (row.max_rounds || 1);
  const showClock = started && row.status !== 'completed' && row.clock_round === round.round && row.clock_remaining_seconds != null && !finalMatch && round.matches.some(match => matchPlayers(board, match.id).some(seat => !seat.result));
  const showRoundActions = posted && canRun;
  const finalPlayers = finalMatch ? matchPlayers(board, finalMatch.id) : [];
  const finalWaiting = Boolean(finalMatch && !finalHasWinner(finalPlayers.map((seat) => seat.result)));
  const finalNeedsWinner = finalWaiting && finalPlayers.length > 0 && finalPlayers.every((seat) => seat.result);
  const finalStatus = finalNeedsWinner ? 'Final needs a winner' : 'Final in progress';
  const allReported = round.matches.length > 0 && round.matches.every(match => matchPlayers(board, match.id).length > 0 && matchPlayers(board, match.id).every(seat => seat.result));
  const readyToFinish = round.round >= (row.max_rounds || 1) && allReported && !finalWaiting;
  const unseated = joined.filter(person => !person.draft_seat);
  const completedTables = round.matches.filter(match => matchPlayers(board, match.id).length > 0 && matchPlayers(board, match.id).every(seat => seat.result)).length;
  const startedLabel = startedAt
    ? new Date(startedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' })
    : null;

  const postButton = showPost ? (
    <ActButton disabled={joined.length<2||(round.round===0&&needsSeats(row.format)&&unseated.length>0)} label={round.round ? 'Post next round' : 'Post pairings'} action={postPairings.bind(null, row.id)} />
  ) : null;

  const personalMatches = board.userId && !board.house
    ? [...(finalWaiting && finalMatch ? [finalMatch] : []), ...round.matches].filter((match) =>
        matchPlayers(board, match.id).some((seat) => seat.profile_id === board.userId && !seat.result)
      )
    : [];
  const mineStanding = board.userId ? standings.find((player) => player.profileId === board.userId) : null;
  const phase = tournamentRoundPhase({
    tournamentStatus: row.status,
    readyToFinish,
    started,
    posted,
    round: round.round,
    pausedAt: row.clock_paused_at,
    remainingSeconds: row.clock_remaining_seconds,
    clockRound: row.clock_round,
    clockAnchor: row.clock_anchor,
    durationMinutes: row.round_duration_minutes || 50,
  });
  const podium = row.status === 'completed'
    ? standings.filter((player) => player.place && player.place <= 3)
    : [];

  return (
    <>
      {personalMatches.length > 0 && (
        <section className="personal-games room-personal" aria-label="Your games">
          {personalMatches.map((match) => {
            const opponents = matchPlayers(board, match.id).filter((seat) => seat.profile_id !== board.userId);
            const opponentRecord = entering && opponents[0]?.participant_id ? matchRecord(entering.get(opponents[0].participant_id)) : '';
            const table = tableName(match);
            return (
              <LiveSlip
                key={match.id}
                href={`/tournament/${row.id}/match/${match.id}`}
                kicker={opponents.length ? table : 'Bye'}
                title={opponents.length ? opponents.map((seat) => seat.name).join(' / ') : 'You have the bye'}
                detail={`${match.is_final ? 'Final' : `Round ${match.round_number || round.round}`}${opponentRecord ? ` · Opponent ${opponentRecord}` : ''} · ${match.started_at ? 'In progress' : 'Pairings posted'}`}
                record={mineStanding ? `${mineStanding.points} points · ${mineStanding.wins}–${mineStanding.losses}–${mineStanding.draws}` : undefined}
                actionLabel={match.started_at ? 'Report result' : 'View match'}
              />
            );
          })}
        </section>
      )}
      <section className={`room-stage${round.round ? ' has-round' : ' is-setup'}${personalMatches.length ? ' has-personal' : ''}${phase.key === 'paused' || phase.key === 'elapsed' ? ' is-attention' : ''}`}>
          <header className="room-mast">
            <div className="room-mast-copy">
              <div className="room-round-heading">
              <p className="eyebrow">{tournamentLabel(row.format)}</p>
              <h2 className={round.round ? 'room-round' : 'room-setup-title'}>
                {finalWaiting ? 'Final' : round.round ? <>Round {round.round}<span className="room-of"> of {row.max_rounds}</span></> : row.name}
              </h2>
              <GameStatus state={finalWaiting?(finalNeedsWinner?'attention':'live'):phase.status}>{finalWaiting ? finalStatus : phase.label}</GameStatus>
              </div>
              <div className="room-round-details">
              <p className="room-status-line">
                <Link href={`/tournament/${row.id}`}>{row.name}</Link>
                {' · '}{joined.length} {joined.length === 1 ? 'player' : 'players'}
                {startedLabel ? ` · started ${startedLabel}` : ''}
              </p>
              {prizeText && <p className="room-prizes">{prizeText}</p>}
              {podium.length > 0 && (
                <p className="room-places-summary">
                  {podium.map((player) => `${placeLabel(player.place || 0)} ${player.name}`).join(' · ')}
                </p>
              )}
              </div>
              {round.round > 0 && row.status !== 'completed' && <div className="room-result-progress"><div className="arena-meter" role="progressbar" aria-label="Round results" aria-valuemin={0} aria-valuemax={Math.max(1, round.matches.length)} aria-valuenow={completedTables}><span style={{ width: `${completedTables / Math.max(1, round.matches.length) * 100}%` }} /></div><p className="room-note">{completedTables} / {round.matches.length} results in{openNames.length > 0 ? ` · Waiting on ${openNames.join(', ')}` : phase.key === 'ready' ? ' · Ready to finish' : ''}</p></div>}
              {round.round > 1 && <p className="room-note">Players with the same record are paired. The record under each name is what they brought into this round.</p>}
              {posted && <p className="room-note">Pairings are posted. Start the round when tables are ready.</p>}
              {seating && <p className="room-note">{joined.length<2?'Add at least two players. ':''}{joined.length===0?'Choose players to assemble the field.':unseated.length?'Needs a seat: '+unseated.map(p=>nameOf(board,p.profile_id)).join(', '):'Seats ready.'} Post pairings, then start round 1.</p>}
              {board.joined && canRun && !mine && !row.field_locked && (
                <div className="room-join"><ActButton label="Join tournament" action={joinTournament.bind(null, row.id)} /></div>
              )}
            </div>
            {showClock && (
              <div className="room-clock">
                <RoundClock
                  tournamentId={row.id}
                  durationMinutes={row.round_duration_minutes || 50}
                  anchor={row.clock_anchor}
                  pausedAt={row.clock_paused_at}
                  remainingSeconds={row.clock_remaining_seconds}
                  canControl={board.canManage}
                />
              </div>
            )}
            {showRoundActions && (
              <div className="room-mast-actions">
                <ActButton label={`Start round ${round.round}`} action={startRound.bind(null, row.id)} />
                <ActButton label="Clear pairings" variant="outline" action={clearPairings.bind(null, row.id)} />
              </div>
            )}
            {finalNeedsWinner && canRun && <Button asChild><a href={`#table-${finalMatch?.id}`}>Correct final result</a></Button>}
            {readyToFinish && canRun && <Button asChild><a href={`#finish-review-${row.id}`}>Review places and finish</a></Button>}
          </header>
        <div className="room-main">
          {canRun && row.field_locked && readyToFinish && (
            <section id={`finish-review-${row.id}`} tabIndex={-1} className="room-finish" aria-label="Finish tournament">
              <h3>Finish tournament</h3>
              <p className="subtle mb-4">All results are in. Lock places from the standings below.</p>
              <FinishForm
            allowFinal={!finalMatch}
                tournamentId={row.id}
                ranked={standings.map((player) => ({ id: player.id, name: player.name }))}
                tieGroups={ties}
                prizes={[row.prize_1st, row.prize_2nd, row.prize_3rd]}
                finalResult={finalPlayers.map((player) => ({ id: player.participant_id || '', result: player.result }))}
              />

            </section>
          )}

          {round.round === 0 && <div className="room-readiness"><span><strong>{joined.length}</strong> players</span>{needsSeats(row.format) && <span><strong>{unseated.length}</strong> unseated</span>}<span><strong>{row.max_rounds}</strong> rounds · {row.round_duration_minutes || 50} min</span><span>{row.pod_count === 2 ? 'Two pods · one leaderboard' : 'One field'}</span></div>}
          {canRun && !row.field_locked && <AddPlayers key={row.id} kind="tournament" players={board.members.filter(member => !joined.some(player => player.profile_id === member.id)).map(member => ({ id: member.id, name: member.name }))} action={addTournamentPlayer.bind(null, row.id)} />}
          {seating && (
            <div className="room-seat-board">
              <div className="room-seat-head">
                <p className="eyebrow">Seats</p>
                {board.canManage && (
                  <div className="room-toolbar" aria-label="Seat tools">
                    {postButton}
                    <ActButton label="Add seat" variant="outline" action={addSeat.bind(null, row.id)} />
                    <SeatRandomizer tournamentId={row.id} />
                  </div>
                )}
              </div>
              <div className={`room-pods${row.pod_count === 2 ? ' is-split' : ''}`}>
                {[1, ...(row.pod_count === 2 ? [2] : [])].map((pod) => {
                  const podSeats = seats.filter((number) => {
                    const holder = roster.find((person) => person.draft_seat === number);
                    if (row.pod_count !== 2) return true;
                    return (holder?.pod || podForSeat(2, number, seatCount)) === pod;
                  });
                  return (
                    <div key={pod} className="room-pod">
                      {row.pod_count === 2 && <h3>Pod {pod}</h3>}
                      <div className="room-seats">
                        <OrientationLabel tournamentId={row.id} pod={pod} label={(row.pod_orientations as Record<string,string>)?.[String(pod)]||''} canControl={board.canManage}/>
                        <SeatChart
                          canControl={board.canManage}
                          tournamentId={row.id}
                          seats={podSeats.map((number) => {
                            const holder = roster.find((person) => person.draft_seat === number);
                            const member = board.members.find((person) => person.id === holder?.profile_id);
                            return {
                              number,
                              isYou:holder?.profile_id===board.userId,
                              name: holder?.profile_id ? nameOf(board, holder.profile_id) : null,
                              participantId: holder?.profile_id ? holder.id : null,
                              color: member?.color || null,
                            };
                          })}
                          people={joined.map((person) => ({ participantId: person.id, name: nameOf(board, person.profile_id) }))}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {!seating && showPost && <div className="room-toolbar">{postButton}</div>}

          {(round.matches.length > 0 || finalMatch) && (
            <MatchPages key={`${row.id}-${round.round}`}>
              {finalMatch && <TableCard key={finalMatch.id} board={board} match={finalMatch} posted={false} final />}
              {[...round.matches].sort((a,b)=>(a.table_number||999)-(b.table_number||999)).map((match) => <TableCard key={match.id} board={board} match={match} posted={posted} entering={entering} />)}
            </MatchPages>
          )}

          {!seating && round.matches.length === 0 && !finalMatch && (
            <p className="room-note">No pairings posted.</p>
          )}

          {posted && round.round === 1 && !needsSeats(row.format) && canRun && <SealedSwap tournamentId={row.id} players={joined.map(person => ({ id: person.id, name: nameOf(board, person.profile_id) }))} />}
          {canRun && !row.field_locked && <details className="disclosure"><summary>Tournament settings</summary><div><RoundEditor tournamentId={row.id} rounds={row.max_rounds || 3} locked={false} pods={row.pod_count || 1} note={row.product_note || ''} bringing={Boolean(row.brought_by)} showPods={needsSeats(row.format) && round.matches.length === 0} prize1st={row.prize_1st || ''} prize2nd={row.prize_2nd || ''} prize3rd={row.prize_3rd || ''} duration={row.round_duration_minutes || 50} /></div></details>}
          {recent.length > 0 && (
            <details className="room-recent"><summary>Previous round results</summary>
              <h3>Recent results</h3>
              {recent.map((match) => {
                const players = matchPlayers(board, match.id);
                const bye = players.length === 1;
                return (
                  <p key={match.id}>
                    Round {match.round_number} · {tableName(match)} · {bye ? `${players[0]?.name} bye` : players.map((player) => `${player.name} ${player.result || ''}`).join(' · ')}
                  </p>
                );
              })}
            </details>
          )}
        </div>

        {(round.matches.length>0||row.status==='completed')&&<aside className="room-rail">
          <div className="room-standings">
            <h3>Standings</h3>
            <p>{row.status === 'completed' ? 'Final places' : 'Live standings'}</p>
            <StandingsPages key={row.id} headings={<thead>
                  <tr>
                    <th scope="col" aria-label={row.status === 'completed' ? 'Place' : 'Position'}>#</th>
                    <th scope="col">Player</th>
                    <th scope="col">Match points</th>
                    <th scope="col" aria-label="Match record: wins, losses, draws">W–L–D</th>
                    <th scope="col" className="minor">Game wins</th>
                    <th scope="col" className="minor" aria-label="Opponent match-win percentage">Opp. win %</th>
                  </tr>
                </thead>}>
                  {standings.map((player, index) => {
                    return (
                      <tr key={player.id} className={player.dropped ? 'is-dropped' : undefined}>
                        <td className="place">{player.place ? placeLabel(player.place) : index + 1}</td>
                        <td>
                          <span className="room-who">
                            <ManaIdentity color={board.members.find(member => member.id === player.profileId)?.color} size={14} />{player.name}{player.dropped ? ' · dropped' : ''}
                          </span>
                        </td>
                        <td className="pts">{player.points}</td>
                        <td className="rec">{matchRecord(player)}</td>
                        <td className="minor">{gamesWonFor(board, tournamentId, player.id)}</td>
                        <td className="minor">{player.wins+player.losses+player.draws-player.byes>0?Math.round(player.omw*1000)/10+'%':'—'}</td>
                      </tr>
                    );
                  })}
            </StandingsPages>
            {standings.length === 0 && <p>Nobody has joined.</p>}
          </div>

          {row.status === 'completed' && (
            <RoomDialog title="Final places & prizes" label="Final places & prizes"><div className="room-places">
              <p className="eyebrow">Tournament winner</p><h3>{standings.find(player => player.place === 1)?.name || 'Final places'}</h3>
              {standings.filter((player) => player.place).map((player) => {
                const prize = player.place === 1 ? row.prize_1st : player.place === 2 ? row.prize_2nd : player.place === 3 ? row.prize_3rd : null;
                return (
                  <p key={player.id}>
                    <span>{placeLabel(player.place || 0)}</span> {player.name}
                    {prize ? ` · ${prize}` : ''}
                  </p>
                );
              })}
            </div></RoomDialog>
          )}
        </aside>}
      </section>

      {(board.canManage) && (
        <RoomDialog title="Tournament tools" label="Tournament tools"><div className="room-quiet">

          {canRun && row.field_locked && !readyToFinish && !finalWaiting && (
            <details className="disclosure">
              <summary>End tournament early</summary>
              <div className="room-quiet-body">
                {openNames.length ? (
                  <p className="subtle">Report the current round before ending early. Still open: {openNames.join(', ')}.</p>
                ) : (
                  <FinishForm
                    allowFinal={allReported && !finalMatch}
                    tournamentId={row.id}
                    ranked={standings.map((player) => ({ id: player.id, name: player.name }))}
                    tieGroups={ties}
                    prizes={[row.prize_1st, row.prize_2nd, row.prize_3rd]}
                    finalResult={finalPlayers.map(player => ({ id: player.participant_id || '', result: player.result }))}
                    early
                  />
                )}
              </div>
            </details>
          )}
          <details className="disclosure">
            <summary>{row.status === 'completed' ? 'Players' : 'Drop a player'}</summary>
            <div className="room-quiet-body">
              {joined.map((person) => (
                <div key={person.id} className="room-player-row">
                  <span>{nameOf(board, person.profile_id)}{person.dropped ? ' · dropped' : ''}</span>
                  {!person.dropped && row.status !== 'completed' && (
                    <DropPlayerButton
                      tournamentId={row.id}
                      participantId={person.id}
                      name={nameOf(board, person.profile_id)}
                      consequence={posted
                        ? 'Posted pairings will be cleared. Post the round again after the drop.'
                        : [...round.matches, ...(finalMatch ? [finalMatch] : [])].some(match =>
                            match.started_at && matchPlayers(board, match.id).some(seat => seat.participant_id === person.id && !seat.result))
                          ? 'The open match will count as a loss for this player and a win for their opponent.'
                          : 'This player will leave the field. Played results stay.'}
                    />
                  )}
                </div>
              ))}
              {joined.length === 0 && <p className="room-note">Nobody has joined.</p>}
              <p className="room-quiet-links">
                <Link href={`/tournament/${row.id}`}>Tournament page</Link>
                <Link href={`/events/${eventId}`}>Event</Link>
              </p>
            </div>
          </details>
        </div></RoomDialog>
      )}
    </>
  );
}

function TableCard({
  board,
  match,
  posted,
  entering = null,
  final = false,
}: {
  board: EventBoard;
  match: EventBoard['matches'][number];
  posted: boolean;
  entering?: ReturnType<typeof recordsBeforeRound> | null;
  final?: boolean;
}) {
  const players = matchPlayers(board, match.id);
  const bye = players.length === 1;
  const brought = (participantId: string | null) => {
    if (!entering || !participantId || (match.round_number || 0) < 2) return undefined;
    return entering.get(participantId);
  };
  const left = brought(players[0]?.participant_id || null);
  const right = brought(players[1]?.participant_id || null);
  const reported = players.length > 0 && players.every((player) => player.result);
  const open = Boolean(match.started_at) && !bye && players.some((player) => !player.result);
  const yours = Boolean(board.userId && !board.house && players.some((player) => player.profile_id === board.userId && !player.result));
  const canReport = board.canManage && players.length >= 2 && (final || Boolean(match.started_at));
  const label = tableName(match);


  return (
    <article id={`table-${match.id}`} className={`room-table${open ? ' is-open' : ''}${reported ? ' is-settled' : ''}${bye ? ' is-bye' : ''}${yours ? ' is-yours' : ''}`}>
      <div className="room-table-top">
        <div><h3>{label}</h3>{board.canManage&&!bye&&<TableLabel matchId={match.id} label={match.table_label||''}/>}</div>
        <div className="room-table-flags">
          {final && <span className="room-rematch">Final</span>}
          {match.is_rematch && <span className="room-rematch">Rematch</span>}
          {bye && <GameStatus state={reported ? 'complete' : 'setup'}>Bye</GameStatus>}
          {!bye && open && <GameStatus state="live">Playing</GameStatus>}
          {!bye && reported && <GameStatus state="complete">Result recorded</GameStatus>}
          {!bye && !open && !reported && posted && <GameStatus state="setup">Not started</GameStatus>}
        </div>
      </div>
      {bye ? (
        <p className="room-bye"><span>{players[0]?.name || 'Player'}</span> has the bye{left ? ` · ${matchRecord(left)}` : ''}</p>
      ) : (
        <PlayerLine players={players} teams={false} scale="board" colors={Object.fromEntries(board.members.map(member => [member.id, member.color]))} records={[left, right]} />
      )}
      {!bye && left && right && left.points !== right.points && <p className="room-down">Playing down a score group</p>}
      {reported && !bye && (
        <p className="room-score">
          {resultText(players)}
        </p>
      )}
      {canReport && (
        <RoomDialog triggerId={`report-${match.id}`} nextReportId={board.matches.filter(m=>m.tournament_id===match.tournament_id&&m.id!==match.id&&(m.round_number===match.round_number||m.is_final)&&m.started_at&&matchPlayers(board,m.id).length===2&&matchPlayers(board,m.id).some(p=>!p.result)).sort((a,b)=>(a.table_number||999)-(b.table_number||999)).map(m=>`report-${m.id}`)[0]} title={`${match.is_final?label:`Round ${match.round_number} · ${label}`} · ${players.map(p => p.name).join(' vs ')}`} label={reported ? 'Correct result' : 'Report result'} kind={reported ? 'correct' : 'report'}>
          <MatchReporter
            matchId={match.id}
            showGamesWon
            tournament
            players={players.filter((player) => player.profile_id).map((player) => ({ id: player.profile_id!, name: player.name, result: player.result, gamesWon: player.games_won }))}
          />
        </RoomDialog>
      )}
    </article>
  );
}

function PlayerLine({
  players,
  teams,
  scale,
  colors,
  records,
}: {
  players: ReturnType<typeof matchPlayers>;
  teams: boolean;
  scale: 'board' | 'side';
  colors: Record<string, string | null>;
  records?: Array<{ wins: number; losses: number; draws: number; byes: number } | undefined>;
}) {
  if (players.length === 0) return <p className="room-bye">Open</p>;

  if (!teams && players.length === 2) {
    return (
      <p className={`room-matchup${scale === 'side' ? ' is-side' : ''}`}>
        <PlayerName player={players[0]} color={colors[players[0].profile_id || '']} record={records?.[0] ? matchRecord(records[0]) : undefined} />
        <span className="room-vs">VS</span>
        <PlayerName player={players[1]} color={colors[players[1].profile_id || '']} record={records?.[1] ? matchRecord(records[1]) : undefined} away />
      </p>
    );
  }

  return (
    <p className={scale === 'board' ? 'room-names' : 'room-names is-side'}>
      {players.map((player, index) => (
        <span key={player.id} className="room-name-chip">
          {index > 0 && <span className="room-vs">{teams ? '·' : 'vs'}</span>}
          <PlayerName player={player} color={colors[player.profile_id || '']} />
        </span>
      ))}
    </p>
  );
}

function PlayerName({
  player,
  away = false,
  color,
  record,
}: {
  player: ReturnType<typeof matchPlayers>[number];
  away?: boolean;
  color?: string | null;
  record?: string;
}) {
  return (
    <span className={`room-side${away ? ' is-away' : ''}${record ? ' has-record' : ''}`}>
      <span className="room-side-name"><ManaIdentity color={color} size={14} />{player.name}</span>
      {record ? <span className="room-side-record">{record}</span> : null}
    </span>
  );
}

function switchPhase(board: EventBoard, tournament: EventBoard['tournaments'][number]) {
  const round = currentRound(board, tournament.id);
  const posted = round.matches.length > 0 && round.matches.every((match) => !match.started_at);
  const started = round.matches.some((match) => match.started_at);
  const finalMatch = board.matches.find((match) => match.tournament_id === tournament.id && match.is_final);
  const finalists = finalMatch ? matchPlayers(board, finalMatch.id) : [];
  const finalWaiting = Boolean(finalMatch && !finalHasWinner(finalists.map((seat) => seat.result)));
  const finalNeedsWinner = finalists.length > 0 && finalists.every(seat => seat.result);
  const allReported = round.matches.length > 0 && round.matches.every((match) => {
    const seats = matchPlayers(board, match.id);
    return seats.length > 0 && seats.every((seat) => seat.result);
  });
  const readyToFinish = tournament.field_locked && round.round >= (tournament.max_rounds || 1) && allReported && !finalWaiting;
  const phase = tournamentRoundPhase({
    tournamentStatus: tournament.status,
    readyToFinish,
    started,
    posted,
    round: round.round,
    pausedAt: tournament.clock_paused_at,
    remainingSeconds: tournament.clock_remaining_seconds,
    clockRound: tournament.clock_round,
    clockAnchor: tournament.clock_anchor,
    durationMinutes: tournament.round_duration_minutes || 50,
  });
  return finalWaiting&&tournament.status!=='completed'?{...phase,status: finalNeedsWinner ? 'attention' as const : 'live' as const, label: finalNeedsWinner ? 'Final needs a winner' : 'Final in progress', short: finalNeedsWinner ? 'Final needs winner' : 'Final'}:phase;
}

function pickTournament(board: EventBoard, limited: EventBoard['tournaments'], requested?: string) {
  if (requested) {
    const chosen = limited.find((tournament) => tournament.id === requested);
    if (chosen) return chosen;
  }
  const live = limited.find((tournament) => {
    if (tournament.status === 'completed') return false;
    return currentRound(board, tournament.id).matches.some((match) => match.started_at && matchPlayers(board, match.id).some((seat) => !seat.result));
  });
  if (live) return live;
  return limited.find((tournament) => tournament.status !== 'completed' && tournament.field_locked)
    || limited.find((tournament) => tournament.status !== 'completed')
    || limited[0]
    || null;
}

function historyFor(board: EventBoard, tournamentId: string): HistoryMatch[] {
  const history: HistoryMatch[] = [];
  for (const match of board.matches.filter((item) => item.tournament_id === tournamentId && !item.is_final)) {
    const seats = matchPlayers(board, match.id).filter((seat) => seat.participant_id && seat.result);
    if (seats.length === 1) {
      history.push({ player1: seats[0].participant_id!, player2: null, result1: 'win', result2: null });
    } else if (seats.length >= 2 && seats[0].result && seats[1].result) {
      history.push({
        player1: seats[0].participant_id!,
        player2: seats[1].participant_id!,
        result1: seats[0].result,
        result2: seats[1].result,
      });
    }
  }
  return history;
}
