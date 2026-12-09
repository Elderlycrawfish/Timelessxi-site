/* Looping card videos: if one stops playing (the browser paused it, the stream stalled, the tab slept),
   fade it and show a play button over it. A click starts it again. */
(function () {
  var vids = document.querySelectorAll('video[autoplay][loop]:not([data-click])');
  Array.prototype.forEach.call(vids, function (v) {
    var box = v.parentElement;
    box.classList.add('loop-box');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'loop-play';
    btn.setAttribute('aria-label', 'Play the video again');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
    box.appendChild(btn);

    var last = -1, still = 0;
    function stopped() { box.classList.add('loop-stopped'); }
    function playing() { box.classList.remove('loop-stopped'); still = 0; }
    function start() {
      playing();
      if (v.ended || v.readyState < 2) { try { v.load(); } catch (e) {} }
      var p = v.play();
      if (p && p.catch) p.catch(stopped);
    }
    v.addEventListener('pause', stopped);
    v.addEventListener('ended', stopped);
    v.addEventListener('error', stopped);
    v.addEventListener('play', playing);
    v.addEventListener('playing', playing);
    btn.addEventListener('click', start);
    // Autoplay refused (power saving, data saver): offer the button.
    setTimeout(function () { if (v.paused) stopped(); }, 3000);
    // A stream that hangs without pausing: the time stops moving while the page is visible.
    setInterval(function () {
      if (document.hidden || v.paused) return;
      if (v.currentTime === last) { if (++still >= 3) stopped(); } else { last = v.currentTime; if (still) playing(); }
    }, 1500);
  });
})();
