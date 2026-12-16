const app = document.querySelector('#app');
const toast = document.querySelector('#toast');
const COLORS = ['a0','a1','a2','a3'];
let selectedMode = 'individual';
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
  source.onmessage = event => { state = JSON.parse(event.data); state.clientEndsAt = Number.isFinite(state.remainingMs) ? Date.now() + state.remainingMs : null; render(); };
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
function iconMarkup(name) {
  const shapes = {
    trivia: '<path d="M9.5 9a2.6 2.6 0 1 1 4.7 1.5c-.9 1.1-2.2 1.4-2.2 3"/><path d="M12 17.5v.1"/><circle cx="12" cy="12" r="9"/>',
    bible: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20M12 6v6m-3-3h6"/>',
    office: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/>',
    puzzle: '<path d="M9 3H5a2 2 0 0 0-2 2v4h4a2 2 0 1 1 0 4H3v4a2 2 0 0 0 2 2h4v-4a2 2 0 1 1 4 0v4h4a2 2 0 0 0 2-2v-4h-4a2 2 0 1 1 0-4h4V5a2 2 0 0 0-2-2h-4v4a2 2 0 1 1-4 0z"/>',
    history: '<path d="M4 6h16M4 12h16M4 18h10"/><circle cx="18" cy="18" r="3"/><path d="M18 16v2l1.5 1"/>',
    world: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    pictionary: '<rect x="3" y="4" width="18" height="15" rx="2"/><path d="m6 16 4-5 3 3 2-2 3 4M8 8h.01M8 22l4-3 4 3"/>',
    arrow: '<path d="M5 12h14M13 5l7 7-7 7"/>'
  };
  return `<svg class="tile-svg" viewBox="0 0 24 24" aria-hidden="true">${shapes[name] || shapes.trivia}</svg>`;
}
function home() {
  localRole = null;
  frame(`<section class="hero"><div class="hero-orbit orbit-one"></div><div class="hero-orbit orbit-two"></div><div class="hero-content"><div class="eyebrow"><span class="eyebrow-dash"></span> AB CONSULTING &bull; TEAM BONDING</div><h1>Good teams<br><em>make room</em><br>to play.</h1><p>Quick thinking. Friendly competition. Better team memories. Pick a game and bring everyone into the room.</p><div class="hero-actions"><button class="btn btn-primary" id="hostBtn">Host a game ${iconMarkup('arrow')}</button><button class="btn btn-light" id="joinBtn">Join with a code</button></div></div><div class="hero-stamp" aria-hidden="true"><span>PLAY</span><b>ABC</b><span>TOGETHER</span></div></section><div class="section-head game-head"><div><div class="eyebrow">PICK YOUR PLAY</div><h2>Choose a game</h2><p>Pick a question bank, difficulty, and round count for your room.</p></div><span class="game-count">CHOOSE YOUR GAME</span></div><div class="game-grid"><button class="game-tile game-trivia" data-category="all"><span class="tile-top"><span class="tile-icon">${iconMarkup('trivia')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Mix All Games</span><span class="tile-desc">Build a shuffled quiz from every question bank.</span><span class="tile-bottom"><span>RANDOMIZED ROUNDS</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile" data-category="Bible Quiz"><span class="tile-top"><span class="tile-icon">${iconMarkup('bible')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Bible Quiz</span><span class="tile-desc">Books, people, places, and Bible knowledge.</span><span class="tile-bottom"><span>THREE DIFFICULTIES</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile" data-category="Office Games"><span class="tile-top"><span class="tile-icon">${iconMarkup('office')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Office Games</span><span class="tile-desc">Business, work, and computer questions.</span><span class="tile-bottom"><span>TEAM OR INDIVIDUAL</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile" data-category="Riddles & Puzzles"><span class="tile-top"><span class="tile-icon">${iconMarkup('puzzle')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Riddles & Puzzles</span><span class="tile-desc">Riddles, logic, word games, and brain teasers.</span><span class="tile-bottom"><span>THINK IT THROUGH</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile" data-category="World History"><span class="tile-top"><span class="tile-icon">${iconMarkup('history')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">World History</span><span class="tile-desc">People, events, timelines, and turning points.</span><span class="tile-bottom"><span>THREE DIFFICULTIES</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile" data-category="World Facts"><span class="tile-top"><span class="tile-icon">${iconMarkup('world')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">World Facts</span><span class="tile-desc">Science, nature, landmarks, sport, and more.</span><span class="tile-bottom"><span>THREE DIFFICULTIES</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile" data-category="Countries & Geography"><span class="tile-top"><span class="tile-icon">${iconMarkup('world')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Countries & Geography</span><span class="tile-desc">Capitals, currencies, countries, and continents.</span><span class="tile-bottom"><span>THREE DIFFICULTIES</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile game-pictionary" data-pictionary="true"><span class="tile-top"><span class="tile-icon">${iconMarkup('pictionary')}</span><span class="tile-status">READY TO PLAY</span></span><span class="tile-title">Pictionary</span><span class="tile-desc">Decode picture clues; the host chooses the closest answer.</span><span class="tile-bottom"><span>LIVE GUESSES</span><b>${iconMarkup('arrow')}</b></span></button><button class="game-tile game-custom" data-custom-game><span class="tile-top"><span class="tile-icon">${iconMarkup('puzzle')}</span><span class="tile-status">BRING YOUR OWN</span></span><span class="tile-title">Upload your game</span><span class="tile-desc">Create questions with AI, then upload the Word document.</span><span class="tile-bottom"><span>WORD DOCUMENTS WELCOME</span><b>${iconMarkup('arrow')}</b></span></button></div><section class="play-note"><span class="note-mark">ABC</span><div><strong>One room. Many ways to connect.</strong><p>Host on the big screen; everyone else joins from a phone with a room code.</p></div><span class="note-spark">${iconMarkup('puzzle')}</span></section><div class="footer">AB PLAYROOM &bull; MADE FOR THE AB CONSULTING TEAM</div>`);
  document.querySelector('#hostBtn').onclick = () => hostSetup();
  document.querySelector('[data-custom-game]').onclick = () => hostSetup('all', false, true);
  document.querySelector('#joinBtn').onclick = joinForm;
  document.querySelectorAll('[data-category]').forEach(tile => tile.onclick = () => hostSetup(tile.dataset.category));
  document.querySelector('[data-pictionary]').onclick = () => hostSetup('all', true);
}
function rulesMarkup(mode, pictionaryCount = 0) {
  const rules = mode === 'team'
    ? '<li>Each team sends <strong>one captain</strong> on a phone. The captain creates a unique team name; up to 10 teams can play.</li><li>Discuss each trivia question together. The captain submits one answer before time runs out.</li><li>Each correct trivia answer earns <strong>1 point</strong>.</li>'
    : '<li>Each player joins on a phone and submits one trivia answer before time runs out.</li><li>Each correct trivia answer earns <strong>1 point</strong>.</li><li>Use the room code on the shared screen to join. No account is needed.</li>';
  const pictionary = pictionaryCount ? '<li>Pictionary has no timer. Type your guess as a team or individually; the host sees it live with the time and awards <strong>1 point</strong> to the closest correct answer.</li>' : '';
  const general = '<li>Trivia rounds advance when time runs out. The answer appears briefly before the next round. The host advances Pictionary rounds.</li>';
  return `<div class="rules-card"><h3>Game rules</h3><ol>${rules}${pictionary}${general}</ol></div>`;
}
function parseCsv(text) {
  const records=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
    else if(c==='"')quoted=true;
    else if(c===','){row.push(field);field='';}
    else if(c==='\n'){row.push(field);if(row.some(cell=>cell.trim()))records.push(row);row=[];field='';}
    else if(c!=='\r')field+=c;
  }
  row.push(field);if(row.some(cell=>cell.trim()))records.push(row);
  if(records.length<2)throw new Error('The CSV needs a header row and at least one question.');
  const headers=records.shift().map(h=>h.trim().toLowerCase().replace(/[\s-]+/g,'_'));
  return records.map(cells=>Object.fromEntries(headers.map((key,i)=>[key,(cells[i]||'').trim()])));
}
function normalizeUploadedQuestions(rows, gameName) {
  if(!Array.isArray(rows)||rows.length<1||rows.length>300)throw new Error('Upload a game with 1 to 300 questions.');
  return rows.map((item,index)=>{
    const text=String(item.question||item.text||'').trim();
    const options=Array.isArray(item.options)?item.options:(Array.isArray(item.choices)?item.choices:[item.option_a??item.a,item.option_b??item.b,item.option_c??item.c,item.option_d??item.d]);
    const choices=options.map(value=>String(value??'').trim());
    const key=item.correct??item.answer??item.correct_answer??item.correctAnswer;
    let correct=-1;
    if(Number.isInteger(Number(key))&&String(key).trim()!=='')correct=Number(key);
    else if(typeof key==='string'){
      const letter=key.trim().match(/^([A-D])(?:\)|\.|$)/i);
      if(letter)correct=letter[1].toUpperCase().charCodeAt(0)-65;
      else correct=choices.findIndex(choice=>choice.toLocaleLowerCase()===key.trim().toLocaleLowerCase());
    }
    const difficulty=['easy','medium','hard'].includes(String(item.difficulty||'').toLowerCase())?String(item.difficulty).toLowerCase().replace(/^./,c=>c.toUpperCase()):'Medium';
    if(!text||choices.length!==4||choices.some(choice=>!choice)||new Set(choices.map(c=>c.toLocaleLowerCase())).size!==4||correct<0||correct>3)throw new Error(`Question ${index+1} needs a question, four unique choices, and the correct answer as A-D or choice text.`);
    return {id:index+1,category:String(item.category||gameName).slice(0,50),topic:String(item.topic||gameName).slice(0,60),difficulty,text,options:choices,correct};
  });
}
async function readGameFile(file) {
  if(file.size>700000)throw new Error('Keep the game file under 700 KB.');
  const gameName=file.name.replace(/\.(docx|csv|json)$/i,'').slice(0,50)||'My Game';
  let rows;
  if(file.name.toLowerCase().endsWith('.docx')) rows=parseWordGame(await readDocxParagraphs(file));
  else {
    const raw=(await file.text()).replace(/^\uFEFF/,'');
    const parsed=file.name.toLowerCase().endsWith('.json')?JSON.parse(raw):parseCsv(raw);
    rows=Array.isArray(parsed)?parsed:parsed.questions;
  }
  return {gameName,questions:normalizeUploadedQuestions(rows,gameName)};
}
async function readDocxParagraphs(file) {
  if(!('DecompressionStream' in window)) throw new Error('This browser cannot read Word documents. Please use the CSV format.');
  const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--) if(view.getUint32(i,true)===0x06054b50){end=i;break;}
  if(end<0)throw new Error('This does not look like a valid .docx Word document.');
  const entries=view.getUint16(end+10,true),directory=view.getUint32(end+16,true),decoder=new TextDecoder();
  let cursor=directory;
  for(let i=0;i<entries;i++){
    if(view.getUint32(cursor,true)!==0x02014b50)throw new Error('The Word document could not be read.');
    const method=view.getUint16(cursor+10,true),compressedSize=view.getUint32(cursor+20,true),nameLength=view.getUint16(cursor+28,true),extraLength=view.getUint16(cursor+30,true),commentLength=view.getUint16(cursor+32,true),localOffset=view.getUint32(cursor+42,true);
    const name=decoder.decode(bytes.slice(cursor+46,cursor+46+nameLength));
    if(name==='word/document.xml'){
      const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true),start=localOffset+30+localNameLength+localExtraLength,compressed=bytes.slice(start,start+compressedSize);
      let xml;
      if(method===0)xml=decoder.decode(compressed);
      else if(method===8)xml=decoder.decode(await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      else throw new Error('This Word document uses an unsupported compression format.');
      const documentXml=new DOMParser().parseFromString(xml,'application/xml');
      if(documentXml.querySelector('parsererror'))throw new Error('The Word document text could not be read.');
      return [...documentXml.getElementsByTagName('w:p')].map(p=>[...p.getElementsByTagName('w:t')].map(t=>t.textContent).join('').trim()).filter(Boolean);
    }
    cursor+=46+nameLength+extraLength+commentLength;
  }
  throw new Error('No question text was found in this Word document.');
}
function parseWordGame(paragraphs) {
  const rows=[];let current=null;
  for(const raw of paragraphs){
    const line=raw.trim();
    const title=line.match(/^game\s+title\s*:\s*(.+)$/i);if(title)continue;
    const question=line.match(/^(?:question\s*\d*\s*[:.)-]?|\d+[.)])\s*(.+)$/i);
    if(question){if(current)rows.push(current);current={question:question[1].trim(),options:[],answer:'',difficulty:'Medium'};continue;}
    if(!current)continue;
    const option=line.match(/^([A-D])\s*[.)-]\s*(.+)$/i);
    if(option){current.options['ABCD'.indexOf(option[1].toUpperCase())]=option[2].trim();continue;}
    const answer=line.match(/^(?:correct\s+answer|answer)\s*:\s*(.+)$/i);if(answer){current.answer=answer[1].trim();continue;}
    const difficulty=line.match(/^difficulty\s*:\s*(easy|medium|hard)$/i);if(difficulty)current.difficulty=difficulty[1];
  }
  if(current)rows.push(current);
  if(!rows.length)throw new Error('No questions found. Use the Playroom AI prompt and keep each question in the requested Word layout.');
  return rows.map(row=>({...row,options:Array.from({length:4},(_,index)=>row.options[index]||'')}));
}
const aiGamePrompt=`Create a polished, editable Microsoft Word document (.docx) containing multiple-choice questions for AB Playroom. Replace every bracketed placeholder with my choices before generating the document.\n\nGAME TYPE / CATEGORY: [e.g. Bible quiz, office games, riddles, world history]\nTOPIC OR SCOPE: [specific subjects to cover]\nNUMBER OF QUESTIONS: [number, up to 300]\nDIFFICULTY: [Easy, Medium, Hard, or a balanced mix]\nAUDIENCE: [who will play]\nCOUNTRY OR CULTURAL CONTEXT: [optional]\n\nRequirements:\n- Create exactly the requested number of original, accurate questions.\n- Give every question exactly four distinct choices labelled A), B), C), and D).\n- Include the correct answer and difficulty for every question.\n- Keep the correct answers and explanations out of the question text; the answer key is included in the structured lines below.\n- Use plain paragraphs, not tables, and follow this exact layout throughout so the game can import it:\n\nGame title: [short game name]\nQuestion 1: [question text]\nA) [choice]\nB) [choice]\nC) [choice]\nD) [choice]\nCorrect answer: [A, B, C, or D]\nDifficulty: [Easy, Medium, or Hard]\n\nQuestion 2: [question text]\nA) [choice]\nB) [choice]\nC) [choice]\nD) [choice]\nCorrect answer: [A, B, C, or D]\nDifficulty: [Easy, Medium, or Hard]\n\nContinue the same structure for every question. Save the result as a .docx Word document.`;
async function hostSetup(initialCategory = 'all', pictionaryOnly = false, showCustomUpload = false) {
  selectedMode = 'individual';
  let catalog;
  try { catalog = await api('catalog'); } catch (e) { showToast(e.message); return; }
  let customQuestions=null,customGameName='';
  const categoryCount = (category, difficulty) => category === 'all'
    ? catalog.categories.reduce((sum, name) => sum + catalog.counts[name][difficulty], 0)
    : category === 'custom'
      ? (customQuestions||[]).filter(q=>difficulty==='Mixed'||q.difficulty===difficulty).length
      : (catalog.counts[category]?.[difficulty] || 0);
  const categoryOptions = `<option value="all">Mix all games</option>${catalog.categories.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('')}`;
  const difficultyOptions = [['Mixed','Mixed (Easy, Medium & Hard)'],...catalog.difficulties.map(level=>[level,level])].map(([value,label])=>`<option value="${value}">${label}</option>`).join('');
  const customUploadMarkup = showCustomUpload ? `<div class="field"><label for="customGameFile">Upload your own game (optional)</label><input id="customGameFile" type="file" accept=".docx,.csv,.json,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,application/json" /><small>Best option: upload a Word document made with the prompt below. Keep questions in the requested layout. CSV and JSON files are also accepted.</small><div class="prompt-box"><label for="aiGamePrompt">Prompt for your AI tool</label><textarea id="aiGamePrompt" readonly rows="7"></textarea><button class="btn btn-light" type="button" id="copyPromptBtn">Copy AI prompt</button></div></div>` : '';
  frame(`<section class="card narrow"><button class="btn btn-ghost back-main" id="backMainBtn" type="button">Back to main page</button><div class="eyebrow">Set up your room</div><h1>Host a game</h1><p class="sub">Choose a game bank, difficulty, question count, and timer.</p><div class="field"><label for="hostName">Host name</label><input id="hostName" maxlength="32" value="AB Consulting host" /></div><div class="field"><label>Game mode</label><div class="mode-grid"><button class="mode-option ${selectedMode==='individual'?'selected':''}" data-mode="individual"><span class="mode-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="3.5"/><path d="M5 20v-2a7 7 0 0 1 14 0v2Z"/></svg></span><strong>Individual</strong><small>Everyone plays for their own score.</small></button><button class="mode-option ${selectedMode==='team'?'selected':''}" data-mode="team"><span class="mode-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="3"/><circle cx="17" cy="8" r="2.5"/><path d="M2.5 20v-1.5a6.5 6.5 0 0 1 13 0V20Zm13-5a4.5 4.5 0 0 1 6 4"/></svg></span><strong>Team play</strong><small>A captain names each team; up to 10 teams can play.</small></button></div></div>${customUploadMarkup}<div class="field"><label for="category">Question bank</label><select id="category">${categoryOptions}</select></div><div class="field"><label for="difficulty">Difficulty</label><select id="difficulty">${difficultyOptions}</select></div><div class="round-settings"><div class="field"><label for="triviaCount">Quiz questions</label><input id="triviaCount" type="number" min="0" max="${categoryCount(initialCategory, 'Mixed')}" value="${pictionaryOnly ? 0 : 20}" /></div><div class="field"><label class="check-label"><input id="includePictionary" type="checkbox" ${pictionaryOnly?'checked':''} /> Include Pictionary</label><div id="pictionarySettings" ${pictionaryOnly?'':'hidden'}><label for="pictionaryCount">Number of picture cards (1-20)</label><input id="pictionaryCount" type="number" min="1" max="20" value="${pictionaryOnly?5:5}" /></div></div></div><div class="timer-setting"><div><label for="duration">Quiz timer</label><small>Pictionary has no countdown; the host advances those cards.</small></div><select id="duration"><option value="10">10 seconds</option><option value="15" selected>15 seconds</option><option value="20">20 seconds</option><option value="30">30 seconds</option><option value="45">45 seconds</option><option value="60">60 seconds</option><option value="90">90 seconds</option></select></div><div id="rulesPreview">${rulesMarkup(selectedMode, pictionaryOnly ? 5 : 0)}</div><button class="btn btn-primary full" id="createBtn">Create room</button><button class="btn btn-ghost full" id="backBtn" style="margin-top:9px">Back</button></section>`);
  const categoryEl=document.querySelector('#category'),difficultyEl=document.querySelector('#difficulty'),countEl=document.querySelector('#triviaCount'),picToggle=document.querySelector('#includePictionary'),picInput=document.querySelector('#pictionaryCount');
  categoryEl.value=initialCategory;
  if(showCustomUpload){
    document.querySelector('#aiGamePrompt').value=aiGamePrompt;
    document.querySelector('#copyPromptBtn').onclick=async()=>{try{await navigator.clipboard.writeText(aiGamePrompt);showToast('AI prompt copied. Replace the bracketed placeholders before using it.');}catch{const promptEl=document.querySelector('#aiGamePrompt');promptEl.select();document.execCommand('copy');showToast('AI prompt copied. Replace the bracketed placeholders before using it.');}};
  }
  const updateAvailable=()=>{const max=categoryCount(categoryEl.value,difficultyEl.value);countEl.max=String(max);if(Number(countEl.value)>max)countEl.value=max;};
  const updateRules=()=>{document.querySelector('#rulesPreview').innerHTML=rulesMarkup(selectedMode,picToggle.checked?Number(picInput.value)||5:0);};
  updateAvailable();
  if(showCustomUpload) document.querySelector('#customGameFile').onchange=async event=>{
    const file=event.target.files?.[0];if(!file)return;
    try{const parsed=await readGameFile(file);customQuestions=parsed.questions;customGameName=parsed.gameName;categoryEl.querySelector('option[value="custom"]')?.remove();const option=document.createElement('option');option.value='custom';option.textContent=`Uploaded: ${customGameName} (${customQuestions.length} questions)`;categoryEl.append(option);categoryEl.value='custom';categoryEl.disabled=true;countEl.value=customQuestions.length;updateAvailable();showToast(`${customQuestions.length} questions loaded.`);}
    catch(e){customQuestions=null;customGameName='';event.target.value='';categoryEl.disabled=false;categoryEl.querySelector('option[value="custom"]')?.remove();categoryEl.value='all';countEl.value=20;updateAvailable();showToast(e.message);}
  };
  categoryEl.onchange=updateAvailable;difficultyEl.onchange=updateAvailable;
  picToggle.onchange=()=>{document.querySelector('#pictionarySettings').hidden=!picToggle.checked;if(!picToggle.checked)picInput.value='0';else if(Number(picInput.value)<1)picInput.value='5';updateRules();};
  picInput.oninput=updateRules;
  document.querySelectorAll('.mode-option').forEach(btn=>btn.onclick=()=>{selectedMode=btn.dataset.mode;document.querySelectorAll('.mode-option').forEach(b=>b.classList.toggle('selected',b===btn));updateRules();});
  document.querySelector('#backBtn').onclick=home;
  document.querySelector('#backMainBtn').onclick=home;
  document.querySelector('#createBtn').onclick=async()=>{try{const result=await api('create',{mode:selectedMode,hostName:document.querySelector('#hostName').value,duration:Number(document.querySelector('#duration').value),triviaCount:Number(countEl.value),pictionaryCount:picToggle.checked?Number(picInput.value):0,category:categoryEl.value,difficulty:difficultyEl.value,customGameName,customQuestions});localRole='host';localCode=result.game.code;hostToken=result.token;sessionStorage.setItem(`ab-host-${localCode}`,hostToken);state=result.game;history.replaceState({},'',`/?host=${localCode}`);connect(localCode,true);render();}catch(e){showToast(e.message);}};
}
function joinForm() {
  frame(`<section class="card narrow"><div class="eyebrow">Your team is waiting</div><h1>Join the game</h1><p class="sub">Enter the room code shown on the shared screen.</p><div class="field"><label for="roomCode">6-digit room code</label><input id="roomCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="e.g. 482 615" /></div><div class="field"><label for="playerName">Your name</label><input id="playerName" maxlength="24" placeholder="What should we call you?" /></div><div class="field" id="teamField" style="display:none"><label for="teamName">Create your team name</label><input id="teamName" maxlength="24" placeholder="Choose a name for your team" /><small>One team leader per team &bull; up to 10 teams</small></div><button class="btn btn-primary full" id="joinSubmit">Join the game &rarr;</button><button class="btn btn-ghost full" id="backBtn" style="margin-top:9px">Back</button></section>`);
  document.querySelector('#roomCode').oninput=e=>e.target.value=e.target.value.replace(/\D/g,'').slice(0,6);
  document.querySelector('#backBtn').onclick=home;
  document.querySelector('#joinSubmit').onclick=async()=>{const code=document.querySelector('#roomCode').value.trim();try{const check=await api(`state?code=${encodeURIComponent(code)}`);document.querySelector('#teamField').style.display=check.game.mode==='team'?'grid':'none';if(check.game.mode==='team'&&!document.querySelector('#teamName').value.trim()){showToast('Enter a name for your team.');return;}const team=check.game.mode==='team'?document.querySelector('#teamName').value.trim():'';const result=await api('join',{code,name:document.querySelector('#playerName').value,team,createTeam:check.game.mode==='team'});localRole='player';localCode=code;playerId=result.playerId;localStorage.setItem(`ab-player-${code}`,JSON.stringify({id:playerId}));history.replaceState({},'',`/?join=${code}`);connect(code);}catch(e){showToast(e.message);}};
}
function scoreRows() {
  if(!state) return '';
  const scoreText=value=>Number.isInteger(value)?value.toLocaleString():value.toFixed(1);
  const scoring=localRole==='host'&&state.status==='question'&&state.questions[state.questionIndex]?.type==='pictionary';
  const winnerId=state.pictionaryWinner?.playerId;
  const accepted=Boolean(winnerId);
  if(state.mode==='team'){
    const teams={};state.players.forEach(p=>{if(!teams[p.team])teams[p.team]={name:p.team,score:0,count:0,captain:p.leader?p:null};teams[p.team].score+=p.score;teams[p.team].count++;if(p.leader)teams[p.team].captain=p});
    return Object.values(teams).sort((a,b)=>b.score-a.score).map((t,i)=>{
      const player=t.captain||state.players.find(p=>p.team===t.name);
      const response=player?.responseText?`<span class="leader-sub">${escapeHtml(player.responseText)} - ${(player.responseMs/1000).toFixed(1)}s</span>`:`<span class="leader-sub">${t.count} player${t.count===1?'':'s'}</span>`;
      const award=scoring&&player?.responseText?`<button class="award-btn" data-player="${player.id}" ${accepted?'disabled':''}>${player.id===winnerId?'Selected':(accepted?'Closed':'Correct +1')}</button>`:'';
      return `<div class="leader-row"><span class="rank">${i+1}</span><div><span class="leader-name">${escapeHtml(t.name)}</span>${response}</div><span class="score">${scoreText(t.score)}</span>${award}</div>`;
    }).join('')||'<div class="empty-state">Teams will appear here.</div>';
  }
  return [...state.players].sort((a,b)=>b.score-a.score).map((p,i)=>`<div class="leader-row"><span class="rank">${i+1}</span><div><span class="leader-name">${escapeHtml(p.name)}</span>${scoring&&p.responseText?`<span class="leader-sub">${escapeHtml(p.responseText)} - ${(p.responseMs/1000).toFixed(1)}s</span>`:(p.answered?'<span class="leader-sub">Answer received</span>':'')}</div><span class="score">${scoreText(p.score)}</span>${scoring&&p.responseText?`<button class="award-btn" data-player="${p.id}" ${accepted?'disabled':''}>${p.id===winnerId?'Selected':(accepted?'Closed':'Correct +1')}</button>`:''}</div>`).join('')||'<div class="empty-state">Players will appear here.</div>';
}
function lobby() {
  const gameTitle=state.customGameName||(state.category==='all'?'Mixed game from all banks':state.category);
  frame(`<div class="topline"><span class="pill"><i class="live-dot"></i> ROOM OPEN</span><span class="pill">${state.mode==='team'?'TEAM PLAY':'INDIVIDUAL PLAY'}</span></div><div class="host-layout"><section class="panel"><div class="eyebrow">Join on your phone</div><div class="room-code">${state.code}</div><p class="muted">Open this address on any network:</p><div class="join-code" style="font-size:16px;letter-spacing:0;color:var(--blue);word-break:break-all">${escapeHtml(state.joinUrl)}</div><p class="muted" style="margin-top:9px">Then tap "Join with a code" and enter the room code above.</p><div class="qr-note">Keep this screen open. Team captains create their team names on their phones. Up to 10 teams can join.</div><div class="section-head"><div><h2>${state.mode==='team'?'Team captains in the room':'Players in the room'}</h2><p>${state.players.length} joined so far</p></div></div><div class="players">${state.players.map(p=>`<span class="player-chip">${escapeHtml(p.name)}${p.team?`<span class="team-chip">&bull; ${escapeHtml(p.team)}</span>`:''}</span>`).join('')||'<div class="empty-state" style="width:100%">Waiting for your team to join.</div>'}</div></section><aside class="panel"><div class="eyebrow">Ready when you are</div><h2>Let's play.</h2><p class="muted">${escapeHtml(gameTitle)} � ${state.difficulty} � ${state.triviaCount} questions${state.pictionaryCount?` + ${state.pictionaryCount} Pictionary cards`:''} &bull; ${state.triviaCount?`${state.duration}s quiz timer`:'Pictionary is untimed'}</p>${rulesMarkup(state.mode,state.pictionaryCount)}<div class="dash-stats"><div class="stat"><strong>${state.players.length}</strong><span>${state.mode==='team'?'Captains':'Players'}</span></div><div class="stat"><strong>${state.triviaCount+state.pictionaryCount}</strong><span>Rounds</span></div><div class="stat"><strong>${state.triviaCount?`${state.duration}s`:'-'}</strong><span>Quiz timer</span></div></div><button class="btn btn-primary full" id="startBtn" ${state.players.length?'':'disabled'} style="margin-top:22px">${state.players.length?'Start game':'Waiting for first player'}</button><p class="muted" style="font-size:11px;margin-top:10px">${state.players.length?'Starting closes the room to new players.':'Start becomes available after at least one player joins with the room code.'}</p></aside></div>`);
  document.querySelector('#startBtn').onclick=async()=>{try{await api('start',{code:localCode,token:hostToken});}catch(e){showToast(e.message);}};
}
function questionView() {
  const q=state.questions[state.questionIndex]; if(!q)return;
  const count=state.players.filter(p=>p.answered).length;
  const isHost=localRole==='host'; const own=state.players.find(p=>p.id===playerId); const answered=own?.answered;
  const isPic=q.type==='pictionary';
  const seconds=isHost&&!isPic&&state.endsAt?Math.max(0,Math.ceil((state.clientEndsAt-Date.now())/1000)):null;
  const revealed=state.status==='reveal';
  const options=isPic?'':q.options.map((option,i)=>`<button class="answer-card ${COLORS[i]} ${revealed?(i===q.correct?'correct':(i===own?.answer?'wrong':'')):''}" data-answer="${i}" ${isHost||answered||revealed?'disabled':''}><span class="letter">${['A','B','C','D'][i]}</span><span>${escapeHtml(option)}</span></button>`).join('');
  const label=isPic?`PICTIONARY ${q.ordinal} OF ${q.total}`:`QUESTION ${q.ordinal} OF ${q.total}`;
  const image=isPic?`<img class="pictionary-image" src="${escapeHtml(q.image)}" alt="Pictionary picture clue ${q.number}" />`:'';
  const prompt=isPic?(isHost?'Live guesses and response times. Select the closest correct one.':(state.mode==='team'?(own?.leader?'Type a guess for your team; the host sees it live.':'Your captain is entering the team guess.'):'Type your guess; the host sees it live.')):(isHost?'Display the question for the room':(state.mode==='team'?'Team leader: choose an answer for your team':'Tap one answer on your phone'));
  const input=isPic&&!isHost&&!revealed&&!state.pictionaryWinner&&(state.mode!=='team'||own?.leader)?`<form id="pictionaryForm" class="pictionary-form"><input id="pictionaryInput" maxlength="100" autocomplete="off" placeholder="Start typing your answer" aria-label="Type your Pictionary answer" /><span class="live-hint">Your answer appears live to the host</span></form>`:'';
  const roundResults=revealed&&state.roundResults?.length?`<div class="round-results"><div class="round-results-title">Answers by response time</div>${state.roundResults.map((result,index)=>`<div class="round-result ${result.correct?'is-correct':'is-wrong'}"><span class="rank">${index+1}</span><div><strong>${escapeHtml(result.label)}</strong><span class="leader-sub">${escapeHtml(result.answer)} � ${(result.milliseconds/1000).toFixed(1)}s</span></div><span class="result-mark">${result.correct?'Correct':''}${result.bonus?' +0.5':''}</span></div>`).join('')}</div>`:'';
  const answerReveal=revealed?`<div class="answer-reveal"><div class="eyebrow">Correct answer</div><div class="answer-text">${escapeHtml(state.correctAnswer||'No correct answer was accepted.')}</div>${state.fastestResponse?`<div class="fastest-response">First correct: <strong>${escapeHtml(state.fastestResponse.label)}</strong> - ${(state.fastestResponse.milliseconds/1000).toFixed(1)} seconds <b>+0.5 points</b></div>`:'<div class="fastest-response">No correct answer this round.</div>'}${roundResults}</div>`:'';
  const accepted=isPic&&state.pictionaryWinner?`<div class="answer-reveal"><div class="eyebrow">Host selected - 1 point awarded</div><div class="answer-text">${escapeHtml(state.pictionaryWinner.text)}</div><div class="fastest-response"><strong>${escapeHtml(state.pictionaryWinner.label)}</strong> - ${(state.pictionaryWinner.milliseconds/1000).toFixed(1)} seconds</div></div>`:'';
  const answerCount=isPic?`${count} of ${state.mode==='team'?state.players.filter(p=>p.leader).length:state.players.length} ${state.mode==='team'?'teams':'players'} typing`:`${count} of ${state.players.length} answered`;
  frame(`<div class="topline"><span class="pill"><i class="live-dot"></i>${revealed?'ANSWER REVEAL':label}</span><span class="pill">ROOM ${state.code}</span></div><div class="host-layout"><section class="panel question-panel"><div class="topline"><span class="muted">${prompt}</span><span class="timer" id="timer">${isPic?'NO TIMER':(isHost?`${seconds}s`:'LIVE')}</span></div><div class="question-meta">${escapeHtml(isPic?'PICTIONARY':`${q.category} � ${q.topic || ''} � ${q.difficulty || ''}`)}</div><h2>${escapeHtml(q.text)}</h2>${image}${isPic?(accepted||input):revealed?answerReveal:`<div class="question-options">${options}</div>`}${!isPic&&!revealed?`<div class="meter"><span id="meterFill" style="width:${Math.max(0,Math.min(100,(seconds||0)/(state.duration||15)*100))}%"></span></div>`:''}<div class="answer-count">${isPic?(state.pictionaryWinner?'Host can move to the next card when ready.':answerCount):revealed?'Next round starts in 3 seconds':answerCount}</div>${!isHost&&answered&&!isPic?'<div class="notice">Answer received. Watch the main screen for the result.</div>':''}</section><aside class="panel"><div class="eyebrow">${state.mode==='team'?'Team standings':'Current leaderboard'}</div><h2>${revealed?'Round results':'Top of the room'}</h2>${isPic&&isHost&&!state.pictionaryWinner?'<p class="muted">Choose the closest correct answer. Its team or player receives 1 point.</p>':''}<div class="leader-list">${scoreRows()}</div>${isHost?`<button class="btn btn-primary full" id="nextBtn" style="margin-top:18px">${isPic?(state.questionIndex+1>=state.questions.length?'Finish game':'Next Pictionary card'):revealed?(state.questionIndex+1>=state.questions.length?'Skip to final scores':'Skip to next round'):'Next / reveal answer'}</button>`:''}</aside></div>`);
  if(isHost){
    if(!revealed&&!isPic){clearInterval(tickTimer);tickTimer=setInterval(()=>{const t=document.querySelector('#timer'),m=document.querySelector('#meterFill');if(!t||state.status!=='question')return;const left=Math.max(0,Math.ceil((state.clientEndsAt-Date.now())/1000));t.textContent=`${left}s`;if(m)m.style.width=`${left/(state.duration||15)*100}%`;},250);}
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







