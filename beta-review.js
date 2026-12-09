(function(){
'use strict';
var API=(location.hostname==='localhost'||location.hostname==='127.0.0.1')?(new URLSearchParams(location.search).get('api')||'http://127.0.0.1:8092'):'https://api.timelessxi.gg';
var KEY='txBeta',mem='';
function getTok(){try{return localStorage.getItem(KEY)||mem;}catch(e){return mem;}}
function setTok(t){mem=t||'';try{if(t)localStorage.setItem(KEY,t);else localStorage.removeItem(KEY);}catch(e){}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function call(method,path,body,raw){
  var h={};var t=getTok();if(t)h.Authorization='Bearer '+t;if(body)h['Content-Type']='application/json';
  return fetch(API+'/api/beta/'+path,{method:method,headers:h,body:body?JSON.stringify(body):undefined}).then(function(r){
    if(raw)return r;
    return r.json().catch(function(){return{};}).then(function(j){j._status=r.status;return j;});
  });
}
function ago(ts){
  var s=Math.floor(Date.now()/1000)-ts;
  if(s<90)return 'just now';if(s<3600)return Math.round(s/60)+' min ago';if(s<86400)return Math.round(s/3600)+' h ago';
  if(s<86400*14)return Math.round(s/86400)+' days ago';
  return new Date(ts*1000).toLocaleDateString(undefined,{month:'short',day:'numeric'});
}
function when(ts){return new Date(ts*1000).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}

var root=document.getElementById('rv-root');
var D=null,SEL=null,TAB='pending',SORT='new',QUERY='',BUSY=false,MSG={};

(function(){
  var p=new URLSearchParams(location.hash.slice(1));
  if(p.get('bt'))setTok(p.get('bt'));
  var m=location.hash.match(/app=(\d+)/);if(m)SEL=+m[1];
  if(p.get('bt')||p.get('berr'))history.replaceState(null,'',location.pathname+location.search+(SEL?'#app='+SEL:''));
})();

function signIn(msg){
  root.innerHTML='<div class="ba-wrap"><div class="ba-card ba-center"><h2>Alpha review</h2><p class="ba-muted">'+esc(msg||'For the Timeless XI team. Sign in with the Discord account you use on the server.')+'</p><a class="btn ba-discord" href="'+API+'/api/beta/login?next=review">Sign in with Discord</a></div></div>';
}

function counts(){
  var c={pending:0,accepted:0,waitlist:0,declined:0,all:D.apps.length};
  D.apps.forEach(function(a){c[a.status]++;});return c;
}
function myVote(a){var me=D.me.id;for(var i=0;i<a.reviews.length;i++)if(a.reviews[i].reviewerId===me)return a.reviews[i];return null;}
function yes(a){return a.reviews.filter(function(r){return r.vote==='yes';}).length;}

function filtered(){
  var q=QUERY.toLowerCase();
  var list=D.apps.filter(function(a){
    if(TAB==='mine'){if(a.status!=='pending'||(myVote(a)&&myVote(a).vote))return false;}
    else if(TAB!=='all'&&a.status!==TAB)return false;
    if(!q)return true;
    return (a.name+' '+a.username+' '+JSON.stringify(a.answers)).toLowerCase().indexOf(q)>=0;
  });
  list.sort(function(x,y){
    if(SORT==='old')return x.created-y.created;
    if(SORT==='yes')return yes(y)-yes(x)||x.created-y.created;
    return y.created-x.created;
  });
  return list;
}

function voteChips(a){
  return a.reviews.filter(function(r){return r.vote;}).map(function(r){return '<span class="rv-v '+esc(r.vote)+'" title="'+esc(r.reviewer+': '+r.vote)+'">'+esc(r.reviewer.split(' ')[0].slice(0,10))+': '+esc(r.vote)+'</span>';}).join('');
}

function listHtml(){
  var l=filtered();
  if(!l.length)return '<div class="rv-empty">'+(D.apps.length?'Nothing here.':'No applications yet. Once you post the Apply button on the Discord, they’ll show up here.')+'</div>';
  return l.map(function(a){
    var ans=a.answers;
    return '<button class="rv-row'+(a.id===SEL?' sel':'')+'" data-id="'+a.id+'" type="button">'+
      (a.avatar?'<img class="ba-av" src="'+esc(a.avatar)+'" alt="">':'<span class="ba-av"></span>')+
      '<span class="grow"><b>#'+a.id+' '+esc(a.name)+'</b><small>'+esc([ans.tz,ans.hours?ans.hours+' h/wk':'',ans.xp].filter(Boolean).join(' · '))+'</small><small>'+esc(ago(a.created))+(TAB==='all'?' · '+esc(a.status):'')+'</small></span>'+
      (a.flagText?'<span class="rv-flag" title="'+esc(a.flagText)+'"></span>':'')+
      '<span class="rv-votes">'+voteChips(a)+'</span></button>';
  }).join('');
}

function detailHtml(a){
  if(!a)return '<div class="ba-card ba-center ba-muted">Pick an application on the left.</div>';
  var mv=myVote(a)||{vote:'',note:''};
  var h='<div class="ba-card"><div class="rv-head">'+(a.avatar?'<img class="ba-av" style="width:56px;height:56px" src="'+esc(a.avatar)+'" alt="">':'<span class="ba-av" style="width:56px;height:56px"></span>')+
    '<div class="grow"><h2>#'+a.id+' '+esc(a.name)+'</h2><div class="ba-muted" style="font-size:14px">@'+esc(a.username)+' &middot; Discord id '+esc(a.discordId)+' &middot; applied '+esc(when(a.created))+(a.updated>a.created+60?' (edited '+esc(ago(a.updated))+')':'')+'</div></div>'+
    '<span class="ba-status st-'+esc(a.status)+'">'+esc(a.status)+'</span></div>';
  var fl=a.flags||{};
  var bits=[];
  bits.push(fl.in_server===true?'In the Discord':fl.in_server===false?'<b>Not in the Discord</b>':'Discord membership unknown');
  if(fl.account_days!=null)bits.push((fl.account_days<30?'<b>':'')+'Discord account '+fl.account_days+' days old'+(fl.account_days<30?'</b>':''));
  if(fl.same_ip&&fl.same_ip.length)bits.push('<b>Same network as #'+fl.same_ip.join(', #')+'</b> (could be family or friends)');
  if(a.status==='accepted')bits.push(a.roleGiven?'Has the Alpha Tester role':'<b>No Alpha Tester role yet</b>');
  if(a.status==='accepted'&&'account' in a)bits.push(a.account?'Game account '+esc(a.account):'No game account yet');
  h+='<div class="ba-banner '+(a.flagText||(a.status==='accepted'&&!a.roleGiven)?'warn':'good')+'" style="margin:18px 0 0">'+bits.join(' &middot; ')+' &nbsp;<button class="ba-link" type="button" id="rv-refresh">Check again</button></div>';

  h+='<div class="rv-ans">';var open=false;
  D.questions.forEach(function(q){
    if(q.section){if(open)h+='</dl>';h+='<h4>'+esc(q.section)+'</h4><dl>';open=true;return;}
    var v=a.answers[q.id];
    if(q.type==='check'){v=v?'Yes':'No';}
    else if(v&&v.join)v=v.join(', ');
    h+='<dt>'+esc(q.label)+'</dt><dd'+(q.type==='textarea'?' class="long"':'')+'>'+(v?esc(v):'<span class="ba-muted">&ndash;</span>')+'</dd>';
  });
  if(open)h+='</dl>';h+='</div></div>';

  h+='<div class="ba-card"><h3>Your vote</h3><div class="rv-vote">'+['yes','maybe','no'].map(function(v){return '<button type="button" class="rv-vb '+v+(mv.vote===v?' on':'')+'" data-vote="'+v+'">'+{yes:'Yes',maybe:'Maybe',no:'No'}[v]+'</button>';}).join('')+'</div>'+
    '<textarea class="rv-note" id="rv-note" placeholder="Notes for the team (only reviewers see these)">'+esc(mv.note)+'</textarea>'+
    '<div class="rv-decide"><button class="btn-ghost" type="button" id="rv-save">Save note</button><span class="ba-muted" id="rv-saved"></span></div>';
  var others=a.reviews.filter(function(r){return r.reviewerId!==D.me.id;});
  if(others.length){
    h+='<div class="rv-others">'+others.map(function(r){return '<div class="rv-other"><span class="who">'+esc(r.reviewer)+'</span>'+(r.vote?'<span class="rv-v '+esc(r.vote)+'">'+esc(r.vote)+'</span>':'<span class="ba-muted">no vote</span>')+(r.note?'<div style="margin-top:6px;white-space:pre-wrap">'+esc(r.note)+'</div>':'')+'</div>';}).join('')+'</div>';
  }else h+='<p class="ba-muted" style="font-size:13.5px;margin:12px 0 0">No other votes yet.</p>';
  h+='</div>';

  h+='<div class="ba-card"><h3>Decision</h3><p class="ba-muted" style="font-size:14px;margin:0">Accept gives them the Alpha Tester role and welcomes them in the tester channel.'+(a.decidedBy&&a.status!=='pending'?' Set to <b>'+esc(a.status)+'</b> by '+esc(a.decidedBy)+' '+esc(ago(a.decidedAt))+'.':'')+'</p>'+
    '<div class="rv-decide"><button class="btn rv-acc" data-st="accepted" type="button">Accept</button><button class="btn rv-wait" data-st="waitlist" type="button">Waitlist</button><button class="btn rv-dec" data-st="declined" type="button">Decline</button>'+(a.status!=='pending'?'<button class="btn-ghost" data-st="pending" type="button">Back to pending</button>':'')+
    '<label class="ba-check" style="margin:0 0 0 6px"><input type="checkbox" id="rv-dm"'+(a.status==='pending'?' checked':'')+'><span>Send them a DM</span></label></div>'+
    '<div class="rv-msg" id="rv-msg">'+(MSG[a.id]||'')+'</div>';
  if(a.log.length)h+='<h3 style="margin-top:22px;font-size:18px">History</h3><ul class="rv-log">'+a.log.slice().reverse().map(function(l){return '<li>'+esc(when(l.at))+' &middot; <b>'+esc(l.who)+'</b> '+esc(l.what)+'</li>';}).join('')+'</ul>';
  return h+'</div>';
}

function draw(){
  var c=counts(),sel=null;
  D.apps.forEach(function(a){if(a.id===SEL)sel=a;});
  var todo=D.apps.filter(function(a){return a.status==='pending'&&!(myVote(a)&&myVote(a).vote);}).length;
  var tabs=[['pending','Pending',c.pending],['mine','Needs my vote',todo],['accepted','Accepted',c.accepted],['waitlist','Waitlist',c.waitlist],['declined','Declined',c.declined],['all','All',c.all]];
  root.innerHTML='<div class="rv-wrap">'+
    (D.discordReady?'':'<div class="ba-banner warn">The Discord bot isn’t set up on the server, so roles and posts won’t happen.</div>')+
    '<div class="rv-bar"><div class="rv-tabs">'+tabs.map(function(t){return '<button type="button" class="rv-tab'+(TAB===t[0]?' on':'')+'" data-tab="'+t[0]+'">'+t[1]+'<b>'+t[2]+'</b></button>';}).join('')+'</div>'+
    '<div class="rv-tools"><input type="search" id="rv-q" placeholder="Search names and answers" value="'+esc(QUERY)+'"><select id="rv-sort"><option value="new">Newest</option><option value="old">Oldest</option><option value="yes">Most yes votes</option></select>'+
    '<button type="button" class="rv-switch'+(D.settings.open?' on':'')+'" id="rv-open" title="When closed, nobody new can apply"><i></i>'+(D.settings.open?'Applications open':'Applications closed')+'</button>'+
    '<button type="button" class="btn-ghost sm" id="rv-csv" style="padding:8px 14px;font-size:13.5px">Export CSV</button>'+
    '<span class="ba-muted" style="font-size:13px">'+esc(D.me.name)+' &middot; <button class="ba-link" id="rv-out" type="button">Sign out</button></span></div></div>'+
    '<div class="rv-grid"><div class="rv-list" id="rv-list">'+listHtml()+'</div><div class="rv-detail" id="rv-detail">'+detailHtml(sel)+'</div></div></div>';
  document.getElementById('rv-sort').value=SORT;
  wire(sel);
}

function wire(sel){
  root.querySelectorAll('.rv-tab').forEach(function(b){b.onclick=function(){TAB=b.getAttribute('data-tab');draw();};});
  var qi=document.getElementById('rv-q');
  qi.oninput=function(){QUERY=qi.value;document.getElementById('rv-list').innerHTML=listHtml();wireRows();};
  document.getElementById('rv-sort').onchange=function(e){SORT=e.target.value;document.getElementById('rv-list').innerHTML=listHtml();wireRows();};
  document.getElementById('rv-out').onclick=function(){call('POST','logout').then(function(){setTok('');signIn();});};
  document.getElementById('rv-open').onclick=function(){
    var to=!D.settings.open;
    if(to&&!confirm('Open applications? Anyone with the link can apply.'))return;
    if(!to&&!confirm('Close applications? Nobody new can apply until you open them again.'))return;
    call('POST','admin/settings',{open:to}).then(function(r){if(r.settings){D.settings=r.settings;draw();}});
  };
  document.getElementById('rv-csv').onclick=function(){
    call('GET','admin/export.csv',null,true).then(function(r){return r.blob();}).then(function(b){
      var u=URL.createObjectURL(b),x=document.createElement('a');x.href=u;x.download='alpha-applications.csv';document.body.appendChild(x);x.click();x.remove();setTimeout(function(){URL.revokeObjectURL(u);},2000);
    });
  };
  wireRows();
  if(!sel)return;
  root.querySelectorAll('.rv-vb').forEach(function(b){b.onclick=function(){
    var mv=myVote(sel)||{vote:''},v=b.getAttribute('data-vote');
    save(sel,mv.vote===v?'':v,document.getElementById('rv-note').value);
  };});
  document.getElementById('rv-save').onclick=function(){var mv=myVote(sel)||{vote:''};save(sel,mv.vote,document.getElementById('rv-note').value,true);};
  root.querySelectorAll('[data-st]').forEach(function(b){b.onclick=function(){decide(sel,b.getAttribute('data-st'));};});
  document.getElementById('rv-refresh').onclick=function(){
    this.disabled=true;
    call('POST','admin/refresh',{id:sel.id}).then(function(r){MSG[sel.id]=esc((r.notes||[r.error||'Done.']).join(' '));load();});
  };
}
function wireRows(){
  root.querySelectorAll('.rv-row').forEach(function(b){b.onclick=function(){
    SEL=+b.getAttribute('data-id');history.replaceState(null,'','#app='+SEL);draw();
    if(window.innerWidth<1000)document.getElementById('rv-detail').scrollIntoView({behavior:'smooth'});
  };});
}

function save(a,vote,note,noteOnly){
  call('POST','admin/vote',{id:a.id,vote:vote,note:note}).then(function(r){
    if(r.ok){if(noteOnly){var s=document.getElementById('rv-saved');if(s)s.textContent='Saved.';}load();}
    else alert(r.error||'That didn’t save.');
  });
}
function decide(a,st){
  var labels={accepted:'Accept',waitlist:'Waitlist',declined:'Decline',pending:'Move back to pending'};
  var dm=document.getElementById('rv-dm').checked;
  if(!confirm(labels[st]+' '+a.name+'?'+(dm&&st!=='pending'?' They’ll get a DM from the bot.':'')))return;
  if(BUSY)return;BUSY=true;
  document.getElementById('rv-msg').innerHTML='<span class="ba-spin"></span>';
  call('POST','admin/decide',{id:a.id,status:st,notify:dm}).then(function(r){
    BUSY=false;MSG[a.id]=esc(r.ok?((r.notes&&r.notes.length?r.notes.join(' '):'Saved.')):(r.error||'That didn’t save.'));load();
  }).catch(function(){BUSY=false;});
}

function load(first){
  return call('GET','admin/apps').then(function(r){
    if(r._status===401){setTok('');return signIn();}
    if(r._status===403)return signIn('That Discord account isn’t on the review list. Sign in with the account you use on the Timeless XI server.');
    if(!r.apps)return signIn('The application service didn’t answer. Try again in a minute.');
    var keepFocus=document.activeElement&&document.activeElement.id;
    var note=document.getElementById('rv-note'),noteVal=note&&note.value,noteDirty=note&&note.value!==((D&&SEL&&myVote(D.apps.filter(function(x){return x.id===SEL;})[0]||{reviews:[]})||{}).note||'');
    D=r;
    if(first&&!SEL&&D.apps.length){var p=D.apps.filter(function(a){return a.status==='pending';});SEL=(p.length?p[p.length-1]:D.apps[0]).id;}
    if(first&&SEL){D.apps.forEach(function(a){if(a.id===SEL&&a.status!=='pending')TAB='all';});}
    draw();
    if(noteDirty){var n=document.getElementById('rv-note');if(n){n.value=noteVal;}}
    if(keepFocus==='rv-note'||keepFocus==='rv-q'){var el=document.getElementById(keepFocus);if(el){el.focus();el.selectionStart=el.selectionEnd=el.value.length;}}
  });
}

if(!getTok())signIn();else{root.innerHTML='<div class="ba-wrap"><div class="ba-card ba-center"><span class="ba-spin"></span></div></div>';load(true).catch(function(){signIn('The application service didn’t answer. Try again in a minute.');});}
setInterval(function(){if(D&&!BUSY&&document.visibilityState==='visible'){var a=document.activeElement;if(a&&(a.id==='rv-note'))return;load();}},45000);
})();
