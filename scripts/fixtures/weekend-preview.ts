import type { EventBoard } from '@/lib/event-board';
function baseFixture(state = 'playing', count = 8): EventBoard { const eventId = '10000000-0000-4000-8000-000000000001', tid = '30000000-0000-4000-8000-000000000001'; const members = Array.from({ length: count }, (_, i) => ({ id: '20000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), name: ['Craig', 'Scott', 'Miko', 'Michael', 'Chris', 'Chris P', 'Rohan', 'Sid', 'Denny', 'Konrad', 'JJ', 'A player with a very long play name'][i % 12], color: i % 3 === 0 ? 'golgari' : null, role: 'player' })); const setup = state === 'setup'; const finished = state === 'finished'; const posted = state === 'posted'; const matches = setup ? [] : Array.from({ length: Math.floor(count / 2) }, (_, i) => ({ id: '40000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), tournament_id: tid, round_number: 1, table_number: i + 1, table_label: 'Table ' + (i + 1), game_type: 'set_draft', format_label: 'Set draft', started_at: posted ? null : new Date().toISOString(), completed_at: finished || (state === 'waiting' && i === 0) ? new Date().toISOString() : null, played_on: '2026-10-24', is_final: false, is_rematch: false, created_at: '2026-10-24T18:00:00Z' })); return { upgradeRequired: false, fetchedAt: new Date().toISOString(), userId: members[0].id, event: { id: eventId, name: 'ProxyCon House Weekend', start_date: '2026-10-22', end_date: '2026-10-25', invite_code: 'PREVIEW', is_active: true }, members, names: new Map(members.map(m => [m.id, m.name])), tournaments: [{ id: tid, prizes_enabled: false, starts_on: null, product_note: null, brought_by: null, invite_code: 'PREVIEW', name: 'Saturday draft', format: 'set_draft', status: finished ? 'completed' : setup ? 'pending' : 'active', field_locked: !setup, max_rounds: 3, pod_count: 1, round_duration_minutes: 50, clock_round: 1, clock_anchor: new Date().toISOString(), clock_paused_at: null, clock_remaining_seconds: 3000, prize_1st: 'A pack and bragging rights', prize_2nd: 'A pack', prize_3rd: null, pod_orientations: { '1': 'Kitchen end' }, finished_at: finished ? new Date().toISOString() : null }], roster: members.map((m, i) => ({ id: '50000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'), tournament_id: tid, profile_id: m.id, draft_seat: setup && i === count - 1 ? null : i + 1, pod: 1, dropped: false, place: finished ? i + 1 : null })), matches, seats: matches.flatMap((m, i) => [0, 1].map(side => ({ id: m.id + '-' + side, match_id: m.id, profile_id: members[i * 2 + side].id, participant_id: '50000000-0000-4000-8000-' + String(i * 2 + side + 1).padStart(12, '0'), result: finished || (state === 'waiting' && i === 0) ? side === 0 ? 'win' : 'loss' : null, games_won: finished ? side === 0 ? 2 : 1 : null, deck_id: null, team: null, seat_number: side + 1, finish_order: null }))), decks: [], prizes: [], joined: true, canManage: true, house: false }; }

function existingFixture(state='playing',count=8):EventBoard{const board=baseFixture(state==='mixed'?'playing':state,count);if(state==='mixed'){const past=baseFixture('finished',count);const tournamentId='30000000-0000-4000-8000-000000000002';const participantMap=new Map(past.roster.map((r,i)=>[r.id,'60000000-0000-4000-8000-'+String(i+1).padStart(12,'0')]));const matchMap=new Map(past.matches.map((m,i)=>[m.id,'70000000-0000-4000-8000-'+String(i+1).padStart(12,'0')]));board.tournaments.push({...past.tournaments[0],id:tournamentId,name:'Friday draft'});board.roster.push(...past.roster.map((r,i)=>({...r,id:participantMap.get(r.id)!,tournament_id:tournamentId,place:count-i})));board.matches.push(...past.matches.map(m=>({...m,id:matchMap.get(m.id)!,tournament_id:tournamentId,played_on:'2026-10-23'})));board.seats.push(...past.matches.flatMap((m,i)=>[0,1].map(side=>{const index=i+side*Math.floor(count/2);return {...past.seats[0],id:'past-'+i+'-'+side,match_id:matchMap.get(m.id)!,profile_id:board.members[index].id,participant_id:participantMap.get(past.roster[index].id)!,result:side===1?'win':'loss',games_won:side===1?2:1};})));}return board;}

function ledgerFixture(count = 8): EventBoard {
  const board = existingFixture('finished', count);
  const n = board.members.length;
  const add = (id: string, day: string, gameType: string, label: string, seats: { member: number; result: 'win' | 'loss' | 'draw'; commander?: string; partner?: string; team?: number }[]) => {
    const playable = seats.filter(seat => seat.member < n);
    if (playable.length < 2) return;
    board.matches.push({ ...board.matches[0], id, tournament_id: null, round_number: null, table_number: null, table_label: null, game_type: gameType, format_label: label, played_on: day, is_final: false, is_rematch: false, started_at: day + 'T18:00:00Z', completed_at: day + 'T20:00:00Z', created_at: day + 'T18:00:00Z' });
    playable.forEach((seat, index) => {
      const deckId = seat.commander ? id + '-deck-' + index : null;
      if (deckId && seat.commander) board.decks.push({ id: deckId, owner_id: board.members[seat.member].id, name: seat.commander, commander_name: seat.commander, partner_name: seat.partner || null, image_url: null });
      board.seats.push({ ...board.seats[0], id: id + '-' + index, match_id: id, profile_id: board.members[seat.member].id, participant_id: null, result: seat.result, games_won: null, deck_id: deckId, team: seat.team ?? null, seat_number: index + 1, finish_order: null });
    });
  };
  add('pod-fri', '2026-10-23', 'commander', 'Commander', [
    { member: 2, result: 'win', commander: 'Yuriko, the Tiger\'s Shadow' },
    { member: 0, result: 'loss', commander: 'Atraxa, Grand Unifier', partner: 'Thrasios, Triton Hero' },
    { member: 1, result: 'loss', commander: 'Korvold, Fae-Cursed King' },
    { member: 3, result: 'loss' },
  ]);
  add('pod-fri-draw', '2026-10-23', 'commander', 'Commander', [
    { member: 4, result: 'draw', commander: 'Tymna the Weaver' },
    { member: 5, result: 'draw', commander: 'Kraum, Ludevic\'s Opus' },
    { member: 6, result: 'draw' },
    { member: 7, result: 'draw', commander: 'Meren of Clan Nel Toth' },
  ]);
  add('cmd-sat', '2026-10-24', 'commander', 'Commander', [
    { member: 1, result: 'win', commander: 'Korvold, Fae-Cursed King' },
    { member: 0, result: 'loss', commander: 'Atraxa, Grand Unifier', partner: 'Thrasios, Triton Hero' },
    { member: 4, result: 'loss', commander: 'Tymna the Weaver' },
    { member: 6, result: 'loss', commander: 'Chulane, Teller of Tales' },
  ]);
  add('cmd-sun-duel', '2026-10-25', 'commander', 'Commander', [
    { member: 0, result: 'win', commander: 'Atraxa, Grand Unifier', partner: 'Thrasios, Triton Hero' },
    { member: 3, result: 'loss', commander: 'Wilhelt, the Rotcleaver' },
  ]);
  const sunday = [
    { member: 5, result: 'win' as const, commander: 'Kinnan, Bonder Prodigy' },
    { member: 2, result: 'loss' as const, commander: 'Yuriko, the Tiger\'s Shadow' },
    { member: 1, result: 'loss' as const, commander: 'Korvold, Fae-Cursed King' },
    { member: 7, result: 'loss' as const },
  ];
  if (n > 11) sunday.push({ member: 11, result: 'loss', commander: 'The Ur-Dragon' });
  add('cmd-sun-pod', '2026-10-25', 'cedh', 'cEDH', sunday);
  add('thg-sun', '2026-10-25', 'two_headed_giant', 'Two-Headed Giant', [
    { member: 0, result: 'win', team: 1 },
    { member: 1, result: 'win', team: 1 },
    { member: 2, result: 'loss', team: 2 },
    { member: 3, result: 'loss', team: 2 },
  ]);
  return board;
}

export function weekendFixture(state = 'playing', count = 8): EventBoard {
  if (state === 'ledger') return ledgerFixture(count);
  if (state !== 'drawn-final') return existingFixture(state, count);
  const board = baseFixture('finished', count);
  const [tournament] = board.tournaments;
  Object.assign(tournament, { status: 'active', max_rounds: 1, finished_at: null });
  for (const player of board.roster) player.place = null;
  const finalId = 'drawn-final';
  board.matches.push({ ...board.matches[0], id: finalId, round_number: 2, is_final: true, table_label: 'Final' });
  board.seats.push(...board.seats.slice(0, 2).map((seat) => ({
    ...seat, id: finalId + '-' + seat.id, match_id: finalId, result: 'draw', games_won: 1,
  })));
  return board;
}
