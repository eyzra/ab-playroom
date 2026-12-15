const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 4173);
const ROOT = path.join(__dirname, 'public');
const games = new Map();
const streams = new Map();
const sampleQuestions = [
  { text: 'What makes a team work well together?', options: ['Clear communication', 'Shared purpose', 'Trust', 'All of these'], correct: 3 },
  { text: 'When a project gets difficult, what helps most?', options: ['Blame', 'Ask for help early', 'Go quiet', 'Wait until the deadline'], correct: 1 },
  { text: 'Which is the best way to give feedback?', options: ['Be specific and respectful', 'Wait until review season', 'Send a vague message', 'Only mention mistakes'], correct: 0 },
  { text: 'A great team bonding session should leave us feeling…', options: ['More connected', 'More curious', 'More appreciated', 'All of these'], correct: 3 },
  { text: 'What is one small action that builds trust at work?', options: ['Keep your commitments', 'Take credit for everything', 'Avoid hard conversations', 'Make assumptions'], correct: 0 },
  { text: 'When someone shares a new idea, the best first response is…', options: ['That will never work', 'Ask a curious question', 'Change the subject', 'Compare it to someone else'], correct: 1 },
  { text: 'What should happen when a teammate makes a mistake?', options: ['Learn, repair, and move forward', 'Hide it', 'Assign blame immediately', 'Ignore the impact'], correct: 0 },
  { text: 'Which word best describes the AB Consulting team at its best?', options: ['Collaborative', 'Creative', 'Dependable', 'You decide together'], correct: 3 },
];

function id(bytes = 8) { return crypto.randomBytes(bytes).toString('hex'); }
function code() { return String(Math.floor(100000 + Math.random() * 900000)); }
function cleanGame(game, reveal = false) {
  if (!game) return null;
  return {
    code: game.code, status: game.status, mode: game.mode, hostName: game.hostName, joinUrl: game.joinUrl,
    questionIndex: game.questionIndex, duration: game.duration, endsAt: game.endsAt,
    questions: game.questions.map((q, i) => ({ text: q.text, options: q.options, ...(reveal && i === game.questionIndex ? { correct: q.correct } : {}) })),
    players: [...game.players.values()].map(p => ({ id: p.id, name: p.name, team: p.team, score: p.score, answered: p.answers[game.questionIndex] !== undefined, answer: reveal ? p.answers[game.questionIndex] : undefined })),
  };
}
function broadcast(game) {
  const set = streams.get(game.code);
  if (!set) return;
  const state = JSON.stringify(cleanGame(game, game.status !== 'question'));
  for (const res of set) res.write(`data: ${state}\n\n`);
}
function reveal(game) {
  clearTimeout(game.timer);
  if (game.status !== 'question') return;
  game.status = 'reveal';
  broadcast(game);
}
function nextQuestion(game) {
  clearTimeout(game.timer);
  if (game.questionIndex + 1 >= game.questions.length) {
    game.status = 'finished'; game.endsAt = null; broadcast(game); return;
  }
  game.questionIndex += 1;
  game.status = 'question'; game.endsAt = Date.now() + game.duration * 1000;
  game.timer = setTimeout(() => reveal(game), game.duration * 1000);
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/health') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end('ok'); return; }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' }); res.end(); return; }
  if (url.pathname.startsWith('/api/')) {
    try {
      const body = req.method === 'POST' ? await readBody(req) : {};
      if (url.pathname === '/api/create' && req.method === 'POST') {
        let room = code(); while (games.has(room)) room = code();
        const game = { code: room, status: 'lobby', mode: body.mode === 'team' ? 'team' : 'individual', hostName: String(body.hostName || 'AB Consulting host').slice(0, 32), hostToken: id(16), joinUrl: process.env.PUBLIC_URL || requestBaseUrl(req), duration: 20, questionIndex: -1, questions: sampleQuestions, players: new Map(), endsAt: null, timer: null };
        games.set(room, game); broadcast(game);
        json(res, 201, { game: cleanGame(game), token: game.hostToken }); return;
      }
      if (url.pathname === '/api/join' && req.method === 'POST') {
        const game = games.get(String(body.code || '').trim());
        if (!game || game.status !== 'lobby') { json(res, 404, { error: 'That room is not open. Check the code or ask the host to start a new game.' }); return; }
        const name = String(body.name || '').trim().slice(0, 24);
        if (!name) { json(res, 400, { error: 'Enter a name to join.' }); return; }
        const team = game.mode === 'team' ? String(body.team || '').trim().slice(0, 24) : '';
        if (game.mode === 'team' && !team) { json(res, 400, { error: 'Choose a team to join.' }); return; }
        const player = { id: id(12), name, team, score: 0, answers: {} };
        game.players.set(player.id, player); broadcast(game);
        json(res, 201, { playerId: player.id, game: cleanGame(game) }); return;
      }
      const game = hostGame(body);
      if (url.pathname === '/api/start' && req.method === 'POST') {
        if (!game) { json(res, 403, { error: 'Host session not found.' }); return; }
        if (!game.players.size) { json(res, 409, { error: 'At least one player must join first.' }); return; }
        game.questionIndex = 0; game.status = 'question'; game.endsAt = Date.now() + game.duration * 1000;
        game.timer = setTimeout(() => reveal(game), game.duration * 1000); broadcast(game); json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/next' && req.method === 'POST') {
        if (!game || game.status !== 'reveal') { json(res, 403, { error: 'Question is not ready to advance.' }); return; }
        nextQuestion(game); json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/answer' && req.method === 'POST') {
        const live = games.get(String(body.code || '').trim());
        const player = live?.players.get(body.playerId);
        if (!live || live.status !== 'question' || !player) { json(res, 409, { error: 'This question is closed.' }); return; }
        if (player.answers[live.questionIndex] !== undefined) { json(res, 409, { error: 'Your answer is already in.' }); return; }
        const answer = Number(body.answer);
        if (!Number.isInteger(answer) || answer < 0 || answer > 3) { json(res, 400, { error: 'Choose an answer.' }); return; }
        player.answers[live.questionIndex] = answer;
        if (answer === live.questions[live.questionIndex].correct) {
          const left = Math.max(0, live.endsAt - Date.now());
          player.score += 500 + Math.round(500 * left / (live.duration * 1000));
        }
        broadcast(live);
        if ([...live.players.values()].every(p => p.answers[live.questionIndex] !== undefined)) reveal(live);
        json(res, 200, { ok: true }); return;
      }
      if (url.pathname === '/api/state' && req.method === 'GET') {
        const live = games.get(String(url.searchParams.get('code') || '').trim());
        if (!live) { json(res, 404, { error: 'Room not found.' }); return; }
        const authorizedHost = url.searchParams.get('token') === live.hostToken;
        json(res, 200, { game: cleanGame(live, live.status !== 'question'), host: authorizedHost }); return;
      }
      json(res, 404, { error: 'Not found.' });
    } catch { json(res, 400, { error: 'Request could not be read.' }); }
    return;
  }
  if (url.pathname === '/events') {
    const room = String(url.searchParams.get('code') || '').trim();
    const game = games.get(room);
    if (!game) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'Access-Control-Allow-Origin': '*' });
    res.write(`data: ${JSON.stringify(cleanGame(game, game.status !== 'question'))}\n\n`);
    if (!streams.has(room)) streams.set(room, new Set());
    streams.get(room).add(res);
    const beat = setInterval(() => res.write(': ping\n\n'), 20000);
    req.on('close', () => { clearInterval(beat); streams.get(room)?.delete(res); });
    return;
  }
  const relative = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
  const file = path.resolve(ROOT, relative);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, 'index.html')) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const type = file.endsWith('.css') ? 'text/css' : file.endsWith('.js') ? 'text/javascript' : 'text/html';
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8` }); res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`AB Playroom is ready at http://localhost:${PORT}`));

