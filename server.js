const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 4173);
const ROOT = path.join(__dirname, 'public');
const games = new Map();
const streams = new Map();


function id(bytes = 8) { return crypto.randomBytes(bytes).toString('hex'); }
function code() { return String(Math.floor(100000 + Math.random() * 900000)); }
const bankDirectory = path.join(__dirname, 'data', 'question-bank');
const questionBank = fs.readdirSync(bankDirectory).filter(file => file.endsWith('.json')).sort()
  .flatMap(file => require(path.join(bankDirectory, file)));
const pictionaryCards = Array.from({ length: 20 }, (_, index) => `card-${String(index + 1).padStart(2, '0')}.svg`);
const categories = [...new Set(questionBank.map(q => q.category))].sort();
const difficulties = ['Easy', 'Medium', 'Hard'];
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function makeQuestions(triviaCount, pictionaryCount, category = 'all', difficulty = 'Mixed', customQuestions = null) {
  const pool = customQuestions || questionBank;
  const eligible = pool.filter(q => (category === 'all' || category === 'custom' || q.category === category) && (difficulty === 'Mixed' || q.difficulty === difficulty));
  const chosen = shuffle(eligible).slice(0, triviaCount);
  let triviaOrdinal = 0;
  const trivia = chosen.map(q => {
    const options = shuffle(q.options);
    return { type: 'trivia', number: q.id, ordinal: ++triviaOrdinal, total: triviaCount, category: q.category, topic: q.topic, difficulty: q.difficulty, text: q.text, options, correct: options.indexOf(q.options[q.correct]) };
  });
  let picOrdinal = 0;
  const cards = shuffle(pictionaryCards).slice(0, pictionaryCount).map((file, index) => ({
    type: 'pictionary', number: index + 1, ordinal: ++picOrdinal, total: pictionaryCount, category: 'Pictionary', text: 'Solve the picture clue with your team.',
    image: `/pictionary/${encodeURIComponent(file)}`,
  }));
  return shuffle([...trivia, ...cards]);
}
function cleanGame(game, reveal = false, hostView = false) {
  if (!game) return null;
  const current = game.questions[game.questionIndex];
  return {
    code: game.code, status: game.status, mode: game.mode, hostName: game.hostName, joinUrl: game.joinUrl,
    questionIndex: game.questionIndex, duration: game.duration, endsAt: game.endsAt,
    remainingMs: game.status === 'question' && current?.type === 'trivia' && game.endsAt ? Math.max(0, game.endsAt - Date.now()) : null,
    triviaCount: game.triviaCount, pictionaryCount: game.pictionaryCount, category: game.category, customGameName: game.customGameName, difficulty: game.difficulty,
    fastestResponse: reveal ? game.fastestResponse : null,
    correctAnswer: reveal ? game.correctAnswer : null,
    roundResults: reveal ? game.roundResults : null,
    pictionaryWinner: game.pictionaryWinner ? (() => {
      const player = game.players.get(game.pictionaryWinner);
      const response = player?.responses[game.questionIndex];
      return player && response ? { playerId: player.id, label: game.mode === 'team' ? player.team : player.name, text: response.text, milliseconds: player.responseMs[game.questionIndex] } : null;
    })() : null,
    questions: game.questions.map((q, i) => ({ type: q.type, number: q.number, ordinal: q.ordinal, total: q.total, category: q.category, topic: q.topic, difficulty: q.difficulty, text: q.text, image: q.image, options: q.options, ...(reveal && i === game.questionIndex && q.correct !== undefined ? { correct: q.correct } : {}) })),
    players: [...game.players.values()].map(p => ({
      id: p.id, name: p.name, team: p.team, leader: Boolean(p.leader), score: p.score,
      answered: p.answers[game.questionIndex] !== undefined,
      scored: Boolean(p.awarded[game.questionIndex]) || Boolean(current?.type === 'trivia' && p.answers[game.questionIndex] === current.correct),
      answer: reveal ? p.answers[game.questionIndex] : undefined,
      responseText: hostView || reveal ? p.responses[game.questionIndex]?.text : undefined,
      responseMs: hostView || reveal ? p.responseMs[game.questionIndex] : undefined,
    })),
  };
}
function broadcast(game) {
  const set = streams.get(game.code);
  if (!set) return;
  for (const stream of set) {
    const state = JSON.stringify(cleanGame(game, game.status !== 'question', stream.hostView));
    stream.res.write(`data: ${state}\n\n`);
  }
}
function reveal(game) {
  clearTimeout(game.timer);
  if (game.status !== 'question') return;
  const q = game.questions[game.questionIndex];
  if (q.type === 'pictionary') return;
  const candidates = [...game.players.values()].filter(p => q.type === 'trivia'
    ? p.answers[game.questionIndex] === q.correct
    : Boolean(p.awarded[game.questionIndex]));
  candidates.sort((a, b) => (a.responseMs[game.questionIndex] ?? Infinity) - (b.responseMs[game.questionIndex] ?? Infinity));
  const fastest = candidates[0];
  if (fastest && !fastest.bonuses?.[game.questionIndex]) {
    fastest.score += 0.5;
    fastest.bonuses ||= {};
    fastest.bonuses[game.questionIndex] = 0.5;
  }
  game.fastestResponse = fastest ? {
    label: game.mode === 'team' ? fastest.team : fastest.name,
    milliseconds: fastest.responseMs[game.questionIndex],
    bonus: 0.5,
  } : null;
  game.roundResults = [...game.players.values()]
    .filter(p => p.answers[game.questionIndex] !== undefined)
    .sort((a, b) => (a.responseMs[game.questionIndex] ?? Infinity) - (b.responseMs[game.questionIndex] ?? Infinity))
    .map(p => ({
      playerId: p.id,
      label: game.mode === 'team' ? p.team : p.name,
      answer: q.options[p.answers[game.questionIndex]],
      correct: p.answers[game.questionIndex] === q.correct,
      milliseconds: p.responseMs[game.questionIndex],
      bonus: p.id === fastest?.id ? 0.5 : 0,
    }));
  game.correctAnswer = q.type === 'trivia' ? q.options[q.correct] : (fastest ? game.players.get(game.pictionaryWinner)?.responses[game.questionIndex]?.text : 'No correct answer was submitted.');
  game.status = 'reveal';
  broadcast(game);
  clearTimeout(game.advanceTimer);
  game.advanceTimer = setTimeout(() => nextQuestion(game), 3000);
}
function nextQuestion(game) {
  clearTimeout(game.timer);
  clearTimeout(game.advanceTimer);
  game.fastestResponse = null;
  game.correctAnswer = null;
  game.roundResults = null;
  game.pictionaryWinner = null;
  if (game.questionIndex + 1 >= game.questions.length) {
    game.status = 'finished'; game.endsAt = null; broadcast(game); return;
  }
  game.questionIndex += 1;
  game.status = 'question';
  game.questionStartedAt = Date.now();
  const current = game.questions[game.questionIndex];
  game.endsAt = current.type === 'trivia' ? game.questionStartedAt + game.duration * 1000 : null;
  if (current.type === 'trivia') game.timer = setTimeout(() => reveal(game), game.duration * 1000);
  broadcast(game);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(data));
}
function requestBaseUrl(req) {
  const protocol = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  return `${protocol}://${req.headers.host || 'localhost'}`;
}
function hostGame(body) {
  const game = games.get(String(body.code || '').trim());
  if (!game || !body.token || body.token !== game.hostToken) return null;
  return game;
}
function normalizeCustomQuestions(input, gameName) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 300) return { error: 'Upload between 1 and 300 questions.' };
  const questions = [];
  for (const [index, item] of input.entries()) {
    const text = String(item?.text || item?.question || '').trim().slice(0, 500);
    const options = Array.isArray(item?.options) ? item.options.map(value => String(value).trim().slice(0, 200)) : [];
    const correct = Number(item?.correct);
    const difficulty = ['Easy', 'Medium', 'Hard'].includes(item?.difficulty) ? item.difficulty : 'Medium';
    if (!text || options.length !== 4 || options.some(option => !option) || new Set(options.map(option => option.toLocaleLowerCase())).size !== 4 || !Number.isInteger(correct) || correct < 0 || correct > 3) {
      return { error: `Question ${index + 1} needs a question, four different choices, and a correct choice (A-D).` };
    }
    questions.push({ id: index + 1, category: String(item.category || gameName).slice(0, 50), topic: String(item.topic || gameName).slice(0, 60), difficulty, text, options, correct });
  }
  return { questions };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end('ok'); return; }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }); res.end(); return; }
  if (url.pathname.startsWith('/api/')) {
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      if (url.pathname === '/api/catalog' && req.method === 'GET') {
        const counts = Object.fromEntries(categories.map(name => [name, { Mixed: 0, Easy: 0, Medium: 0, Hard: 0 }]));
        for (const q of questionBank) {
          counts[q.category].Mixed++;
          if (counts[q.category][q.difficulty] !== undefined) counts[q.category][q.difficulty]++;
        }
        json(res, 200, { categories, difficulties, total: questionBank.length, counts }); return;
      }
      if (url.pathname === '/api/create' && req.method === 'POST') {
        const duration = Number(body.duration ?? 15);
        if (!Number.isInteger(duration) || duration < 5 || duration > 180) { json(res, 400, { error: 'Choose a timer between 5 and 180 seconds.' }); return; }
        const triviaCount = Number(body.triviaCount ?? 20);
        const pictionaryCount = Number(body.pictionaryCount ?? 5);
        const difficulty = String(body.difficulty || 'Mixed');
        const customGameName = String(body.customGameName || 'My Game').trim().slice(0, 50);
        const custom = body.customQuestions ? normalizeCustomQuestions(body.customQuestions, customGameName) : null;
        if (custom?.error) { json(res, 400, { error: custom.error }); return; }
        const category = custom ? 'custom' : String(body.category || 'all');
        const eligiblePool = custom?.questions || questionBank;
        const eligibleCount = eligiblePool.filter(q => (category === 'all' || category === 'custom' || q.category === category) && (difficulty === 'Mixed' || q.difficulty === difficulty)).length;
        if ((category !== 'all' && category !== 'custom' && !categories.includes(category)) || !['Mixed', ...difficulties].includes(difficulty)) { json(res, 400, { error: 'Choose a valid question category and difficulty.' }); return; }
        if (!Number.isInteger(triviaCount) || triviaCount < 0 || triviaCount > eligibleCount || !Number.isInteger(pictionaryCount) || pictionaryCount < 0 || pictionaryCount > pictionaryCards.length || triviaCount + pictionaryCount < 1) { json(res, 400, { error: `Choose 0-${eligibleCount} quiz questions and 0-${pictionaryCards.length} Pictionary cards, with at least one round total.` }); return; }
        let room = code(); while (games.has(room)) room = code();
        const game = { code: room, status: 'lobby', mode: body.mode === 'team' ? 'team' : 'individual', hostName: String(body.hostName || 'AB Consulting host').slice(0, 32), hostToken: id(16), joinUrl: process.env.PUBLIC_URL || requestBaseUrl(req), duration, triviaCount, pictionaryCount, category, customGameName: custom ? customGameName : '', difficulty, questionIndex: -1, questions: makeQuestions(triviaCount, pictionaryCount, category, difficulty, custom?.questions || null), players: new Map(), endsAt: null, questionStartedAt: null, fastestResponse: null, correctAnswer: null, roundResults: null, pictionaryWinner: null, timer: null, advanceTimer: null };
        games.set(room, game); broadcast(game);
        json(res, 201, { game: cleanGame(game), token: game.hostToken }); return;
      }
      if (url.pathname === '/api/join' && req.method === 'POST') {
        const game = games.get(String(body.code || '').trim());
        if (!game || game.status !== 'lobby') { json(res, 404, { error: 'That room is not open. Check the code or ask the host to start a new game.' }); return; }
        const name = String(body.name || '').trim().slice(0, 24);
        if (!name) { json(res, 400, { error: 'Enter a name to join.' }); return; }
        let team = '';
        let leader = false;
        if (game.mode === 'team') {
          team = String(body.team || '').trim().slice(0, 24);
          if (!team) { json(res, 400, { error: 'Choose a team or create one.' }); return; }
          const existingTeams = [...new Set([...game.players.values()].map(p => p.team).filter(Boolean))];
          const existing = existingTeams.find(name => name.toLocaleLowerCase() === team.toLocaleLowerCase());
          if (body.createTeam) {
            if (existing) { json(res, 409, { error: 'That team name is already taken. Choose another.' }); return; }
            if (existingTeams.length >= 10) { json(res, 409, { error: 'All 10 team slots are full.' }); return; }
            leader = true;
          } else if (!existing) { json(res, 404, { error: 'That team does not exist yet. Create it or choose an existing team.' }); return; }
          else team = existing;
        }
        const player = { id: id(12), name, team, leader, score: 0, answers: {}, responses: {}, responseMs: {}, awarded: {}, bonuses: {} };
        game.players.set(player.id, player); broadcast(game);
        json(res, 201, { playerId: player.id, game: cleanGame(game) }); return;
      }
      const game = hostGame(body);
      if (url.pathname === '/api/start' && req.method === 'POST') {
        if (!game) { json(res, 403, { error: 'Host session not found.' }); return; }
        if (!game.players.size || (game.mode === 'team' && ![...game.players.values()].some(p => p.leader))) { json(res, 409, { error: 'At least one team leader must join first.' }); return; }
        game.questionIndex = -1; nextQuestion(game); json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/next' && req.method === 'POST') {
        if (!game || !['question', 'reveal'].includes(game.status)) { json(res, 403, { error: 'There is no active round to advance.' }); return; }
        if (game.status === 'question' && game.questions[game.questionIndex].type === 'pictionary') nextQuestion(game);
        else if (game.status === 'question') reveal(game);
        else nextQuestion(game);
        json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/answer' && req.method === 'POST') {
        const live = games.get(String(body.code || '').trim());
        const player = live?.players.get(body.playerId);
        if (!live || live.status !== 'question' || !player) { json(res, 409, { error: 'This question is closed.' }); return; }
        const q = live.questions[live.questionIndex];
        if (live.mode === 'team' && !player.leader) { json(res, 403, { error: 'Only the team leader can submit the team answer.' }); return; }
        if (player.answers[live.questionIndex] !== undefined) { json(res, 409, { error: 'Your answer is already in.' }); return; }
        if (q.type === 'pictionary') {
          json(res, 400, { error: 'Pictionary guesses are saved as you type.' }); return;
        } else {
          const answer = Number(body.answer);
          if (!Number.isInteger(answer) || answer < 0 || answer > 3) { json(res, 400, { error: 'Choose an answer.' }); return; }
          const elapsed = Math.max(0, Date.now() - live.questionStartedAt);
          player.responseMs[live.questionIndex] = elapsed;
          player.answers[live.questionIndex] = answer;
          if (answer === q.correct) player.score += 1;
        }
        broadcast(live);
        json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/pictionary-draft' && req.method === 'POST') {
        const live = games.get(String(body.code || '').trim());
        const player = live?.players.get(body.playerId);
        const q = live?.questions[live.questionIndex];
        if (!live || live.status !== 'question' || q?.type !== 'pictionary' || !player) { json(res, 409, { error: 'Pictionary submissions are closed.' }); return; }
        if (live.pictionaryWinner) { json(res, 409, { error: 'The host has already selected the correct answer.' }); return; }
        if (live.mode === 'team' && !player.leader) { json(res, 403, { error: 'Only the team captain can enter the team guess.' }); return; }
        const text = String(body.text || '').slice(0, 100);
        if (text.trim()) {
          player.responses[live.questionIndex] = { text };
          player.answers[live.questionIndex] = 'pictionary';
          player.responseMs[live.questionIndex] = Math.max(0, Date.now() - live.questionStartedAt);
        } else {
          delete player.responses[live.questionIndex];
          delete player.answers[live.questionIndex];
          delete player.responseMs[live.questionIndex];
        }
        broadcast(live);
        json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/score' && req.method === 'POST') {
        if (!game || game.status !== 'question' || game.questions[game.questionIndex].type !== 'pictionary') { json(res, 409, { error: 'Pictionary scoring is not open.' }); return; }
        const player = game.players.get(body.playerId);
        if (!player || !player.responses[game.questionIndex]) { json(res, 404, { error: 'That team has not submitted a Pictionary answer.' }); return; }
        if (game.pictionaryWinner) { json(res, 409, { error: 'A correct answer has already been accepted for this card.' }); return; }
        player.awarded[game.questionIndex] = true;
        player.score += 1;
        game.pictionaryWinner = player.id;
        broadcast(game); json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/state' && req.method === 'GET') {
        const live = games.get(String(url.searchParams.get('code') || '').trim());
        if (!live) { json(res, 404, { error: 'Room not found.' }); return; }
        const authorizedHost = url.searchParams.get('token') === live.hostToken;
        json(res, 200, { game: cleanGame(live, live.status !== 'question', authorizedHost), host: authorizedHost }); return;
      }
      json(res, 404, { error: 'Not found.' });
    } catch { json(res, 400, { error: 'Request could not be read.' }); }
    return;
  }
  if (url.pathname === '/events') {
    const room = String(url.searchParams.get('code') || '').trim();
    const game = games.get(room);
    if (!game) { res.writeHead(404); res.end(); return; }
    const hostView = url.searchParams.get('token') === game.hostToken;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'Access-Control-Allow-Origin': '*' });
    res.write(`data: ${JSON.stringify(cleanGame(game, game.status !== 'question', hostView))}\n\n`);
    if (!streams.has(room)) streams.set(room, new Set());
    const stream = { res, hostView };
    streams.get(room).add(stream);
    const beat = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(beat); streams.get(room)?.delete(stream); });
    return;
  }
  const relative = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const file = path.resolve(ROOT, relative);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, 'index.html')) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.webp') ? 'image/webp' : file.endsWith('.svg') ? 'image/svg+xml' : 'text/html';
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }); res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`AB Playroom is ready at http://localhost:${PORT}`));


