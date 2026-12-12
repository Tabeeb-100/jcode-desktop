'use strict';
/* panels-v2.js — Agent 7/10. Guarded, idempotent. No global pollution except window.PanelsV2 / window.initPanelsV2.
   Load order: <link panels-v2.css> + <script panels-v2.js> AFTER app.js/stage.js. Safe to call repeatedly / in browser preview. */
(function(){
if(window.__panelsV2Installed) return; window.__panelsV2Installed=true;
const LS='jcode-desktop-v1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const arr=v=>Array.isArray(v)?v:(v==null?[]:[v]);
const asObj=v=>v&&typeof v==='object'?v:{};
const fmtDate=v=>{if(v==null||v==='')return'';const d=new Date(v);return isNaN(d)?String(v):d.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});};
const fmtTime=v=>{if(v==null||v==='')return'';const d=new Date(v);return isNaN(d)?String(v):d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});};
function settings(){try{const d=JSON.parse(localStorage.getItem(LS)||'{}');return asObj(d.settings);}catch(e){return{};}}
function persistSettings(patch){try{const d=JSON.parse(localStorage.getItem(LS)||'{}');d.settings={...(d.settings||{}),...patch};localStorage.setItem(LS,JSON.stringify(d));}catch(e){}}
function notify(msg){try{if(typeof window.toast==='function')return window.toast(msg);}catch(e){} const t=document.querySelector('#toast');if(t){t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2600);}}
function badge(text,cls){return text?`<span class="pv2-badge ${esc(cls||'')}">${esc(text)}</span>`:'';}
function head(title,sub,b){return `<div class="pv2-head"><div><div class="pv2-title">${esc(title)}</div>${sub?`<div class="pv2-sub">${esc(sub)}</div>`:''}</div>${b||''}</div>`;}
function emptyState(title,body){return `<div class="pv2-empty"><strong>${esc(title)}</strong>${esc(body||'Nothing to show yet.')}</div>`;}
function alertBox(text,cls){return text?`<div class="pv2-alert ${esc(cls||'')}">${esc(text)}</div>`:'';}
function statusPill(s){const v=String(s||'').toLowerCase();const cls=['ok','on','active','done','ready','connected','enabled'].includes(v)?'ok':['err','error','failed','off','disabled','disconnected'].includes(v)?'err':['warn','pending','loading'].includes(v)?'warn':'';return `<span class="pv2-pill ${cls}">${esc(s)}</span>`;}
function card(o){o=asObj(o);return `<article class="pv2-card" ${o.tabindex?'tabindex="0"':''}>${o.head||''}<h3>${esc(o.title||'Untitled')}</h3>${o.meta?`<div class="pv2-meta">${esc(o.meta)}</div>`:''}${o.body||''}${o.actions?`<div class="pv2-actions">${o.actions}</div>`:''}</article>`;}
function kv(pairs){const rows=pairs.filter(p=>p&&p[1]!==''&&p[1]!=null).map(p=>`<dt>${esc(p[0])}</dt><dd>${esc(p[1])}</dd>`).join('');return rows?`<dl class="pv2-kv">${rows}</dl>`:'';}
function skeleton(n){return `<div class="pv2-grid" aria-busy="true">${Array.from({length:n||3},()=>'<div class="pv2-card"><div class="pv2-skel" style="width:60%"></div><div class="pv2-skel" style="width:90%;margin-top:10px"></div><div class="pv2-skel" style="width:75%;margin-top:8px"></div></div>').join('')}</div>`;}
/* generic adapter: prefer opts.adapters.X, then window.PanelsV2Adapters.X, then window.jcodeAPI.X (camel list*), then null */
function adapter(name,opts){
  const a=[asObj(opts).adapters,asObj(window.PanelsV2Adapters),asObj(window.jcodeAPI)];
  for(const src of a){const f=src[name];if(typeof f==='function')return f;}
  return null;
}
async function fetchData(kind,opts){
  opts=asObj(opts);
  const map={calendar:opts.calendarData,gmail:opts.gmailData,mcp:opts.mcpData,memory:opts.memoryData,schedule:opts.scheduleData,skills:opts.skillsData};
  if(map[kind]!=null)return map[kind];
  const names={calendar:['listCalendar','listEvents','calendar.list'],gmail:['listGmail','listMessages','gmail.list'],mcp:['listMcp','listMCPServers','mcp.list'],memory:['listMemory','memory.list'],schedule:['listSchedule','listSchedules','listTasks','schedule.list'],skills:['listSkills'],files:['listFiles']};
  for(const n of (names[kind]||[])){const f=adapter(n,opts);if(f){try{return await f(kind==='memory'?{cwd:opts.cwd,query:opts.query||''}:opts.cwd);}catch(e){return{__error:String(e&&e.message||e)};}}}
  return null;
}
function errorOf(d){if(d&&typeof d==='object'&&d.__error)return d.__error;if(d&&typeof d==='object'&&d.error)return typeof d.error==='string'?d.error:JSON.stringify(d.error);return null;}
function listOf(d,keys){if(Array.isArray(d))return d;if(d&&typeof d==='object'){for(const k of keys){if(Array.isArray(d[k]))return d[k];}const ks=Object.keys(d).filter(k=>Array.isArray(d[k]));if(ks.length===1)return d[ks[0]];}return[];}

/* ---------- pure renderers: ({data,settings,query,opts}) -> HTML string. No DOM writes. ---------- */
function renderSettings(input){
  input=asObj(input);const s={...settings(),...asObj(input.settings)};
  const providers=arr(input.providers).length?arr(input.providers):['auto','jcode','claude','openai','openai-api','openrouter','deepseek','groq','ollama','lmstudio','copilot','gemini','cursor','xai','mistral','togetherai','perplexity','zai'];
  const themes=[['light','Light'],['dark','Dark'],['system','System (follow Windows)']];
  const toolOpts=[['summary','Summary (one collapsed line per reply)'],['hidden','Hidden (replies only)'],['full','Full (every tool card)']];
  const sel=(opts,v)=>opts.map(o=>`<option value="${esc(o[0])}"${String(v)===String(o[0])?' selected':''}>${esc(o[1])}</option>`).join('');
  return `${head('Settings','Jcode Desktop talks to your local jcode agent (jcode run --ndjson). Shortcuts: Enter send, Shift+Enter new line, Ctrl+N new chat.')}
  <form data-pv2-settings novalidate>
   <div class="pv2-field"><label for="pv2Name">Display name</label><input class="pv2-input" id="pv2Name" name="name" type="text" value="${esc(s.name||'jcode agent')}"></div>
   <div class="pv2-field"><label for="pv2Cwd">Default working folder</label><input class="pv2-input" id="pv2Cwd" name="cwd" type="text" value="${esc(s.cwd||'')}" placeholder="C:\\Users\\you\\project"><div class="pv2-hint">Used for new chats and tool calls. Leave empty for your home folder.</div></div>
   <div class="pv2-row">
    <div class="pv2-field"><label for="pv2Provider">Provider</label><select class="pv2-select" id="pv2Provider" name="provider">${sel(providers.map(p=>[p,p]),s.provider||'auto')}</select></div>
    <div class="pv2-field"><label for="pv2Model">Model override</label><input class="pv2-input" id="pv2Model" name="model" type="text" value="${esc(s.model||'')}" placeholder="e.g. claude-opus-4-6 (blank = provider default)"></div>
   </div>
   <div class="pv2-row">
    <div class="pv2-field"><label for="pv2Theme">Appearance</label><select class="pv2-select" id="pv2Theme" name="theme">${sel(themes,s.theme||'system')}</select><div class="pv2-hint">Dark uses the #1f1f1f surface. The theme button in the top bar does the same thing.</div></div>
    <div class="pv2-field"><label for="pv2ToolDisplay">Tool activity</label><select class="pv2-select" id="pv2ToolDisplay" name="toolDisplay">${sel(toolOpts,['summary','hidden','full'].includes(s.toolDisplay)?s.toolDisplay:'summary')}</select><div class="pv2-hint">Summary keeps chats short: expand Tool activity on any reply to see every step.</div></div>
   </div>
   <div class="pv2-actions"><button type="button" class="pv2-btn" data-pv2-action="cancel">Cancel</button><button type="submit" class="pv2-btn primary">Save</button></div>
  </form>`;
}
function renderCalendar(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  if(input.loading)return head('Calendar','Upcoming events.')+skeleton(3);
  const evs=listOf(data,['events','items','calendars']).filter(e=>asObj(e));
  const body=evs.length?`<div class="pv2-grid wide">${evs.map(e=>{e=asObj(e);const when=e.start||e.when||e.date||e.startsAt;return card({title:e.title||e.summary||e.name||'Untitled event',meta:[fmtDate(when),e.location].filter(Boolean).join(' · '),body:`${e.description?`<p>${esc(e.description)}</p>`:''}${kv([['Ends',fmtDate(e.end||e.endsAt)],['Calendar',e.calendar||e.calendarId],['Attendees',arr(e.attendees).map(a=>typeof a==='string'?a:((a&&a.email)||(a&&a.name)||'')).filter(Boolean).join(', ')]])}`});}).join('')}</div>`
   :emptyState('No events','No calendar bridge is connected yet, or there are no upcoming events. Wire window.jcodeAPI.listCalendar (or PanelsV2Adapters.listCalendar) to populate this panel.');
  return `${head('Calendar','Upcoming events.',badge(err?'error':data!=null?'connected':'not connected',err?'err':data!=null?'ok':'warn'))}${alertBox(err,'err')}${body}`;
}
function renderGmail(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  if(input.loading)return head('Gmail','Inbox.')+skeleton(3);
  const msgs=listOf(data,['messages','threads','items','emails']);
  const q=String(input.query||'').toLowerCase();
  const filtered=q?msgs.filter(m=>JSON.stringify(asObj(m)).toLowerCase().includes(q)):msgs;
  const body=filtered.length?`<ul class="pv2-list">${filtered.map(m=>{m=asObj(m);const from=typeof m.from==='string'?m.from:(m.from&&((m.from.name||'')+' '+(m.from.email||'')).trim())||m.sender||'';return `<li>${card({title:m.subject||m.title||'(no subject)',meta:[from,fmtDate(m.date||m.receivedAt||m.internalDate)].filter(Boolean).join(' · '),body:`${m.snippet||m.preview?`<p>${esc(m.snippet||m.preview)}</p>`:''}${m.unread||m.isUnread?statusPill('unread'):''}`})}</li>`;}).join('')}</ul>`
   :emptyState(q?'No matches':'Inbox empty',q?'No messages match your search.':'No Gmail bridge is connected yet. Wire window.jcodeAPI.listGmail (or PanelsV2Adapters.listGmail) to populate this panel.');
  return `${head('Gmail','Inbox.',badge(err?'error':data!=null?'connected':'not connected',err?'err':data!=null?'ok':'warn'))}${alertBox(err,'err')}${body}`;
}
function renderMcp(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  if(input.loading)return head('MCP servers','Model Context Protocol servers available to the agent.')+skeleton(3);
  const servers=listOf(data,['servers','items','tools']);
  const body=servers.length?`<div class="pv2-grid">${servers.map(raw=>{const s=asObj(raw);const nm=typeof raw==='string'?raw:(s.name||s.id||s.title||'');const st=s.status||s.state||(s.connected?'connected':'');const acts=nm?`<button type="button" class="pv2-btn sm mcp-action-btn" data-pv2-action="mcp-test" data-name="${esc(nm)}">Test</button><button type="button" class="pv2-btn sm mcp-action-btn" data-pv2-action="mcp-login" data-name="${esc(nm)}">Sign-in</button>`:'';const title=nm||'Server';return card({title,meta:s.command||s.url||s.transport||'',body:`${s.description?`<p>${esc(s.description)}</p>`:''}${st?statusPill(st):''}${kv([['Tools',arr(s.tools).length?arr(s.tools).map(t=>typeof t==='string'?t:t.name).filter(Boolean).join(', '):''],['Source',s.source||'']])}`,actions:acts||undefined});}).join('')}</div>`
   :emptyState('No MCP servers','No MCP bridge is connected yet. Wire window.jcodeAPI.listMcp / listMCPServers (or PanelsV2Adapters) returning [{name,status,tools[]}] to populate this panel.');
  return `${head('MCP servers','Model Context Protocol servers available to the agent.',badge(err?'error':data!=null?'connected':'not connected',err?'err':data!=null?'ok':'warn'))}${alertBox(err,'err')}${body}`;
}
function renderMemory(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  if(input.loading)return head('Memory','What the agent remembers across chats.')+skeleton(3);
  const items=listOf(data,['memories','items','entries','facts']);
  const q=String(input.query||'').toLowerCase();
  const filtered=q?items.filter(m=>JSON.stringify(asObj(m)).toLowerCase().includes(q)):items;
  const body=filtered.length?`<div class="pv2-grid wide">${filtered.map(m=>{m=asObj(m);const text=m.text||m.content||m.fact||m.value||'';return card({title:m.title||m.key||(text.length>64?text.slice(0,64)+'…':'Memory'),meta:[m.scope||m.category,fmtDate(m.updatedAt||m.createdAt)].filter(Boolean).join(' · '),body:`${text&&text!==(m.title||m.key)?`<p>${esc(text)}</p>`:''}${m.tags?arr(m.tags).map(t=>`<span class="pv2-pill">${esc(t)}</span>`).join(''):''}`});}).join('')}</div>`
   :emptyState(q?'No matches':'No memories yet',q?'No memories match your search.':'No memory bridge is connected yet. Wire window.jcodeAPI.listMemory (or PanelsV2Adapters.listMemory) returning [{text,scope,tags[]}] to populate this panel. In the terminal agent: /memory on|off|status.');
  const status=data&&typeof data==='object'&&data.status?String(data.status):'';
  return `${head('Memory','What the agent remembers across chats.',status?badge(status,'warn'):'')}${alertBox(err,'err')}${body}<div class="pv2-actions"><button type="button" class="pv2-btn sm" data-pv2-action="memory-export">Export memory…</button><button type="button" class="pv2-btn sm" data-pv2-action="memory-import">Import memory…</button></div>`;
}
function renderSchedule(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  if(input.loading)return head('Schedule','Recurring jobs and reminders.')+skeleton(3);
  const jobs=listOf(data,['jobs','tasks','items','schedules','reminders']);
  const body=jobs.length?`<div class="pv2-grid">${jobs.map(j=>{j=asObj(j);const st=j.status||(j.enabled===false?'disabled':'active');return card({title:j.title||j.name||j.task||'Job',meta:j.cron||j.schedule||j.when||'',body:`${j.prompt||j.description?`<p>${esc(j.prompt||j.description)}</p>`:''}${statusPill(st)}${kv([['Next run',fmtDate(j.nextRun||j.next)],['Last run',fmtDate(j.lastRun)],['Target',j.target||'']])}`});}).join('')}</div>`
   :emptyState('No scheduled jobs','No scheduler bridge is connected yet. Wire window.jcodeAPI.listSchedule (or PanelsV2Adapters.listSchedule) returning [{title,cron,nextRun,status}] to populate this panel.');
  return `${head('Schedule','Recurring jobs and reminders.',badge(data!=null?'connected':'not connected',err?'err':data!=null?'ok':'warn'))}${alertBox(err,'err')}${body}`;
}
function renderSkills(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  if(input.loading)return head('Skills','Skills the terminal agent loads.')+skeleton(3);
  const all=listOf(data,['skills','items']);
  const q=String(input.query||'').toLowerCase();
  const filtered=q?all.filter(s=>JSON.stringify(asObj(s)).toLowerCase().includes(q)):all;
  const d=asObj(data);const bySource={};all.forEach(s=>{const k=asObj(s).source||'skill';bySource[k]=(bySource[k]||0)+1;});
  const body=filtered.length?`<div class="pv2-grid">${filtered.map(s=>{s=asObj(s);return card({title:s.name||'Skill',meta:s.path||s.source||'',body:`${s.description?`<p>${esc(s.description)}</p>`:''}`,actions:`<button type="button" class="pv2-btn sm" data-pv2-action="insert-skill" data-name="${esc(s.name||'')}">Insert /${esc(String(s.name||'skill').replace(/^\/+/,''))}</button>`});}).join('')}</div>`
   :emptyState(q?'No matches':'No skills found',q?'No skills match your search.':'Drop a folder with a SKILL.md in ~/.jcode/skills (global) or ./.jcode/skills / ./.claude/skills (project), then reload.');
  return `${head('Skills','Skills the terminal agent loads.',badge(all.length?all.length+' loaded':err?'error':'none',err?'err':all.length?'ok':''))}
  ${alertBox(err,'err')}${Object.keys(bySource).length?`<div class="pv2-section">Sources</div><p>${Object.entries(bySource).map(([k,v])=>`<span class="pv2-pill">${esc(k)}: ${esc(v)}</span>`).join('')}</p>`:''}
  ${d.globalDir?kv([['Global dir',d.globalDir],['opencode dir',d.opencodeDir]]):''}${body}
  <div class="pv2-actions"><button type="button" class="pv2-btn" data-pv2-action="reload-skills">Reload skills</button>${d.copied?`<span class="pv2-hint">Synced ${esc(d.copied)} skill(s) from ~/.config/opencode/skills</span>`:''}</div>`;
}
function renderFiles(input){
  input=asObj(input);const data=input.data;const err=errorOf(data);
  const fmt=n=>{if(!n&&n!==0)return'';return n<1024?n+' B':n<1048576?Math.round(n/102.4)/10+' KB':Math.round(n/104857.6)/10+' MB';};
  if(input.loading)return head('Files','Browse the working folder.')+skeleton(3);
  const ents=listOf(data,['entries','items']);
  const sub=(data&&data.sub)||'';
  const body=err?emptyState('Cannot list folder',err):ents.length?`<div class="pv2-list">${ents.map(en=>{en=asObj(en);return `<div class="pv2-file-row"><button type="button" class="pv2-btn sm" data-pv2-action="${en.isDir?'open-folder':'read-file'}" data-rel="${esc(en.rel||'')}">${en.isDir?'📁':'📄'} ${esc(en.name||'')}</button><span class="pv2-meta">${en.isDir?'folder':fmt(en.size||0)}</span>${en.isDir?'':`<button type="button" class="pv2-btn sm" data-pv2-action="attach-file" data-rel="${esc(en.rel||'')}">Attach</button>`}</div>`;}).join('')}</div>`
   :emptyState('Folder empty','Nothing here yet. Pick a different working folder in Settings, or attach files with the 📎 button.');
  return `${head('Files & folders','Browse the working folder. Click a folder to open it, a file to read or attach it.',badge(data&&data.ok?'connected':'not connected',err?'err':data&&data.ok?'ok':'warn'))}${sub?`<p class="pv2-hint">📁 ${esc(sub)}</p>`:''}${body}`;
}
const RENDERERS={settings:renderSettings,calendar:renderCalendar,gmail:renderGmail,mcp:renderMcp,memory:renderMemory,schedule:renderSchedule,skills:renderSkills,files:renderFiles};
const TITLES={settings:'Settings',calendar:'Calendar',gmail:'Gmail',mcp:'MCP',memory:'Memory',schedule:'Schedule',skills:'Skills',files:'Files'};
const SEARCHABLE=new Set(['gmail','memory','skills','calendar','mcp','schedule']);

/* ---------- mount / tabs ---------- */
function openPanelsV2(tab,opts){
  opts=asObj(opts);const root=document.querySelector(opts.root||'#modalRoot')||document.querySelector('#modalRoot');if(!root)return null;
  const ov=document.createElement('div');ov.className='pv2-root';ov.setAttribute('data-pv2-instance','1');
  ov.innerHTML=`<div class="pv2-tabs" role="tablist" aria-label="Panels">${Object.keys(RENDERERS).map(k=>`<button type="button" class="pv2-tab" role="tab" data-pv2-tab="${k}" aria-selected="false">${esc(TITLES[k])}</button>`).join('')}</div><div data-pv2-body role="tabpanel"></div>`;
  const close=typeof opts.onClose==='function'?opts.onClose:()=>{ov.remove();};
  const host=document.createElement('div');host.className='modal-backdrop pv2-backdrop';host.appendChild(ov);
  const prev=ov.closest('.modal'); /* reuse existing modal frame if we were placed inside one */
  if(root.id==='modalRoot'&&typeof window.openModal==='function'&&!opts.standalone){window.openModal('');const m=root.querySelector('.modal');if(m){m.appendChild(host);}else{root.appendChild(host);}}
  else{(root||document.body).appendChild(host);}
  const bodyEl=ov.querySelector('[data-pv2-body]');const tabs=[...ov.querySelectorAll('[data-pv2-tab]')];
  let current=RENDERERS[tab]?tab:'settings';let query='';const cache={};
  async function show(key){
    current=key;tabs.forEach(t=>t.setAttribute('aria-selected',t.dataset.pv2Tab===key?'true':'false'));
    if(key==='settings'){bodyEl.innerHTML=renderSettings({settings:opts.settings});wireSettings(bodyEl);return;}
    bodyEl.innerHTML=head(TITLES[key],'Loading…')+skeleton(3);
    const data=cache[key]!==undefined?cache[key]:(cache[key]=await fetchData(key,opts));
    renderBody(key,data);
  }
  function renderBody(key,data){
    const toolbar=SEARCHABLE.has(key)?`<div class="pv2-toolbar"><input class="pv2-input" type="search" data-pv2-search placeholder="Search ${esc(TITLES[key].toLowerCase())}…" value="${esc(query)}" aria-label="Search ${esc(TITLES[key])}"><button type="button" class="pv2-btn sm" data-pv2-action="refresh">Refresh</button><button type="button" class="pv2-btn sm" data-pv2-action="close">Close</button></div>`:`<div class="pv2-toolbar"><button type="button" class="pv2-btn sm" data-pv2-action="refresh">Refresh</button><button type="button" class="pv2-btn sm" data-pv2-action="close">Close</button></div>`;
    bodyEl.innerHTML=toolbar+RENDERERS[key]({data,query,opts});
    wireBody(bodyEl,key,async()=>{delete cache[key];await show(key);});
    const s=bodyEl.querySelector('[data-pv2-search]');if(s)s.addEventListener('input',()=>{query=s.value;const pos=s.selectionStart;bodyEl.innerHTML=toolbar+RENDERERS[key]({data,query,opts});const n=bodyEl.querySelector('[data-pv2-search]');n.focus();try{n.setSelectionRange(pos,pos);}catch(e){}wireBody(bodyEl,key,async()=>{cache[key]=await fetchData(key,opts);renderBody(key,cache[key]);});});
  }
  function wireBody(scope,key,refresh){
    scope.querySelectorAll('[data-pv2-action]').forEach(b=>b.addEventListener('click',async()=>{
      const a=b.dataset.pv2Action;
      if(a==='close')close();
      if(a==='refresh'){delete cache[key];await show(key);}
      if(a==='reload-skills'){delete cache.skills;const api=window.jcodeAPI;if(api&&api.listSkills){try{cache.skills=await api.listSkills(opts.cwd);notify(cache.skills&&cache.skills.skills?cache.skills.skills.length+' skill(s) available':'Skills reloaded');}catch(e){cache.skills={__error:String(e&&e.message||e)};}}await show('skills');}
      if(a==='insert-skill'){const name=b.dataset.name;const inp=document.querySelector('#composerInput');if(inp){inp.value=' /'+String(name||'').replace(/^\/+/,'')+' ';inp.focus();inp.dispatchEvent(new Event('input',{bubbles:true}));notify('Inserted /'+name);}close();}
      if(a==='mcp-test'||a==='mcp-login'){const name=b.dataset.name;const api=window.jcodeAPI;const fn=a==='mcp-test'?(api&&api.mcpTest):(api&&api.mcpLogin);if(typeof fn!=='function'){notify('MCP '+(a==='mcp-test'?'test':'sign-in')+' unavailable in this build');}else{b.disabled=true;const old=b.textContent;b.textContent='Working…';try{const r=await fn(opts.cwd||settings().cwd||'',name);const first=String((r&&(r.stdout||r.stderr||r.error||r.path))||'').split('\n').filter(Boolean)[0]||'';notify(r&&r.ok===false?('Failed: '+first||'failed'):((a==='mcp-test'?'Test ':'Sign-in ')+name+(first?': '+first:'')));}catch(e){notify('Failed: '+((e&&e.message)||e));}finally{b.disabled=false;b.textContent=old;}}}
      if(a==='memory-export'||a==='memory-import'){const api=window.jcodeAPI;const fn=a==='memory-export'?(api&&api.memoryExport):(api&&api.memoryImport);if(typeof fn!=='function'){notify('Memory '+(a==='memory-export'?'export':'import')+' unavailable in this build');}else{b.disabled=true;const old=b.textContent;b.textContent='Working…';try{const r=await fn(opts.cwd||settings().cwd||'');const out=String((r&&(r.stdout||r.stderr||r.error||r.path))||'').split('\n').filter(Boolean)[0]||'';notify(r&&r.canceled?'Canceled':(r&&r.ok===false?('Failed: '+(out||'failed')):((a==='memory-export'?'Memory exported':'Memory imported')+(out?': '+out:''))));}catch(e){notify('Failed: '+((e&&e.message)||e));}finally{b.disabled=false;b.textContent=old;}}}
      if(a==='open-folder'){const sub=b.dataset.rel;try{delete cache.files;const api=window.jcodeAPI;if(api&&api.listFiles){cache.files=await api.listFiles({cwd:opts.cwd,sub});if(cache.files)cache.files.sub=sub;}}catch(e){cache.files={__error:String(e&&e.message||e)};}await show('files');}
      if(a==='read-file'||a==='attach-file'){const rel=b.dataset.rel;const api=window.jcodeAPI;try{if(api&&api.readFile){const r=await api.readFile({cwd:opts.cwd,rel});if(a==='attach-file'&&typeof window.__attachPickedFile==='function'){window.__attachPickedFile({name:String(rel).split('/').pop(),path:(r&&r.path)||rel,kind:(r&&r.kind)||'text',size:0,text:(r&&r.text)||''});notify('Attached '+rel);}else{const inp=document.querySelector('#composerInput');const note='\n\n--- '+rel+' ('+((r&&r.path)||rel)+') ---\n'+((r&&r.text)||'(binary/media file: ask me to inspect it)');if(inp){inp.value=(inp.value||'')+note;inp.focus();inp.dispatchEvent(new Event('input',{bubbles:true}));notify('Inserted '+rel+' into the composer');}close();}}}catch(e){notify('Read failed: '+((e&&e.message)||e));}}
    }));
  }
  function wireSettings(scope){
    const form=scope.querySelector('[data-pv2-settings]');if(!form)return;
    form.querySelector('[data-pv2-action="cancel"]').addEventListener('click',close);
    form.addEventListener('submit',e=>{
      e.preventDefault();
      const patch={name:form.name.value.trim()||'jcode agent',cwd:form.cwd.value.trim(),provider:form.provider.value,model:form.model.value.trim(),theme:form.theme.value,toolDisplay:form.toolDisplay.value};
      /* Mirror into app.js state when present (S is script-scoped in app.js, so best-effort via DOM/id sync + LS) */
      persistSettings(patch);
      try{const n=document.querySelector('#userName');if(n)n.textContent=patch.name;}catch(err){}
      try{if(typeof window.applyTheme==='function')window.applyTheme(patch.theme);}catch(err){}
      if(typeof opts.onSave==='function')opts.onSave(patch);
      notify('Settings saved');close();
    });
  }
  tabs.forEach(t=>t.addEventListener('click',()=>show(t.dataset.pv2Tab)));
  ov.querySelector('.pv2-tabs').addEventListener('keydown',e=>{
    if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;const i=tabs.indexOf(document.activeElement);if(i<0)return;
    const n=tabs[(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];n.focus();show(n.dataset.pv2Tab);
  });
  host.addEventListener('click',e=>{if(e.target===host)close();});
  const escH=e=>{if(e.key==='Escape'){document.removeEventListener('keydown',escH);close();}};
  document.addEventListener('keydown',escH);
  show(current);
  return {close,show,element:ov};
}
function initPanelsV2(opts){
  opts=asObj(opts);
  if(typeof document==='undefined')return window.PanelsV2||null;
  /* Idempotent: never create a second instance into the same root */
  const existing=document.querySelector('[data-pv2-instance]');if(existing&&!opts.force)return window.PanelsV2||null;
  /* Optional trigger buttons: [data-open-panel="calendar"] etc. */
  document.querySelectorAll('[data-open-panel]').forEach(b=>{
    if(b.dataset.pv2Bound)return;b.dataset.pv2Bound='1';
    b.addEventListener('click',()=>openPanelsV2(b.dataset.openPanel,opts));
  });
  window.PanelsV2={renderers:RENDERERS,open:openPanelsV2,init:initPanelsV2,renderSettings,renderCalendar,renderGmail,renderMcp,renderMemory,renderSchedule,renderSkills,openSettings:(o)=>openPanelsV2('settings',o)};
  return window.PanelsV2;
}
window.initPanelsV2=initPanelsV2;
window.PanelsV2={renderers:RENDERERS,open:openPanelsV2,init:initPanelsV2,renderSettings,renderCalendar,renderGmail,renderMcp,renderMemory,renderSchedule,renderSkills,openSettings:(o)=>openPanelsV2('settings',o)};
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>initPanelsV2());else initPanelsV2();}
})();
