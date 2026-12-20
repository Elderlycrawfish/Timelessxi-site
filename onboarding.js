// The website records only self-confirmed installation on this device.
// Membership, approval and the linked game account always come from the service.
window.TimelessSteps = (function () {
  'use strict';
  var api = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8092' : 'https://api.timelessxi.gg';
  function request(path, token) {
    if (!token) return Promise.reject(new Error('Sign in with the Discord account you used to apply.'));
    return fetch(api + '/api/beta/' + path, {
      method: path === 'me' ? 'GET' : 'POST',
      headers: { Authorization: 'Bearer ' + token }, cache: 'no-store'
    }).then(function (r) {
      return r.json().then(function (reply) {
        if (!r.ok) throw new Error(reply.error || 'Please check your application again.');
        return reply;
      });
    });
  }
  function el(parent, tag, label, css) {
    var node = document.createElement(tag);
    node.textContent = label;
    if (css) node.className = css;
    parent.appendChild(node);
    return node;
  }
  function link(parent, label, href, css) {
    var a = el(parent, 'a', label, css);
    a.href = href;
    return a;
  }
  function button(parent, label, click, css) {
    var b = el(parent, 'button', label, css || 'btn');
    b.type = 'button';
    b.onclick = click;
    return b;
  }
  function error(node, e) {
    node.textContent = e instanceof TypeError ? 'Couldn’t reach Timeless XI. Try again in a moment. ' : e.message + ' ';
    link(node, 'Check application status', 'apply.html');
  }
  function issue(state) {
    return ({
      missing: 'Use the Discord account shown above. Once you’ve joined, come back here and select “I’ve joined.”',
      screening: 'Finish the welcome steps in Discord and accept the server rules. Then check again here.',
      role: 'Your application was approved. Check again to restore access to the tester channels.',
      unknown: 'Discord didn’t answer. You can check again without starting over.'
    })[state];
  }
  function join(node, me, token, refresh) {
    var status = me.membership;
    if (!issue(status)) return;
    var card = el(node, 'div', '', 'tx-join-check');
    el(card, 'p', issue(status));
    var row = el(card, 'div', '', 'tx-step-actions');
    var open = status === 'missing' || status === 'screening';
    if (open) {
      var a = link(row, 'Open Discord', '/discord/', 'btn');
      a.target = '_blank';
      a.rel = 'noopener';
    }
    var msg = el(card, 'p', '', 'tx-step-note');
    msg.setAttribute('role', 'status');
    button(row, status === 'missing' ? 'I’ve joined' : 'Check again', function () {
      var b = this;
      b.disabled = true;
      msg.textContent = 'Checking Discord…';
      request('membership', token).then(function (result) {
        if (result.membership === status) {
          msg.textContent = 'We still can’t confirm your access. Make sure you joined with the account shown above. ';
          link(msg, 'Get help', 'getting-started.html#help');
        } else {
          me.membership = result.membership;
          refresh();
        }
      }).catch(function (e) { error(msg, e); }).finally(function () { b.disabled = false; });
    }, open ? 'btn-ghost' : 'btn');
  }
  function draw(root, me, token, started, confirmed) {
    root.replaceChildren();
    var approved = me.application && me.application.status === 'accepted';
    var login = approved && me.account;
    var key = 'txInstalled:' + me.user.id;
    var installed = !!started || !!confirmed;
    try { installed = installed || (login && localStorage.getItem(key) === login); } catch (e) {}
    var needsJoin = me.membership === 'missing' || me.membership === 'screening';
    var step = needsJoin ? 0 : !approved ? 1 : !login ? 2 : !installed ? 3 : 4;
    el(root, 'p', 'Closed alpha', 'eyebrow');
    el(root, 'h2', ['Join the Timeless XI Discord', 'We’ve received your application', 'You’re in!', 'Your game account is ready', started ? 'Welcome back' : 'You’re ready to play'][step], 'h2');
    var list = el(root, 'ol', '', 'tx-steps');
    ['Join the Discord', 'Alpha application', 'Game account', 'Install Timeless XI', 'Enter Vana’diel'].forEach(function (label, i) {
      var item = el(list, 'li', '');
      if (step === i && !started) item.setAttribute('aria-current', 'step');
      el(item, 'span', label);
      var value = [me.membership === 'joined' || me.membership === 'role' ? 'Joined' : 'Check',
        approved ? 'Accepted' : 'In review', login || '', installed ? 'Installed' : '', started ? 'Started' : ''][i];
      el(item, 'strong', value || (step === i ? 'Next' : ''));
    });
    join(root, me, token, function () { draw(root, me, token, started); });
    if (needsJoin) return;
    if (!approved) {
      el(root, 'p', 'Come back here to check your status. You can still edit your answers below.');
      return;
    }
    if (!login) {
      el(root, 'p', 'Choose a game username and password. Windows setup comes next.');
      link(root, 'Create your game account', 'account.html#tester', 'btn');
      return;
    }
    el(root, 'p', installed ? 'Open Timeless XI and log in as ' + login + ' with your game password.' :
      'Run Windows setup. It can reuse your existing FINAL FANTASY XI files. For a fresh install, allow 32 GB free.');
    var actions = el(root, 'div', '', 'tx-step-actions');
    if (installed) link(actions, 'First Steps', 'getting-started.html', 'btn');
    var msg = el(root, 'p', '', 'tx-step-note');
    msg.setAttribute('role', 'status');
    button(actions, installed ? 'Download setup again' : 'Download for Windows', function () {
      var b = this;
      b.disabled = true;
      msg.textContent = 'Checking tester access…';
      request('setup', token).then(function (reply) {
        if (reply.login !== login || !/^https:\/\/(github\.com\/Timeless-XI\/timeless-client\/releases\/|timelessxi\.gg\/)/.test(reply.url))
          throw new Error('We couldn’t confirm setup for this account.');
        msg.textContent = 'Open TimelessXI-Setup.exe in Downloads. Once installed, choose Play and sign in as ' + login + '.';
        window.location.assign(reply.url);
      }).catch(function (e) { error(msg, e); }).finally(function () { b.disabled = false; });
    }, installed ? 'btn-ghost' : 'btn');
    if (!installed) button(actions, 'I’ve installed it', function () {
      try { localStorage.setItem(key, login); } catch (e) {}
      draw(root, me, token, started, true);
    }, 'btn-ghost');
  }
  function account(root, login, token, started) {
    root.replaceChildren();
    var content = el(root, 'div', '', 'tx-journey card');
    if (!token) {
      link(content, 'Sign in with Discord for Windows setup', 'apply.html');
      return;
    }
    el(content, 'p', 'Checking your tester account…');
    request('me', token).then(function (me) {
      if (!me.user || !me.application || me.application.status !== 'accepted' ||
          !me.account || me.account.toLowerCase() !== login.toLowerCase()) {
        throw new Error('Sign in with the Discord account linked to this game account.');
      }
      draw(content, me, token, started);
    }).catch(function (e) { error(content, e); });
  }
  return { draw: draw, join: join, account: account };
})();

