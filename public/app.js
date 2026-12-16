const app = document.querySelector('#app');
const toast = document.querySelector('#toast');
const COLORS = ['a0','a1','a2','a3'];
let selectedMode = 'team';
let state = null;
let source = null;
let localRole = null;
let localCode = '';
let hostToken = '';
let playerId = '';
let tickTimer = null;
let pictionaryDraftTimer = null;
let pictionaryDraftQueue = Promise.resolve();

function showToast(message) { toast.textContent = message; toast.classList.add('show'); setTimeout(() => toast.classList.remove('show'), 2600); }
async function api(endpoint, data = null) {
  const res = await fetch(`/api/${endpoint}`, { method: data ? 'POST' : 'GET', headers: data ? { 'Content-Type': 'application/json' } : {}, body: data ? JSON.stringify(data) : undefined });
  const result = await res.json();
  if (!res.ok) throw new Error(result.error || 'Something went wrong.');
  return result;
}
function escapeHtml(value='') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function connect(code, asHost = localRole === 'host') {
  if (source) source.close();
  const token = asHost && hostToken ? `&token=${encodeURIComponent(hostToken)}` : '';
  source = new EventSource(`/events?code=${encodeURIComponent(code)}${token}`);
  source.onmessage = event => { state = JSON.parse(event.data); render(); };
  source.onerror = () => {};
}
function frame(html) {
  const focused = app.contains(document.activeElement) && document.activeElement.id ? document.activeElement : null;
  const saved = focused ? { id: focused.id, value: focused.value, start: focused.selectionStart, end: focused.selectionEnd } : null;
  app.innerHTML = html;
  if (saved) {
    const next = document.getElementById(saved.id);
    if (next) { next.value = saved.value; next.focus(); if (saved.start !== null) next.setSelectionRange(saved.start, saved.end); }
  }
}
function home() {
  localRole = null;
  frame(`<section class="hero"><div class="hero-orbit orbit-one"></div><div class="hero-orbit orbit-two"></div><div class="hero-content"><div class="eyebrow"><span class="eyebrow-dash"></span> AB CONSULTING &bull; TEAM BONDING</div><h1>Good teams<br><em>make room</em><br>to play.</h1><p>Quick thinking. Friendly competition. Better team memories. Pick a game and bring everyone into the room.</p><div class="hero-actions"><button class="btn btn-primary" id="hostBtn">Host a game <svg class="icon-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 5l7 7-7 7"/></svg></button><button class="btn btn-light" id="joinBtn">Join with a code</button></div></div><div class="hero-stamp" aria-hidden="true"><span>PLAY</span><b>ABC</b><span>TOGETHER</span></div></section><div class="section-head game-head"><div><div class="eyebrow">PICK YOUR PLAY</div><h2>Choose a game</h2><p>Start with the classics. More ways to play are on the way.</p></div><span class="game-count">02 READY <i></i> 04 IN THE WORKS</span></div><div class="game-grid"><button class="game-tile game-trivia" id="triviaTile"><span class="tile-top"><span class="tile-icon">?</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Trivia</span><span class="tile-desc">Think fast, pick an answer, and climb the live leaderboard.</span><span class="tile-bottom"><span>TEAM OR INDIVIDUAL</span><b>?</b></span></button><button class="game-tile game-pictionary" id="pictionaryTile"><span class="tile-top"><span class="tile-icon">?</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Pictionary</span><span class="tile-desc">Decode the clue, submit guesses, and let the host decide.</span><span class="tile-bottom"><span>LIVE GUESSES</span><b>?</b></span></button><article class="game-tile game-coming"><span class="tile-top"><span class="tile-icon">?</span><span class="tile-status">COMING NEXT</span></span><span class="tile-title">Bible Quiz</span><span class="tile-desc">Scripture, people, places, and stories in a lively quiz.</span><span class="tile-bottom"><span>DIFFICULTY LEVELS</span><b>?</b></span></article><article class="game-tile game-coming"><span class="tile-top"><span class="tile-icon"></span><span class="tile-status">COMING NEXT</span></span><span class="tile-title">Office Games</span><span class="tile-desc">Team challenges and work-safe games made for the room.</span><span class="tile-bottom"><span>TEAM CHALLENGES</span><b>?</b></span></article><article class="game-tile game-coming"><span class="tile-top"><span class="tile-icon">?</span><span class="tile-status">COMING NEXT</span></span><span class="tile-title">Riddles</span><span class="tile-desc">A test of lateral thinking, logic, and a little patience.</span><span class="tile-bottom"><span>THINK IT THROUGH</span><b>?</b></span></article><article class="game-tile game-coming"><span class="tile-top"><span class="tile-icon">?</span><span class="tile-status">COMING NEXT</span></span><span class="tile-title">Puzzles</span><span class="tile-desc">Solve patterns and problems together against the clock.</span><span class="tile-bottom"><span>COMING SOON</span><b>?</b></span></article></div><section class="play-note"><span class="note-mark">ABC</span><div><strong>One room. Many ways to connect.</strong><p>Host on the big screen; everyone else joins from their phone with a room code.</p></div><span class="note-spark" aria-hidden="true">?</span></section><div class="footer">AB PLAYROOM &bull; MADE FOR THE AB CONSULTING TEAM</div>`);
  document.querySelector('#hostBtn').onclick = hostSetup;
  document.querySelector('#joinBtn').onclick = joinForm;
  document.querySelector('#triviaTile').onclick = hostSetup;
  document.querySelector('#pictionaryTile').onclick = hostSetup;
}
function rulesMarkup(mode, pictionaryCount = 0) {
  const rules = mode === 'team'
    ? '<li>Each team sends <strong>one captain</strong> on a phone. The captain creates a unique team name; up to 10 teams can play.</li><li>Discuss each trivia question together. The captain submits one answer before time runs out.</li><li>Each correct trivia answer earns <strong>1 point</strong>.</li>'
    : '<li>Each player joins on a phone and submits one trivia answer before time runs out.</li><li>Each correct trivia answer earns <strong>1 point</strong>.</li><li>Use the room code on the shared screen to join. No account is needed.</li>';
  const pictionary = pictionaryCount ? '<li>Pictionary has no timer. Type your guess as a team or individually; the host sees it live with the time and awards <strong>1 point</strong> to the closest correct answer.</li>' : '';
  const general = '<li>Trivia rounds advance when time runs out. The answer appears briefly before the next round. The host advances Pictionary rounds.</li>';
  return `<div class="rules-card"><h3>Game rules</h3><ol>${rules}${pictionary}${general}</ol></div>`;
}
function hostSetup() {
  frame(`<section class="card narrow"><div class="eyebrow">Set up your room</div><h1>Host a game</h1><p class="sub">Choose the rounds and set a timer for trivia. Pictionary is untimed.</p><div class="field"><label for="hostName">Host name</label><input id="hostName" maxlength="32" value="AB Consulting host" /></div><div class="field"><label>Game mode</label><div class="mode-grid"><button class="mode-option ${selectedMode==='individual'?'selected':''}" data-mode="individual"><span class="mode-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2Z"/></svg></span><strong>Individual</strong><small>Everyone plays for their own score.</small></button><button class="mode-option ${selectedMode==='team'?'selected':''}" data-mode="team"><span class="mode-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2.5 20v-1.5a6.5 6.5 0 0 1 13 0V20Zm13-5a4.5 4.5 0 0 1 6 4"/></svg></span><strong>Team play</strong><small>A captain names each team; up to 10 teams can play.</small></button></div></div><div class="round-settings"><div class="field"><label for="triviaCount">Trivia questions (0-100)</label><input id="triviaCount" type="number" min="0" max="100" value="20" /></div><div class="field"><label for="pictionaryCount">Pictionary cards (0-20)</label><input id="pictionaryCount" type="number" min="0" max="20" value="5" /></div></div><div class="timer-setting"><div><label for="duration">Trivia timer</label><small>Pictionary has no countdown; you choose when to advance.</small></div><select id="duration"><option value="10">10 seconds</option><option value="15" selected>15 seconds</option><option value="20">20 seconds</option><option value="30">30 seconds</option><option value="45">45 seconds</option><option value="60">60 seconds</option><option value="90">90 seconds</option></select></div><div id="rulesPreview">${rulesMarkup(selectedMode,5)}</div><button class="btn btn-primary full" id="createBtn">Create room</button><button class="btn btn-ghost full" id="backBtn" style="margin-top:9px">Back</button></section>`);
  const updateRules=()=>{document.querySelector('#rulesPreview').innerHTML=rulesMarkup(selectedMode,Number(document.querySelector('#pictionaryCount').value)||0);};
  document.querySelector('#pictionaryCount').oninput=updateRules;
  document.querySelectorAll('.mode-option').forEach(btn => btn.onclick = () => { selectedMode=btn.dataset.mode; document.querySelectorAll('.mode-option').forEach(b=>b.classList.toggle('selected',b===btn)); updateRules(); });
  document.querySelector('#backBtn').onclick=home;
  document.querySelector('#createBtn').onclick=async()=>{try{const result=await api('create',{mode:selectedMode,hostName:document.querySelector('#hostName').value,duration:Number(document.querySelector('#duration').value),triviaCount:Number(document.querySelector('#triviaCount').value),pictionaryCount:Number(document.querySelector('#pictionaryCount').value)});localRole='host';localCode=result.game.code;hostToken=result.token;sessionStorage.setItem(`ab-host-${localCode}`,hostToken);state=result.game;history.replaceState({},'',`/?host=${localCode}`);connect(localCode,true);render();}catch(e){showToast(e.message);}};
}
function joinForm() {
  frame(`<section class="card narrow"><div class="eyebrow">Your team is waiting</div><h1>Join the game</h1><p class="sub">Enter the room code shown on the shared screen.</p><div class="field"><label for="roomCode">6-digit room code</label><input id="roomCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="e.g. 482 615" /></div><div class="field"><label for="playerName">Your name</label><input id="playerName" maxlength="24" placeholder="What should we call you?" /></div><div class="field" id="teamField" style="display:none"><label for="teamName">Create your team name</label><input id="teamName" maxlength="24" placeholder="Choose a name for your team" /><small>One team leader per team &bull; up to 10 teams</small></div><button class="btn btn-primary full" id="joinSubmit">Join the game &rarr;</button><button class="btn btn-ghost full" id="backBtn" style="margin-top:9px">Back</button></section>`);
  document.querySelector('#roomCode').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,6);
  document.querySelector('#backBtn').onclick=home;
  document.querySelector('#joinSubmit').onclick=async()=>{const code=document.querySelector('#roomCode').value.trim();try{const check=await api(`state?code=${encodeURIComponent(code)}`);document.querySelector('#teamField').style.display=check.game.mode==='team'?'grid':'none';if(check.game.mode==='team'&&!document.querySelector('#teamName').value.trim()){showToast('Enter a name for your team.');return;}const team=check.game.mode==='team'?document.querySelector('#teamName').value.trim():'';const result=await api('join',{code,name:document.querySelector('#playerName').value,team,createTeam:check.game.mode==='team'});localRole='player';localCode=code;playerId=result.playerId;localStorage.setItem(`ab-player-${code}`,JSON.stringify({id:playerId}));history.replaceState({},'',`/?join=${code}`);connect(code);}catch(e){showToast(e.message);}};
}
function scoreRows() {
  if(!state) return '';
  const scoring=localRole==='host'&&state.status==='question'&&state.questions[state.questionIndex]?.type==='pictionary';
  const winnerId=state.pictionaryWinner?.playerId;
  const accepted=Boolean(winnerId);
  if(state.mode==='team'){
    const teams={};state.players.forEach(p=>{if(!teams[p.team])teams[p.team]={name:p.team,score:0,count:0,captain:p.leader?p:null};teams[p.team].score+=p.score;teams[p.team].count++;if(p.leader)teams[p.team].captain=p});
    return Object.values(teams).sort((a,b)=>b.score-a.score).map((t,i)=>{
      const player=t.captain||state.players.find(p=>p.team===t.name);
      const response=player?.responseText?`<span class="leader-sub">${escapeHtml(player.responseText)} - ${(player.responseMs/1000).toFixed(1)}s</span>`:`<span class="leader-sub">${t.count} player${t.count===1?'':'s'}</span>`;
      const award=scoring&&player?.responseText?`<button class="award-btn" data-player="${player.id}" ${accepted?'disabled':''}>${player.id===winnerId?'Selected':(accepted?'Closed':'Correct +1')}</button>`:'';
      return `<div class="leader-row"><span class="rank">${i+1}</span><div><span class="leader-name">${escapeHtml(t.name)}</span>${response}</div><span class="score">${t.score.toLocaleString()}</span>${award}</div>`;
    }).join('')||'<div class="empty-state">Teams will appear here.</div>';
  }
  return [...state.players].sort((a,b)=>b.score-a.score).map((p,i)=>`<div class="leader-row"><span class="rank">${i+1}</span><div><span class="leader-name">${escapeHtml(p.name)}</span>${scoring&&p.responseText?`<span class="leader-sub">${escapeHtml(p.responseText)} - ${(p.responseMs/1000).toFixed(1)}s</span>`:(p.answered?'<span class="leader-sub">Answer received</span>':'')}</div><span class="score">${p.score.toLocaleString()}</span>${scoring&&p.responseText?`<button class="award-btn" data-player="${p.id}" ${accepted?'disabled':''}>${p.id===winnerId?'Selected':(accepted?'Closed':'Correct +1')}</button>`:''}</div>`).join('')||'<div class="empty-state">Players will appear here.</div>';
}
function lobby() {
  frame(`<div class="topline"><span class="pill"><i class="live-dot"></i> ROOM OPEN</span><span class="pill">${state.mode==='team'?'TEAM PLAY':'INDIVIDUAL PLAY'}</span></div><div class="host-layout"><section class="panel"><div class="eyebrow">Join on your phone</div><div class="room-code">${state.code}</div><p class="muted">Open this address on any network:</p><div class="join-code" style="font-size:16px;letter-spacing:0;color:var(--blue);word-break:break-all">${escapeHtml(state.joinUrl)}</div><p class="muted" style="margin-top:9px">Then tap "Join with a code" and enter the room code above.</p><div class="qr-note">Keep this screen open. Team captains create their team names on their phones. Up to 10 teams can join.</div><div class="section-head"><div><h2>${state.mode==='team'?'Team captains in the room':'Players in the room'}</h2><p>${state.players.length} joined so far</p></div></div><div class="players">${state.players.map(p=>`<span class="player-chip">${escapeHtml(p.name)}${p.team?`<span class="team-chip">&bull; ${escapeHtml(p.team)}</span>`:''}</span>`).join('')||'<div class="empty-state" style="width:100%">Waiting for your team to join.</div>'}</div></section><aside class="panel"><div class="eyebrow">Ready when you are</div><h2>Let's play.</h2><p class="muted">${state.triviaCount} trivia + ${state.pictionaryCount} Pictionary rounds &bull; ${state.triviaCount?`${state.duration}s trivia timer`:'Pictionary is untimed'}</p>${rulesMarkup(state.mode,state.pictionaryCount)}<div class="dash-stats"><div class="stat"><strong>${state.players.length}</strong><span>${state.mode==='team'?'Captains':'Players'}</span></div><div class="stat"><strong>${state.triviaCount+state.pictionaryCount}</strong><span>Rounds</span></div><div class="stat"><strong>${state.triviaCount?`${state.duration}s`:'-'}</strong><span>Trivia timer</span></div></div><button class="btn btn-primary full" id="startBtn" ${state.players.length?'':'disabled'} style="margin-top:22px">Start game</button><p class="muted" style="font-size:11px;margin-top:10px">Starting closes the room to new players.</p></aside></div>`);
  document.querySelector('#startBtn').onclick=async()=>{try{await api('start',{code:localCode,token:hostToken});}catch(e){showToast(e.message);}};
}
function questionView() {
  const q=state.questions[state.questionIndex]; if(!q)return;
  const count=state.players.filter(p=>p.answered).length;
  const isHost=localRole==='host'; const own=state.players.find(p=>p.id===playerId); const answered=own?.answered;
  const isPic=q.type==='pictionary';
  const seconds=isHost&&!isPic&&state.endsAt?Math.max(0,Math.ceil((state.endsAt-Date.now())/1000)):null;
  const revealed=state.status==='reveal';
  const options=isPic?'':q.options.map((option,i)=>`<button class="answer-card ${COLORS[i]} ${revealed?(i===q.correct?'correct':(i===own?.answer?'wrong':'')):''}" data-answer="${i}" ${isHost||answered||revealed?'disabled':''}><span class="letter">${['A','B','C','D'][i]}</span><span>${escapeHtml(option)}</span></button>`).join('');
  const label=isPic?`PICTIONARY CARD ${q.number} OF ${state.pictionaryCount}`:`TRIVIA ${q.number} OF ${state.triviaCount}`;
  const image=isPic?`<img class="pictionary-image" src="${escapeHtml(q.image)}" alt="Pictionary picture clue ${q.number}" />`:'';
  const prompt=isPic?(isHost?'Live guesses and response times. Select the closest correct one.':(state.mode==='team'?(own?.leader?'Type a guess for your team; the host sees it live.':'Your captain is entering the team guess.'):'Type your guess; the host sees it live.')):(isHost?'Display the question for the room':(state.mode==='team'?'Team leader: choose an answer for your team':'Tap one answer on your phone'));
  const input=isPic&&!isHost&&!revealed&&!state.pictionaryWinner&&(state.mode!=='team'||own?.leader)?`<form id="pictionaryForm" class="pictionary-form"><input id="pictionaryInput" maxlength="100" autocomplete="off" placeholder="Start typing your answer" aria-label="Type your Pictionary answer" /><span class="live-hint">Your answer appears live to the host</span></form>`:'';
  const answerReveal=revealed?`<div class="answer-reveal"><div class="eyebrow">Correct answer</div><div class="answer-text">${escapeHtml(state.correctAnswer||'No correct answer was accepted.')}</div>${state.fastestResponse?`<div class="fastest-response">Fastest correct: <strong>${escapeHtml(state.fastestResponse.label)}</strong> - ${(state.fastestResponse.milliseconds/1000).toFixed(1)} seconds</div>`:'<div class="fastest-response">No correct answer this round.</div>'}</div>`:'';
  const accepted=isPic&&state.pictionaryWinner?`<div class="answer-reveal"><div class="eyebrow">Host selected - 1 point awarded</div><div class="answer-text">${escapeHtml(state.pictionaryWinner.text)}</div><div class="fastest-response"><strong>${escapeHtml(state.pictionaryWinner.label)}</strong> - ${(state.pictionaryWinner.milliseconds/1000).toFixed(1)} seconds</div></div>`:'';
  const answerCount=isPic?`${count} of ${state.mode==='team'?state.players.filter(p=>p.leader).length:state.players.length} ${state.mode==='team'?'teams':'players'} typing`:`${count} of ${state.players.length} answered`;
  frame(`<div class="topline"><span class="pill"><i class="live-dot"></i>${revealed?'ANSWER REVEAL':label}</span><span class="pill">ROOM ${state.code}</span></div><div class="host-layout"><section class="panel question-panel"><div class="topline"><span class="muted">${prompt}</span><span class="timer" id="timer">${isPic?'NO TIMER':(isHost?`${seconds}s`:'LIVE')}</span></div><h2>${escapeHtml(q.text)}</h2>${image}${isPic?(accepted||input):revealed?answerReveal:`<div class="question-options">${options}</div>`}${!isPic&&!revealed?`<div class="meter"><span id="meterFill" style="width:${Math.max(0,Math.min(100,(seconds||0)/(state.duration||15)*100))}%"></span></div>`:''}<div class="answer-count">${isPic?(state.pictionaryWinner?'Host can move to the next card when ready.':answerCount):revealed?'Next round starts in 3 seconds':answerCount}</div>${!isHost&&answered&&!isPic?'<div class="notice">Answer received. Watch the main screen for the result.</div>':''}</section><aside class="panel"><div class="eyebrow">${state.mode==='team'?'Team standings':'Current leaderboard'}</div><h2>${revealed?'Round results':'Top of the room'}</h2>${isPic&&isHost&&!state.pictionaryWinner?'<p class="muted">Choose the closest correct answer. Its team or player receives 1 point.</p>':''}<div class="leader-list">${scoreRows()}</div>${isHost?`<button class="btn btn-primary full" id="nextBtn" style="margin-top:18px">${isPic?(state.questionIndex+1>=state.questions.length?'Finish game':'Next Pictionary card'):revealed?(state.questionIndex+1>=state.questions.length?'Skip to final scores':'Skip to next round'):'Next / reveal answer'}</button>`:''}</aside></div>`);
  if(isHost){
    if(!revealed&&!isPic){clearInterval(tickTimer);tickTimer=setInterval(()=>{const t=document.querySelector('#timer'),m=document.querySelector('#meterFill');if(!t||state.status!=='question')return;const left=Math.max(0,Math.ceil((state.endsAt-Date.now())/1000));t.textContent=`${left}s`;if(m)m.style.width=`${left/(state.duration||15)*100}%`;},250);}
    document.querySelector('#nextBtn').onclick=async()=>{try{await api('next',{code:localCode,token:hostToken});}catch(e){showToast(e.message);}};
    document.querySelectorAll('.award-btn').forEach(btn=>btn.onclick=async()=>{btn.disabled=true;try{await api('score',{code:localCode,token:hostToken,playerId:btn.dataset.player});}catch(e){showToast(e.message);}});
  } else if(isPic&&!revealed&&!state.pictionaryWinner&&(state.mode!=='team'||own?.leader)){
    const inputEl=document.querySelector('#pictionaryInput');
    const queueDraft=text=>{clearTimeout(pictionaryDraftTimer);pictionaryDraftTimer=setTimeout(()=>{pictionaryDraftQueue=pictionaryDraftQueue.catch(()=>{}).then(()=>api('pictionary-draft',{code:localCode,playerId,text})).catch(e=>showToast(e.message));},250);};
    inputEl.oninput=()=>queueDraft(inputEl.value);
    inputEl.onblur=()=>{clearTimeout(pictionaryDraftTimer);pictionaryDraftQueue=pictionaryDraftQueue.catch(()=>{}).then(()=>api('pictionary-draft',{code:localCode,playerId,text:inputEl.value})).catch(e=>showToast(e.message));};
    document.querySelector('#pictionaryForm').onsubmit=event=>{event.preventDefault();inputEl.blur();};
  } else if(!isPic&&!answered&&!revealed){
    document.querySelectorAll('.answer-card').forEach(btn=>btn.onclick=async()=>{document.querySelectorAll('.answer-card').forEach(b=>b.disabled=true);try{await api('answer',{code:localCode,playerId,answer:Number(btn.dataset.answer)});}catch(e){showToast(e.message);}});
  }
}
function finished() {
  const scores=scoreRows();
  frame(`<div class="card finish"><div class="trophy" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M20 10h24v10c0 12-5 19-12 19s-12-7-12-19V10Zm12 29v10m-12 5h24M20 16H9v7c0 8 6 12 13 12m22-19h11v7c0 8-6 12-13 12"/></svg></div><div class="eyebrow">AB CONSULTING &bull; TEAM BONDING</div><h1>That's a wrap.</h1><p class="sub">Thanks for playing. The best score is one thing; the team that made it fun is another.</p></div><div class="panel" style="margin-top:16px"><div class="eyebrow">${state.mode==='team'?'Final team standings':'Final leaderboard'}</div><div class="leader-list">${scores}</div>${localRole==='host'?'<button class="btn btn-primary" id="newGame" style="margin-top:18px">Host another game</button>':''}</div>`);
  const btn=document.querySelector('#newGame');if(btn)btn.onclick=()=>{history.replaceState({},'','/');home();};
}
function playerLobby() {
  const me=state.players.find(p=>p.id===playerId);
  const teamNote=me?.team?(me.leader?'You are the team leader. Discuss each question with your team, then submit one answer here.':'You are playing for '+escapeHtml(me.team)+'. The team leader submits your team answer.'):'';
  frame(`<section class="card narrow" style="text-align:center"><div class="pill"><i class="live-dot"></i> YOU'RE IN</div><h1 style="margin-top:18px">Nice to have you, ${escapeHtml(me?.name||'player')}!</h1><p class="sub">${teamNote?`${teamNote} `:''}Keep this screen open. The host will start the game soon.</p><div class="join-code">ROOM ${state.code}</div><div class="empty-state">Look up at the shared screen when the game begins.</div></section>`);
}
function render() {
  if(!state)return;
  clearInterval(tickTimer);
  if(state.status==='lobby'){if(localRole==='host')lobby();else playerLobby();}
  else if(state.status==='question'||state.status==='reveal')questionView();
  else if(state.status==='finished')finished();
}
async function restore() {
  const params=new URLSearchParams(location.search);
  const hostCode=params.get('host'); const joinCode=params.get('join');
  if(hostCode){try{hostToken=sessionStorage.getItem(`ab-host-${hostCode}`)||'';if(!hostToken){home();return;}const data=await api(`state?code=${hostCode}&token=${encodeURIComponent(hostToken)}`);if(data.host){localRole='host';localCode=hostCode;state=data.game;connect(hostCode,true);return;}home();}catch{home();}}
  else if(joinCode){const saved=JSON.parse(localStorage.getItem(`ab-player-${joinCode}`)||'null');if(saved){localRole='player';localCode=joinCode;playerId=saved.id;try{const data=await api(`state?code=${joinCode}`);state=data.game;connect(joinCode);return;}catch{home();}}else home();}
  else home();
}
window.addEventListener('beforeunload',()=>{if(source)source.close();clearInterval(tickTimer);});
restore();

