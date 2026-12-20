(function(){
'use strict';
var API=(location.hostname==='localhost'||location.hostname==='127.0.0.1')?(new URLSearchParams(location.search).get('api')||'http://127.0.0.1:8092'):'https://api.timelessxi.gg';
var KEY='txBeta',mem='';
function getTok(){try{return localStorage.getItem(KEY)||mem;}catch(e){return mem;}}
function setTok(t){mem=t||'';try{if(t)localStorage.setItem(KEY,t);else localStorage.removeItem(KEY);}catch(e){}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function call(method,path,body){
  var h={};var t=getTok();if(t)h.Authorization='Bearer '+t;if(body)h['Content-Type']='application/json';
  return fetch(API+'/api/beta/'+path,{method:method,headers:h,body:body?JSON.stringify(body):undefined}).then(function(r){
    return r.json().catch(function(){return{};}).then(function(j){j._status=r.status;return j;});
  });
}
var root=document.getElementById('ba-root');
var FORM=null,ME=null,EDIT=false;
var ERRS={cancelled:'Sign-in was canceled. Try again whenever you’re ready.',expired:'That sign-in took too long. Please try again.',discord:'Discord didn’t answer. Please try again in a minute.'};

// sign-in result in the address (#bt=token or #berr=reason)
var banner='';
(function(){
  var h=location.hash.slice(1),p=new URLSearchParams(h);
  if(p.get('bt')){setTok(p.get('bt'));}
  if(p.get('berr')){banner='<div class="ba-banner bad">'+esc(ERRS[p.get('berr')]||'Sign-in didn’t work. Please try again.')+'</div>';}
  if(p.get('bt')||p.get('berr'))history.replaceState(null,'',location.pathname+location.search);
})();

function loginUrl(){return API+'/api/beta/login?next=apply';}
function discordBtn(label){
  return '<a class="btn ba-discord" href="'+loginUrl()+'">'+esc(label)+'</a>';
}
function who(u){
  return '<div class="ba-who">'+(u.avatar?'<img src="'+esc(u.avatar)+'" alt="">':'<span class="ba-av"></span>')+'<div><b>'+esc(u.name)+'</b><small>@'+esc(u.username)+' &middot; <button class="ba-link" id="ba-out" type="button">Not you?</button></small></div></div>';
}
function wireOut(){var b=document.getElementById('ba-out');if(b)b.onclick=function(){call('POST','logout').then(function(){setTok('');start();});};}

function show(html){root.innerHTML=banner+html;banner='';wireOut();}

function signedOut(open){
  if(open){
    show('<div class="ba-card ba-center"><h2>Apply or check your status</h2><p class="ba-muted">We use Discord so we know who you are and can reach you. We only see your Discord name and picture.</p>'+discordBtn('Sign in with Discord')+'<p class="ba-muted" style="font-size:13.5px;margin-top:16px">Allow about five minutes. Already applied? Sign in to see your decision.</p></div>');
  }else{
    show('<div class="ba-card ba-center"><h2>Applications open soon</h2><p class="ba-muted">The next round of alpha sign-ups is announced on the Discord first.</p><a class="btn" href="/discord/">Join the Discord</a><p style="margin-top:22px;font-size:13.5px"><a class="ba-muted" href="'+loginUrl()+'">Already applied? Sign in to check</a></p></div>');
  }
}

function field(q,val){
  var id='q_'+q.id,req=q.required&&q.type!=='check'?'<span class="req" aria-hidden="true">*</span>':'';
  var help=q.help?'<span class="ba-help">'+esc(q.help)+'</span>':'';
  var h='<div class="ba-q" data-q="'+esc(q.id)+'">';
  if(q.type==='text'){
    h+='<label for="'+id+'">'+esc(q.label)+req+'</label>'+help+'<input type="text" id="'+id+'" maxlength="'+(q.max||200)+'" value="'+esc(val||'')+'">';
  }else if(q.type==='textarea'){
    h+='<label for="'+id+'">'+esc(q.label)+req+'</label>'+help+'<textarea id="'+id+'" maxlength="'+(q.max||1200)+'">'+esc(val||'')+'</textarea><span class="ba-count" data-for="'+id+'"></span>';
  }else if(q.type==='select'){
    if(q.options.length<=4){
      h+='<span class="ba-l" id="'+id+'_l">'+esc(q.label)+req+'</span>'+help+'<div class="ba-chips" role="radiogroup" aria-labelledby="'+id+'_l">';
      q.options.forEach(function(o,i){h+='<label class="ba-chip"><input type="radio" name="'+id+'" value="'+esc(o)+'"'+(val===o?' checked':'')+'><span>'+esc(o)+'</span></label>';});
      h+='</div>';
    }else{
      h+='<label for="'+id+'">'+esc(q.label)+req+'</label>'+help+'<select id="'+id+'"><option value="">Choose one</option>';
      q.options.forEach(function(o){h+='<option'+(val===o?' selected':'')+'>'+esc(o)+'</option>';});
      h+='</select>';
    }
  }else if(q.type==='multi'){
    h+='<span class="ba-l" id="'+id+'_l">'+esc(q.label)+req+'</span>'+help+'<div class="ba-chips" role="group" aria-labelledby="'+id+'_l">';
    q.options.forEach(function(o){h+='<label class="ba-chip"><input type="checkbox" name="'+id+'" value="'+esc(o)+'"'+(val&&val.indexOf(o)>=0?' checked':'')+'><span>'+esc(o)+'</span></label>';});
    h+='</div>';
  }else if(q.type==='check'){
    var lab=esc(q.label);
    if(q.link)lab=lab.replace(/the rules/,'the <a href="'+esc(q.link)+'" target="_blank" rel="noopener">rules</a>');
    h+='<label class="ba-check"><input type="checkbox" id="'+id+'"'+(val?' checked':'')+'><span>'+lab+'</span></label>';
  }
  return h+'<div class="ba-err" role="alert"></div></div>';
}

function readForm(){
  var a={};
  FORM.questions.forEach(function(q){
    if(!q.id)return;var id='q_'+q.id;
    if(q.type==='text'||q.type==='textarea'){a[q.id]=document.getElementById(id).value;}
    else if(q.type==='select'){
      var s=document.getElementById(id);
      if(s)a[q.id]=s.value;else{var c=document.querySelector('input[name="'+id+'"]:checked');a[q.id]=c?c.value:'';}
    }else if(q.type==='multi'){a[q.id]=[].map.call(document.querySelectorAll('input[name="'+id+'"]:checked'),function(x){return x.value;});}
    else if(q.type==='check'){a[q.id]=document.getElementById(id).checked;}
  });
  return a;
}

function localCheck(a){
  var errs={};
  FORM.questions.forEach(function(q){
    if(!q.id||!q.required)return;var v=a[q.id];
    if(q.type==='check'&&!v)errs[q.id]='Please check this to apply.';
    else if(q.type==='multi'&&!v.length)errs[q.id]='Please pick at least one.';
    else if(q.type==='select'&&!v)errs[q.id]='Please pick one.';
    else if((q.type==='text'||q.type==='textarea')&&!String(v).trim())errs[q.id]='Please fill this in.';
    else if(q.min&&String(v).trim().length<q.min)errs[q.id]='A little more, please (at least '+q.min+' characters).';
  });
  return errs;
}

function markErrors(errs){
  document.querySelectorAll('.ba-q').forEach(function(el){
    var e=errs[el.getAttribute('data-q')];el.classList.toggle('bad',!!e);el.querySelector('.ba-err').textContent=e||'';
  });
  var first=document.querySelector('.ba-q.bad');
  if(first){first.scrollIntoView({behavior:'smooth',block:'center'});var i=first.querySelector('input,textarea,select');if(i)setTimeout(function(){i.focus({preventScroll:true});},300);}
}

function formView(){
  var formIdentity=getTok();
  var a=ME.application?ME.application.answers:{};
  var count=FORM.questions.filter(function(q){return q.required;}).length;
  var h='<div class="ba-card">'+who(ME.user);
  if(!ME.open&&ME.reviewer)h+='<div class="ba-banner warn" style="margin-top:14px">Applications are closed. You can still fill this in because you’re on the team.</div>';
  h+='<p class="ba-muted" style="margin:10px 0 0">'+count+' required responses, including confirmations. Short answers are fine. Fields with <span style="color:var(--accent)">*</span> are needed.</p><form id="ba-form" novalidate>';
  FORM.questions.forEach(function(q){h+=q.section?'<h3 class="ba-sec">'+esc(q.section)+'</h3>':field(q,a[q.id]);});
  h+='<div class="ba-actions"><button class="btn" type="submit" id="ba-send">'+(ME.application?'Save changes':'Send application')+'</button>'+(ME.application?'<button class="btn-ghost" type="button" id="ba-cancel">Cancel</button>':'')+'<span id="ba-sending" class="ba-muted"></span></div></form></div>';
  show(h);
  document.querySelectorAll('textarea').forEach(function(t){
    var c=document.querySelector('.ba-count[data-for="'+t.id+'"]');
    var up=function(){c.textContent=t.value.length+' / '+t.maxLength;};t.addEventListener('input',up);up();
  });
  document.querySelectorAll('.ba-q').forEach(function(el){el.addEventListener('change',function(){el.classList.remove('bad');});el.addEventListener('input',function(){el.classList.remove('bad');});});
  var c=document.getElementById('ba-cancel');if(c)c.onclick=function(){EDIT=false;render();};
  document.getElementById('ba-form').onsubmit=function(ev){
    ev.preventDefault();
    var ans=readForm(),errs=localCheck(ans);
    if(Object.keys(errs).length){markErrors(errs);return;}
    if(!getTok()){document.getElementById('ba-sending').innerHTML='Please <a target="_blank" rel="noopener" href="'+loginUrl()+'">sign in again</a>, then return here.';return;}
    var btn=document.getElementById('ba-send');if(btn.disabled)return;btn.disabled=true;
    document.getElementById('ba-sending').innerHTML='<span class="ba-spin"></span> Sending…';
    var verify=getTok()===formIdentity?Promise.resolve(ME):call('GET','me');
    verify.then(function(check){
      if(check._status===401)return check;
      if(!check.user || !ME.user.id || check.user.id!==ME.user.id)return {error:'Please sign in with the Discord account shown on this form before submitting.'};
      return call('POST','apply',{answers:ans});
    }).then(function(r){
      btn.disabled=false;document.getElementById('ba-sending').textContent='';
      if(r.ok){ME.application=r.application;EDIT=false;banner='<div class="ba-banner good">'+(r.application.created===r.application.updated?'Application sent. Thank you!':'Changes saved.')+'</div>';render();window.scrollTo({top:0,behavior:'smooth'});}
      else if(r.fields){markErrors(r.fields);}
      else if(r._status===401){
        setTok('');
        document.getElementById('ba-sending').innerHTML='Your sign-in expired. Keep this tab open. <a target="_blank" rel="noopener" href="'+loginUrl()+'">Sign in again in another tab</a>, check the same Discord identity, then return here to submit.';
      }
      else{document.getElementById('ba-sending').innerHTML='<span style="color:#F0A0A0">'+esc(r.error||'That didn’t go through. Please try again.')+'</span>';}
    }).catch(function(){btn.disabled=false;document.getElementById('ba-sending').innerHTML='<span style="color:#F0A0A0">Couldn’t reach Timeless XI. Check your connection and try again.</span>';});
  };
}

var STATUS_TEXT={
  pending:['Application received','Thanks! We read every application ourselves. You’ll hear from us on Discord, so keep an eye on your messages and the Timeless XI server.'],
  accepted:['You’re in!','Create your game account to get Windows setup.'],
  waitlist:['You’re on the waitlist','Thanks for applying. The alpha is full for now, and we’ll reach out on Discord if a spot opens up.'],
  declined:['Thanks for applying','We can’t bring you in this round. We’d love to see you when the doors open to everyone.']
};
function statusView(){
  var a=ME.application,t=STATUS_TEXT[a.status]||STATUS_TEXT.pending;
  var h='<div class="ba-card">'+who(ME.user);
  if(a.status==='pending'||a.status==='accepted'){
    h+='<div class="tx-journey" id="ba-steps"></div>';
  }else{
    h+='<h2>'+esc(t[0])+'</h2><p class="ba-muted">'+esc(t[1])+'</p>';
  }
  if(a.status==='pending'){
    h+='<dl class="ba-sum">';
    FORM.questions.forEach(function(q){if(!q.id||q.type==='check')return;var v=a.answers[q.id];if(v&&v.join)v=v.join(', ');if(!v)return;h+='<dt>'+esc(q.label)+'</dt><dd>'+esc(v)+'</dd>';});
    h+='</dl><div class="ba-actions"><button class="btn-ghost" id="ba-edit" type="button">Edit my answers</button><a class="btn-ghost" href="/discord/">Open the Discord</a></div>';
  }else if(a.status!=='accepted'){
    h+='<div class="ba-actions"><a class="btn" href="/discord/">Open the Discord</a></div>';
  }
  show(h+'</div>');
  var steps=document.getElementById('ba-steps');
  if(steps)TimelessSteps.draw(steps,ME,getTok(),false);
  var e=document.getElementById('ba-edit');if(e)e.onclick=function(){EDIT=true;render();window.scrollTo({top:0});};
}

function closedSignedIn(){
  show('<div class="ba-card ba-center">'+who(ME.user)+'<h2 style="margin-top:14px">Applications open soon</h2><p class="ba-muted">You’re signed in. When the next round opens, it’s announced on the Discord and this page turns into the form.</p><a class="btn" href="/discord/">Join the Discord</a></div>');
}

function render(){
  if(!ME){return;}
  if(ME.application&&!EDIT)return statusView();
  if(!ME.application && (ME.membership==='missing'||ME.membership==='screening')){
    show('<div class="ba-card">'+who(ME.user)+'<h2>Join the Timeless XI Discord</h2><div id="ba-member"></div></div>');
    return TimelessSteps.join(document.getElementById('ba-member'),ME,getTok(),render);
  }
  if(ME.application||ME.open||ME.reviewer)return formView();
  return closedSignedIn();
}

function fail(){show('<div class="ba-card ba-center"><h2>We can’t reach Timeless XI</h2><p class="ba-muted">The application service didn’t answer. Please try again in a few minutes.</p><button class="btn" type="button" onclick="location.reload()">Try again</button></div>');}

function start(){
  root.innerHTML='<div class="ba-card ba-center"><span class="ba-spin"></span></div>';
  call('GET','form').then(function(f){
    if(!f.questions)return fail();
    FORM=f;
    if(!getTok())return signedOut(f.open);
    return call('GET','me').then(function(m){
      if(m._status===401){setTok('');return signedOut(f.open);}
      if(!m.user)return fail();
      ME=m;render();
    });
  }).catch(fail);
}
start();
})();
