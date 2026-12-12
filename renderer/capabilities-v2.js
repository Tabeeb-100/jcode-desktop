'use strict';
/* capabilities-v2.js — data for the Capabilities launcher (Agent 4/10).
   Load BEFORE app.js (or any launcher script): <script src="capabilities-v2.js"></script>
   Exposes: window.JCODE_CAPABILITIES (array), window.JCODE_CATEGORIES (array)
   Frozen, read-only data. No DOM, no Electron, no side effects.

   Entry shape:
     { id, name, desc, icon, category, keywords[], action:{type,...}, prompt?, slash?, exposed?, badge? }
   action.type values (launcher dispatch contract — see docs/agents/capabilities-map.md §3):
     'prompt'     -> send `action.text` (or `prompt`) as a chat message via sendMessage()/input+send
     'slash'      -> insert `action.text` (e.g. "/swarm ") into composer, focus it (pickBuiltin behaviour)
     'ui'         -> call existing desktop UI: action.fn names a global/app function ('openSettings',
                     'pickFolderFlow','openTerminalFlow','exportChatFlow','openSkillsMenu',...)
     'stage'      -> call window.JStage.* : action.fn e.g. 'replayDemo'|'stopDemo'|'onSend'
     'bridge'     -> call window.jcodeAPI[action.fn](...action.args)  (preload.js only; no new IPC exists yet)
     'prompt-seed'-> insert a natural-language seed prompt for an agent tool with no slash (gmail/calendar/browser/...)
     'external'   -> window.jcodeAPI.openExternal(action.url)
     'none'       -> display only / toast explanation (action.text)
   exposed: 'ui' (direct desktop control) | 'slash' (insert-only) | 'agent' (natural-language only) | 'none' (not reachable)
   icon: short emoji/glyph string (launcher may map by category; keep tiny and dependency-free).
*/
(function () {
  var C = [
    /* ================= Agent ================= */
    { id:'chat', name:'New chat', desc:'Start a fresh conversation (Ctrl+N)', icon:'✎', category:'Agent', keywords:['new','chat','conversation','start','blank'], exposed:'ui', action:{type:'ui',fn:'newChatFlow'} },
    { id:'send-stop', name:'Send / stop reply', desc:'Enter sends; sending again while streaming stops the run', icon:'⬆', category:'Agent', keywords:['send','stop','cancel','interrupt','submit'], exposed:'ui', action:{type:'ui',fn:'onSend'} },
    { id:'dictate', name:'Dictate', desc:'Speak, text goes into the composer (mic button)', icon:'🎤', category:'Agent', keywords:['dictate','mic','voice','speech','talk','transcribe'], exposed:'ui', action:{type:'ui',fn:'micBtnClick'} },
    { id:'live-voice', name:'Live voice (Jarvis)', desc:'Live spoken conversation with Jcode; click again to stop', icon:'🌊', category:'Agent', keywords:['live','voice','jarvis','talk','speak','conversation'], exposed:'ui', action:{type:'ui',fn:'liveBtnClick'} },
    { id:'plan', name:'Plan mode', desc:'Reason through the approach before coding', icon:'🗺', category:'Agent', keywords:['plan','planning','roadmap','design','approach'], exposed:'slash', slash:'/plan ', action:{type:'slash',text:'/plan '} },
    { id:'btw', name:'Side question (/btw)', desc:'Ask in a child session without derailing the main thread', icon:'↪', category:'Agent', keywords:['btw','side','aside','quick question','interrupt'], exposed:'slash', slash:'/btw ', action:{type:'slash',text:'/btw '} },
    { id:'context', name:'Context inspector', desc:'Assembled system prompt, effective tools, tokens and cache', icon:'⊞', category:'Agent', keywords:['context','prompt','tokens','usage','cache','window'], exposed:'slash', slash:'/context ', action:{type:'slash',text:'/context '} },
    { id:'compact', name:'Compact history', desc:'Compact conversation to save context window', icon:'🗜', category:'Agent', keywords:['compact','compress','summarize history','context','shrink'], exposed:'slash', slash:'/compact ', action:{type:'slash',text:'/compact '} },
    { id:'clear', name:'Clear conversation', desc:'Clear server conversation and client rendering state', icon:'🧹', category:'Agent', keywords:['clear','reset','fresh','wipe','cls'], exposed:'slash', slash:'/clear ', action:{type:'slash',text:'/clear '} },
    { id:'rewind', name:'Rewind / undo', desc:'Rewind to an earlier point in this session', icon:'⏪', category:'Agent', keywords:['rewind','undo','rollback','restore','back'], exposed:'slash', slash:'/rewind ', action:{type:'slash',text:'/rewind '} },
    { id:'cancel-turn', name:'Cancel turn (/cancel)', desc:'Cancel the active turn on the daemon', icon:'⛔', category:'Agent', keywords:['cancel','stop','abort','interrupt'], exposed:'slash', slash:'/cancel ', action:{type:'slash',text:'/cancel '} },
    { id:'effort', name:'Reasoning effort', desc:'Set reasoning effort for this session', icon:'🧠', category:'Agent', keywords:['effort','reasoning','thinking','deep','fast thinking'], exposed:'slash', slash:'/effort ', action:{type:'slash',text:'/effort '} },
    { id:'poke-improve', name:'Poke / improve / refactor', desc:'Daemon follow-up policies: keep pushing, self-improve, refactor', icon:'🔁', category:'Agent', keywords:['poke','improve','refactor','followup','persist','loop'], exposed:'none', slash:'/poke ', action:{type:'slash',text:'/poke '} },
    { id:'overnight', name:'Overnight run', desc:'Supervised long-running child run with status/log/review/cancel', icon:'🌙', category:'Agent', keywords:['overnight','long running','supervised','batch','all night'], exposed:'none', action:{type:'prompt-seed',text:'Run this overnight with supervision and report status/log when done: '} },
    { id:'productivity', name:'Productivity report', desc:'Real productivity report and image payload from the runtime host', icon:'📊', category:'Agent', keywords:['productivity','report','stats','activity','usage report'], exposed:'none', action:{type:'prompt-seed',text:'Show my productivity report. '} },

    /* ================= Swarm & agents ================= */
    { id:'swarm', name:'Swarm on/off/status', desc:'Multi-agent swarm: spawn/coordinate workers on todo lanes', icon:'✳', category:'Swarm', keywords:['swarm','multi agent','parallel','workers','team','spawn'], exposed:'slash', slash:'/swarm ', action:{type:'slash',text:'/swarm status'} },
    { id:'agents', name:'Agent policies', desc:'Subagent policies: swarm / review / judge / memory / ambient models', icon:'🤖', category:'Swarm', keywords:['agents','subagent','policy','model policy','roles'], exposed:'slash', slash:'/agents ', action:{type:'slash',text:'/agents '} },
    { id:'subagent', name:'Launch subagent', desc:'Launch an independent subagent worker (--model/--type)', icon:'🧩', category:'Swarm', keywords:['subagent','worker','delegate','spawn','child agent'], exposed:'slash', slash:'/subagent ', action:{type:'slash',text:'/subagent '} },
    { id:'review', name:'Review recent work', desc:'Independent swarm-worker review of recent work', icon:'🔍', category:'Swarm', keywords:['review','code review','check','audit'], exposed:'slash', slash:'/review ', action:{type:'slash',text:'/review '} },
    { id:'judge', name:'Judge recent work', desc:'Independent judge pass over recent work', icon:'⚖', category:'Swarm', keywords:['judge','evaluate','score','grade','verdict'], exposed:'slash', slash:'/judge ', action:{type:'slash',text:'/judge '} },
    { id:'autoreview', name:'Auto-review toggle', desc:'Toggle automatic review after turns', icon:'🔁', category:'Swarm', keywords:['autoreview','auto review','automatic review'], exposed:'slash', slash:'/autoreview ', action:{type:'slash',text:'/autoreview '} },
    { id:'autojudge', name:'Auto-judge toggle', desc:'Toggle automatic judge after turns', icon:'🔁', category:'Swarm', keywords:['autojudge','auto judge','automatic judge'], exposed:'slash', slash:'/autojudge ', action:{type:'slash',text:'/autojudge '} },
    { id:'swarm-prompt', name:'Swarm prompt', desc:'View/set the effective host swarm prompt (global|project)', icon:'📝', category:'Swarm', keywords:['swarm prompt','host prompt','coordinator prompt'], exposed:'none', slash:'/swarm-prompt ', action:{type:'slash',text:'/swarm-prompt '} },

    /* ================= Todos & panels ================= */
    { id:'todo', name:'Todo plan', desc:'Show the session todo plan (phases, lanes, workers)', icon:'☰', category:'Todos & panels', keywords:['todo','todos','plan','tasks','checklist','lane'], exposed:'slash', slash:'/todo ', action:{type:'slash',text:'/todo '} },
    { id:'panel', name:'Open a panel', desc:'Render Markdown/PDF in a desktop panel beside the chat', icon:'🪟', category:'Todos & panels', keywords:['panel','side panel','preview','render','markdown','pdf','artifact'], exposed:'agent', action:{type:'prompt-seed',text:'Open a panel showing '} },
    { id:'observe', name:'Observe / split view', desc:'Client side panels from the rendered conversation and tool events', icon:'👁', category:'Todos & panels', keywords:['observe','split view','splitview','side panel','watch'], exposed:'none', slash:'/observe ', action:{type:'slash',text:'/observe '} },

    /* ================= Code ================= */
    { id:'read-files', name:'Read files', desc:'Agent reads files / directories in the working folder', icon:'◎', category:'Code', keywords:['read','file','open','cat','view file'], exposed:'agent', action:{type:'prompt-seed',text:'Read '} },
    { id:'write-edit', name:'Write & edit code', desc:'Create and patch files (write / edit / apply_patch)', icon:'✎', category:'Code', keywords:['write','edit','patch','create file','code','fix'], exposed:'agent', action:{type:'prompt-seed',text:'Edit '} },
    { id:'agentgrep', name:'Search code (agentgrep)', desc:'Fast structural + text search across the workspace', icon:'⌕', category:'Code', keywords:['search','grep','find','codebase','where is','symbol'], exposed:'agent', action:{type:'prompt-seed',text:'Search the codebase for '} },
    { id:'run-commands', name:'Run commands', desc:'Agent runs commands, tests and builds in the working folder', icon:'⌘', category:'Code', keywords:['bash','shell','run command','exec','script','build','test'], exposed:'agent', action:{type:'prompt-seed',text:'Run: '} },
    { id:'git', name:'Git status', desc:'git status --short --branch via the agent host', icon:'⎇', category:'Code', keywords:['git','status','branch','diff','repo'], exposed:'slash', slash:'/git status', action:{type:'slash',text:'/git status'} },
    { id:'commit', name:'Commit changes', desc:'Agent commits current changes (/commit, /commit-push)', icon:'✓', category:'Code', keywords:['commit','save changes','git commit'], exposed:'slash', slash:'/commit ', action:{type:'slash',text:'/commit '} },
    { id:'commit-push', name:'Commit & push', desc:'Agent commits and pushes current changes', icon:'⬆', category:'Code', keywords:['commit push','push','publish','ship'], exposed:'slash', slash:'/commit-push ', action:{type:'slash',text:'/commit-push '} },
    { id:'merge', name:'Merge', desc:'Agent merges branches/worktrees on the host', icon:'⑂', category:'Code', keywords:['merge','branch','rebase'], exposed:'none', slash:'/merge ', action:{type:'slash',text:'/merge '} },
    { id:'triage', name:'Triage issues', desc:'Remote agent triage of GitHub issues/PRs', icon:'🏷', category:'Code', keywords:['triage','issues','github','pr','pull request'], exposed:'none', slash:'/triage ', action:{type:'slash',text:'/triage '} },
    { id:'project-folder', name:'Choose working folder', desc:'Pick the project folder tools run in (Projects / attach)', icon:'📁', category:'Code', keywords:['folder','project','cwd','directory','workspace','open folder'], exposed:'ui', action:{type:'ui',fn:'pickFolderFlow'} },

    /* ================= Web & browser ================= */
    { id:'websearch', name:'Search the web', desc:'Ask the agent to search the web and cite sources', icon:'◐', category:'Web & browser', keywords:['web','search','google','look up','research','internet'], exposed:'agent', action:{type:'prompt-seed',text:'Search the web for '} },
    { id:'webfetch', name:'Fetch a URL', desc:'Fetch and summarise a web page / URL', icon:'🌐', category:'Web & browser', keywords:['fetch','url','website','page','http','link'], exposed:'agent', action:{type:'prompt-seed',text:'Fetch this URL and summarise it: '} },
    { id:'browser', name:'Browser automation', desc:'Drive a real browser: open, click, type, upload, inspect DOM', icon:'🧭', category:'Web & browser', keywords:['browser','chrome','click','website','automate','scrape','ui test'], exposed:'agent', action:{type:'prompt-seed',text:'Use the browser to '} },
    { id:'open-external', name:'Open link outside', desc:'Open a URL in the system browser via the bridge', icon:'↗', category:'Web & browser', keywords:['open','link','external','browser','url'], exposed:'ui', action:{type:'bridge',fn:'openExternal'} },

    /* ================= Memory, Gmail, Calendar, schedule ================= */
    { id:'memory', name:'Memory on/off/status', desc:'Toggle memory, or schedule extraction (scheduled ≠ done)', icon:'🧠', category:'Memory & personal', keywords:['memory','remember','forget','recall','status','extract'], exposed:'slash', slash:'/memory ', action:{type:'slash',text:'/memory status'} },
    { id:'memory-browse', name:'Browse memory', desc:'Search/list remembered facts, preferences and entities', icon:'🗂', category:'Memory & personal', keywords:['memory','browse','search memory','what do you remember','facts'], exposed:'agent', action:{type:'prompt-seed',text:'Search your memory for '} },
    { id:'gmail-search', name:'Search Gmail', desc:'Find mail, read threads, list labels', icon:'✉', category:'Memory & personal', keywords:['gmail','email','mail','inbox','search mail','unread'], exposed:'agent', action:{type:'prompt-seed',text:'Search Gmail for '} },
    { id:'gmail-draft', name:'Draft / send email', desc:'Draft, revise, send, attach files, label or trash mail', icon:'✎', category:'Memory & personal', keywords:['gmail','email','draft','send mail','reply','compose'], exposed:'agent', action:{type:'prompt-seed',text:'Draft an email: '} },
    { id:'calendar', name:'Calendar', desc:'List, create, update and delete events; find free time', icon:'📅', category:'Memory & personal', keywords:['calendar','event','meeting','schedule','appointment','when am i free'], exposed:'agent', action:{type:'prompt-seed',text:'Check my calendar for '} },
    { id:'schedule', name:'Schedule a future task', desc:'Wake this session later / in N minutes to do something', icon:'⏰', category:'Memory & personal', keywords:['schedule','remind','later','timer','wake','future task','cron'], exposed:'agent', action:{type:'prompt-seed',text:'Schedule a task: '} },
    { id:'session-search', name:'Search past sessions', desc:'Find earlier conversations by keyword, date or model', icon:'🕘', category:'Memory & personal', keywords:['history','past sessions','search chats','find conversation','recall chat'], exposed:'agent', action:{type:'prompt-seed',text:'Search past sessions for '} },

    /* ================= MCP ================= */
    { id:'mcp-search', name:'Find MCP tools', desc:'Search connected MCP servers for a tool by keyword', icon:'🔌', category:'MCP', keywords:['mcp','tools','find tool','connect','server tool'], exposed:'agent', action:{type:'prompt-seed',text:'Find an MCP tool that can '} },
    { id:'mcp-manage', name:'Manage MCP servers', desc:'List/connect/disconnect/login/logout MCP servers (remote + stdio)', icon:'⚙', category:'MCP', keywords:['mcp','servers','connect','disconnect','login','oauth','remote mcp'], exposed:'agent', action:{type:'prompt-seed',text:'Show my MCP servers and their status. '} },
    { id:'codemode', name:'Chain tool calls (codemode)', desc:'Sandboxed JS to chain/filter/parallelise many tool calls', icon:'⛓', category:'MCP', keywords:['codemode','chain','parallel','batch tools','script tools'], exposed:'agent', action:{type:'prompt-seed',text:'Use codemode to chain these calls: '} },

    /* ================= Skills ================= */
    { id:'skills', name:'Skills & commands menu', desc:'Your file skills + Jcode built-in slash commands', icon:'✦', category:'Skills', keywords:['skills','commands','slash','menu','installed skills','/'], exposed:'ui', action:{type:'ui',fn:'openSkillsMenu'} },
    { id:'skills-list', name:'List loaded skills (/skills)', desc:'Loaded global/project skills, paths, endorsed recommendations', icon:'☰', category:'Skills', keywords:['skills','list skills','registry','reload skills'], exposed:'slash', slash:'/skills ', action:{type:'slash',text:'/skills '} },
    { id:'skill-author', name:'OMNI-DEV skill', desc:'Build/test/debug complete production-ready apps end to end', icon:'★', category:'Skills', keywords:['omni','build app','fullstack','website','debug','ship'], exposed:'slash', slash:'/omni-dev ', action:{type:'slash',text:'/omni-dev '} },
    { id:'skill-cleanup', name:'PC Cleanup skill', desc:'Fully remove Windows software and verify nothing is left', icon:'🧹', category:'Skills', keywords:['uninstall','remove software','cleanup','windows','leftover'], exposed:'slash', slash:'/pc-cleanup ', action:{type:'slash',text:'/pc-cleanup '} },
    { id:'skill-powershell', name:'PowerShell Recipes skill', desc:'Tested snippets: sizes, ACLs, processes, registry, safe paths', icon:'▭', category:'Skills', keywords:['powershell','registry','acl','process','disk size'], exposed:'slash', slash:'/powershell-recipes ', action:{type:'slash',text:'/powershell-recipes '} },
    { id:'skill-privacy', name:'Privacy Sweep skill', desc:'Find/remove leftover credentials, tokens, caches on Windows', icon:'🔒', category:'Skills', keywords:['privacy','credentials','tokens','secrets','cache','ollama','huggingface'], exposed:'slash', slash:'/privacy-sweep ', action:{type:'slash',text:'/privacy-sweep '} },
    { id:'skill-safedelete', name:'Safe Delete skill', desc:'Scoped, checked destructive operations on Windows', icon:'🛡', category:'Skills', keywords:['delete safely','safe delete','remove files','destructive'], exposed:'slash', slash:'/safe-delete ', action:{type:'slash',text:'/safe-delete '} },
    { id:'skill-storage', name:'Storage Audit skill', desc:'Measure folders/files, large files, free space, Recycle Bin', icon:'💾', category:'Skills', keywords:['storage','disk','large files','free space','size audit'], exposed:'slash', slash:'/storage-audit ', action:{type:'slash',text:'/storage-audit '} },
    { id:'skill-winget', name:'Winget Operations skill', desc:'Find/install/upgrade/silently uninstall Windows packages', icon:'📦', category:'Skills', keywords:['winget','install','upgrade','uninstall','package'], exposed:'slash', slash:'/winget-operations ', action:{type:'slash',text:'/winget-operations '} },

    /* ================= Model ================= */
    { id:'model-picker', name:'Provider / model picker', desc:'Switch provider (auto, claude, openai, ollama…) or custom model', icon:'◆', category:'Model', keywords:['model','provider','switch model','claude','gpt','ollama','llm'], exposed:'ui', action:{type:'ui',fn:'modelBtnClick'} },
    { id:'models-list', name:'List models (/models)', desc:'Server catalog list; /model refresh reloads it', icon:'☰', category:'Model', keywords:['models','catalog','list models','refresh models'], exposed:'slash', slash:'/models ', action:{type:'slash',text:'/models '} },
    { id:'model-refresh', name:'Refresh model list', desc:'Request a fresh provider catalog from the server', icon:'↻', category:'Model', keywords:['refresh','model list','catalog','reload models'], exposed:'none', slash:'/refresh-model-list ', action:{type:'slash',text:'/refresh-model-list '} },
    { id:'fast-tier', name:'Fast tier toggle', desc:'Fast/ultra service tier on/off or as default', icon:'⚡', category:'Model', keywords:['fast','ultra','ultrafast','tier','priority','speed'], exposed:'slash', slash:'/fast ', action:{type:'slash',text:'/fast '} },
    { id:'transport', name:'Transport', desc:'Provider transport: auto / https / websocket', icon:'⇄', category:'Model', keywords:['transport','websocket','https','connection'], exposed:'slash', slash:'/transport ', action:{type:'slash',text:'/transport '} },
    { id:'subscription', name:'Subscription usage', desc:'Live hosted account usage when signed in', icon:'▤', category:'Model', keywords:['subscription','usage','quota','limits','account usage'], exposed:'none', action:{type:'slash',text:'/subscription '} },

    /* ================= Session & desktop ================= */
    { id:'settings', name:'Settings', desc:'Name, folder, provider, model, theme, tool display', icon:'⚙', category:'Session & desktop', keywords:['settings','config','preferences','options','setup'], exposed:'ui', action:{type:'ui',fn:'openSettings'} },
    { id:'theme', name:'Appearance (light/dark/system)', desc:'Switch theme incl. following Windows', icon:'☾', category:'Session & desktop', keywords:['theme','dark','light','appearance','mode'], exposed:'ui', action:{type:'ui',fn:'themeBtnClick'} },
    { id:'export-chat', name:'Export chat as Markdown', desc:'Copy the current chat to the clipboard as Markdown', icon:'↥', category:'Session & desktop', keywords:['export','share','copy','markdown','save chat'], exposed:'ui', action:{type:'ui',fn:'exportChatFlow'} },
    { id:'rename-chat', name:'Rename / copy session ID / delete chat', desc:'Title menu: rename, copy session ID, delete this chat', icon:'⋯', category:'Session & desktop', keywords:['rename','session id','delete chat','title'], exposed:'ui', action:{type:'ui',fn:'titleBtnClick'} },
    { id:'chats-list', name:'Chats list', desc:'Sidebar conversation list (localStorage, per-chat folder)', icon:'💬', category:'Session & desktop', keywords:['chats','conversations','sidebar','history','list'], exposed:'ui', action:{type:'ui',fn:'navChatsClick'} },
    { id:'remote', name:'Remote / pairing (/remote, /pair)', desc:'Jcode Cloud/remote_vm gateway, pairing code for iOS/web', icon:'☁', category:'Session & desktop', keywords:['remote','pair','pairing','mobile','cloud','gateway','ios'], exposed:'slash', slash:'/remote ', action:{type:'slash',text:'/remote '} },
    { id:'mobile-handoff', name:'Move session to cloud (/mobile)', desc:'Migrate this session+swarm to Jcode Cloud with push notify', icon:'📱', category:'Session & desktop', keywords:['mobile','cloud handoff','phone','push','migrate'], exposed:'none', slash:'/mobile ', action:{type:'slash',text:'/mobile '} },
    { id:'help', name:'Help & commands', desc:'Jcode help topics and the full slash-command list', icon:'?', category:'Session & desktop', keywords:['help','commands','docs','how to','what can you do'], exposed:'slash', slash:'/help ', action:{type:'slash',text:'/help '} },
    { id:'check-jcode', name:'Agent status', desc:'Sidebar dot + version: is the local jcode binary found?', icon:'●', category:'Session & desktop', keywords:['status','jcode found','version','agent ready','binary','health'], exposed:'ui', action:{type:'none',text:'Check the status dot in the sidebar (or run jcode in a terminal).'} },
    { id:'tool-activity', name:'Tool activity display', desc:'Summary / hidden / full tool cards per reply (Settings)', icon:'☰', category:'Session & desktop', keywords:['tool display','tool cards','activity','verbose','summary'], exposed:'ui', action:{type:'ui',fn:'openSettings'} },
    { id:'no-key-apis', name:'No-key APIs (apis.md)', desc:'PokeAPI, Scryfall, Chess.com, Trivia, JSONPlaceholder, HN, npm/PyPI…', icon:'🔗', category:'Web & browser', keywords:['api','pokeapi','scryfall','chess','trivia','jsonplaceholder','hacker news','no key','free api'], exposed:'agent', action:{type:'prompt-seed',text:'Use a no-key API from apis.md to '}, prompt:'Use a no-key API from apis.md to ' },

    /* ================= Maintainer / system (low priority) ================= */
    { id:'feedback', name:'Send feedback to maintainer', desc:'Bug, praise or suggestion to the Jcode maintainer', icon:'💌', category:'Session & desktop', keywords:['feedback','bug report','suggestion','praise','maintainer'], exposed:'agent', action:{type:'prompt-seed',text:'Send feedback to the Jcode maintainer: '} },
    { id:'docs-search', name:'Search Jcode docs', desc:'Ask what Jcode itself can do (bundled docs)', icon:'📚', category:'Session & desktop', keywords:['docs','documentation','jcode features','manual','about jcode'], exposed:'agent', action:{type:'prompt-seed',text:'Search the Jcode docs for '} },
    /* ============ Direct desktop access (added in modernize pass) ============ */
    { id:'panels-hub', name:'Panels: Settings, Gmail, Calendar, MCP, Memory, Schedule, Skills', desc:'All data panels in one drawer. MCP/Memory/Skills read live CLI data when available.', icon:'🗂', category:'Session & desktop', keywords:['panels','settings','gmail','calendar','mcp','memory','schedule','skills','drawer','hub'], exposed:'ui', action:{type:'ui',fn:'openPanelV2'} },
    { id:'usage-quota', name:'Usage and quota (live)', desc:'jcode usage --json via the desktop bridge: limits for connected providers', icon:'▦', category:'Model', keywords:['usage','quota','limits','remaining','subscription usage'], exposed:'ui', action:{type:'bridge',fn:'usage'} },
    { id:'mcp-list-live', name:'MCP servers (live list)', desc:'jcode mcp list via the desktop bridge, shown in the MCP panel', icon:'🔌', category:'MCP', keywords:['mcp list','mcp servers','configured servers','live mcp'], exposed:'ui', action:{type:'bridge',fn:'listMcp'} },
    { id:'memory-list-live', name:'Memory (live list)', desc:'jcode memory list via the desktop bridge, shown in the Memory panel', icon:'🧠', category:'Memory & personal', keywords:['memory list','memories live','stored memories'], exposed:'ui', action:{type:'bridge',fn:'listMemory'} },
    { id:'models-list-live', name:'Models (live catalog)', desc:'jcode model list via the desktop bridge', icon:'◆', category:'Model', keywords:['model list live','catalog live','available models'], exposed:'ui', action:{type:'bridge',fn:'listModels'} },
    { id:'files-panel', name:'Files & folders (browse/read/attach)', desc:'Browse the working folder in Panels > Files. Read a file into the composer or attach it. Paste/drop images and video in the chatbox too.', icon:'📁', category:'Code', keywords:['files','folders','browse','read file','attach file','paste image','paste video','drag drop','vision','attachments'], exposed:'ui', action:{type:'ui',fn:'openFilesPanel'} },
  ];

  var CATEGORIES = ['Agent','Swarm','Todos & panels','Code','Web & browser','Memory & personal','MCP','Skills','Model','Session & desktop'];
  // Freeze so launcher code cannot mutate the shared dataset by accident.
  C.forEach(function (c) { Object.freeze(c.keywords); Object.freeze(c.action); Object.freeze(c); });
  Object.freeze(C); Object.freeze(CATEGORIES);
  window.JCODE_CAPABILITIES = C;
  window.JCODE_CATEGORIES = CATEGORIES;
})();
