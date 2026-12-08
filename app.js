/* Mul HaYahalom scroll tour.
   Modes: gate -> orbit (endless 360 loop, scroll/drag rotates) -> entering (shortest way, max 180°, to the
   north entry point) -> tour (scroll drives time; idle = slow autoplay) -> back to orbit at the end.
   Media pieces and their durations come from media/manifest.json. */
(() => {
'use strict';
const PX_PER_SEC = 150;          // scroll length per second of tour
const IDLE_MS = 1600;            // no input for this long -> autoplay
const AUTO_RATE = 1.24;          // autoplay speed in the tour (75% of the 1.65 the client found too fast)
const ORBIT_RATE = 1;            // orbit autoplay speed
const ENTER_RATE = 2.6;          // speed while flying to the entry point
const ORBIT_DRAG = 0.012;        // seconds of orbit per pixel dragged/scrolled

// Facts from the research, placed by tour position. `v` = seconds in the tour video (after the descent),
// negative values fall inside the descent. Approved by the client on 30.11.2026 (research/client_answers.md).
const FACTS = [
  {v:[-99,0],      k:'מיקום', t:'רלף קליין 1, קריית היהלום', x:'מגדל משרדים חדש מעל מרכז מסחרי פעיל בנתניה.'},
  {v:[0.5,10],     k:'הכניסה', t:'לובי משרדים במפלס הרחוב', x:'כניסה בלי מדרגות, תחת ארקדה מקורה ברוחב 4 מ׳.'},
  {v:[10.5,19],    k:'תחבורה ציבורית', t:'4 תחנות אוטובוס', x:'בטווח של עד 5 דקות הליכה מהלובי. תחנת רכבת נתניה: כ-15 דקות הליכה (כ-1,500 מ׳).'},
  {v:[19.5,28.5],  k:'כביש 2', t:'1.1 ק״מ לעלייה דרומה', x:'לכיוון תל אביב, משדרות האר״י. צפונה דרך מחלף נתניה: כ-2.5 ק״מ.'},
  {v:[32.5,36],  k:'במתחם', t:'JUMBO · רמי לוי · BGood', x:'וגם מחסני תאורה, גוד פארם, בוטיק סנטרל, ארומה, מקדונלד׳ס, החמניה ו-space. 2 מסעדות רשת נוספות בדרך.'},
  {v:[37,43.5],      k:'חניה', t:'כ-700 חניות', x:'במתחם, כולל 5 חניות טעינה לרכב חשמלי בחניון הקרקע.'},
  {v:[44.5,52.5],  k:'המתחם', t:'16 דונם', x:'25,000 מ״ר של שטח בנוי קיים: מסחר, בילוי ושירותים במקום אחד.'},
  {v:[52.5,59],    k:'חניון הגג', t:'מהרכב ישר למעלית', x:'גישה ישירה מחניון הגג למעליות המגדל.'},
  {v:[59,63.5],    k:'במתחם', t:'חדר כושר space', x:'בקומת הקרקע · סניף דגל של כ-2,000 מ״ר עם ציוד חדיש.'},
  {v:[63.5,71.5],  k:'המגדל', t:'8 קומות משרדים', x:'כ-10,000 מ״ר של משרדים בקומות 3–10.'},
  {v:[73,85.5],    k:'קומה טיפוסית', t:'1,450 מ״ר', x:'שטח קומת משרדים טיפוסית במגדל.'},
  {v:[86.5,96.5],  k:'קומה 10 · הדמיה', t:'משרד לדוגמה', x:'כך יכול להיראות משרד ראשי במגדל. העיצוב להמחשה בלבד.'},
  {v:[108.5,115],  k:'נתניה', t:'230,160 תושבים', x:'מהם 122,198 בגיל העבודה (ביטוח לאומי, 2026).'},
  {v:[115.5,121.5],k:'מרחקים ברכב', t:'תל אביב · 29.8 ק״מ', x:'הרצליה פיתוח 19.6 ק״מ · חדרה 18.2 ק״מ · התחנה המרכזית בנתניה 3.3 ק״מ.'},
];
const OFFICE = [78.5, 107];         // office walk-through (seconds after the descent): autoplay 20% slower here
const OFFICE_SLOW = 0.8;
const CHAPTERS = [
  {v:-99, n:'הגעה'}, {v:10, n:'הלובי'}, {v:30.5, n:'סביב המתחם'}, {v:36.8, n:'החניון'}, {v:63, n:'המגדל'}, {v:78.5, n:'קומה 10'}, {v:108.5, n:'המבט החוצה'},
];
// The jump out of the lobby and the flight to the foot of the ramp are not scrolled: reaching FLY_V[0] plays the
// flight by itself until it lands at FLY_V[1], then scrolling goes on. The flight takes no scroll length.
const FLY_V = [30.5, 36.8];
const FLY_RATE = 1;
const FLY_BACK_RATE = 2.5;

const $ = id => document.getElementById(id);
const body = document.body, holder = $('videos'), scroller = $('scroller');
let M, orbit, tour, ENTRY;         // manifest, tracks, orbit time of the entry point

/* ---------- a track = clips played back to back ---------- */
function Track(clips, loop){
  this.loop = loop; this.clips = clips; this.offs = []; let a = 0;
  for (const c of clips){ this.offs.push(a); a += c.dur; }
  this.dur = a;
}
Track.prototype.norm = function(t){
  if (this.loop) return ((t % this.dur) + this.dur) % this.dur;
  return Math.min(Math.max(t, 0), this.dur - 0.001);
};
Track.prototype.locate = function(t){
  t = this.norm(t); let i = this.clips.length - 1;
  while (i > 0 && this.offs[i] > t) i--;
  return [i, Math.min(t - this.offs[i], this.clips[i].dur - 0.001)];
};

function makeVideo(){
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'none';
  v.setAttribute('muted',''); v.setAttribute('playsinline',''); v.disablePictureInPicture = true;
  holder.appendChild(v); return v;
}

/* ---------- player: shows one clip at a time, seeks or plays natively ---------- */
const P = {
  track:null, t:0, cur:null, native:false, rate:1,
  use(track, t){ this.track = track; this.t = track.norm(t); this.native = false; this.show(true); },
  el(i){ return this.track.clips[i].el; },
  show(force){
    const [i, lt] = this.track.locate(this.t);
    const v = this.el(i);
    if (v !== this.cur){
      const prev = this.cur; this.cur = v;
      ensure(this.track.clips[i]);
      if (v.readyState < 1) v.addEventListener('loadedmetadata', () => { if (this.cur === v && !this.native){ try { v.currentTime = this.track.locate(this.t)[1]; } catch(e){} } }, {once:true});
      try { if (Math.abs(v.currentTime - lt) > 0.02) v.currentTime = lt; } catch(e){}
      const swap = () => { v.classList.add('on'); if (prev && prev !== v){ prev.classList.remove('on'); prev.pause(); } $('poster').style.opacity = 0; };
      if (v.readyState >= 2 && !v.seeking) swap(); else v.addEventListener('seeked', swap, {once:true});
      if (v.readyState < 2) v.addEventListener('loadeddata', swap, {once:true});
      if (this.native){ v.playbackRate = this.rate; v.play().catch(()=>{}); }
      preloadAround(this.track, i);
    } else if (!this.native || force){
      if (!v.seeking && Math.abs(v.currentTime - lt) > 1/60){ try { v.currentTime = lt; } catch(e){} }
    }
  },
  seek(t){ if (this.native){ this.native = false; if (this.cur) this.cur.pause(); } this.t = this.track.norm(t); this.show(); },
  play(rate){
    this.rate = rate; this.native = true; this.lastMove = performance.now(); this.kicks = 0;
    const [i] = this.track.locate(this.t); const v = this.el(i);
    if (v !== this.cur) this.show(); else { v.playbackRate = rate; v.play().catch(()=>{}); }
  },
  stop(){ this.native = false; if (this.cur) this.cur.pause(); },
  tick(){
    if (!this.native || !this.cur) return;
    const [i] = this.track.locate(this.t);
    const v = this.cur;
    if (v !== this.el(i)) return this.show();
    const local = v.currentTime, off = this.track.offs[i], d = this.track.clips[i].dur;
    this.t = off + local;
    // watchdog: the browser may pause a muted video on its own (tab switch, power/memory saving) or a play()
    // may be refused; if the picture has not moved for a moment, kick it again instead of freezing.
    const now = performance.now();
    if (local !== this.lastVT){ this.lastVT = local; this.lastMove = now; this.kicks = 0; }
    else if (now - (this.lastMove || now) > 500 && v.readyState >= 2 && !v.seeking){
      this.lastMove = now; this.kicks = (this.kicks || 0) + 1;
      if (this.kicks > 2 && local < d - 0.1){ try { v.currentTime = local + 0.04; } catch(e){} }
      v.playbackRate = this.rate; v.play().catch(()=>{});
    }
    if (local >= d - 0.06 || v.ended || (this.kicks > 1 && local >= d - 0.25)){   // hand over to the next clip
      const nt = off + d + 0.001;
      if (!this.track.loop && nt >= this.track.dur){ this.t = this.track.dur - 0.001; v.pause(); return; }
      this.t = this.track.norm(nt); this.show();
    }
  }
};
// Load only what is near. Phones keep just the previous, current and next clip (plus the next track's first
// clip around a hand-over) and drop the rest, so they never download or decode the whole film at once.
function ensure(c){
  if (!c.el.getAttribute('src')){ c.el.src = MEDIA + c.file; c.el.preload = 'auto'; c.el.load(); }
  else if (c.el.preload !== 'auto'){ c.el.preload = 'auto'; c.el.load(); }
}
function release(c){
  const v = c.el;
  if (!v.getAttribute('src') || v === P.cur || v.classList.contains('on')) return;
  v.pause(); v.removeAttribute('src'); v.preload = 'none'; v.load();
}
// coming back to the tab: resume whatever should be playing
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && P.native && P.cur){ P.lastMove = performance.now(); P.cur.playbackRate = P.rate; P.cur.play().catch(()=>{}); }
});
function preloadAround(track, i){
  const keep = new Set(), [a, b] = PHONE ? [-1, 1] : [-1, 3];
  for (let k = a; k <= b; k++){
    const j = track.loop ? (i + k + track.clips.length) % track.clips.length : i + k;
    const c = track.clips[j]; if (c){ ensure(c); keep.add(c); }
  }
  if (track === orbit && mode !== 'orbit'){ ensure(tour.clips[0]); keep.add(tour.clips[0]); }      // flying to the entrance
  if (track === tour && i >= tour.clips.length - 2){ for (const c of [orbit.clips[orbit.clips.length - 1], orbit.clips[0]]){ ensure(c); keep.add(c); } }  // tour ends on orbit frame 0
  if (PHONE) for (const c of orbit.clips.concat(tour.clips)) if (!keep.has(c)) release(c);
}

/* ---------- framing: in portrait show ~half of the frame's width instead of a narrow slice ---------- */
const PORTRAIT_VISIBLE = 0.5;    // share of the 16:9 frame width visible on a tall screen
function layout(){
  const w = innerWidth, h = innerHeight, st = document.documentElement.style;
  const coverH = h;                                  // height when filling the screen
  const bandH = Math.round(w / PORTRAIT_VISIBLE * 9 / 16);
  if (w / h < 1 && bandH < coverH){
    st.setProperty('--vid-h', bandH + 'px'); st.setProperty('--vid-h-px', bandH + 'px'); st.setProperty('--band', 1); body.classList.add('band');
  } else {
    st.setProperty('--vid-h', '100%'); st.setProperty('--vid-h-px', h + 'px'); st.setProperty('--band', 0); body.classList.remove('band');
  }
}
addEventListener('resize', layout); layout();

/* ---------- modes ---------- */
let mode = 'orbit', lastInput = 0, target = 0, entering = null, introRead = false;
// flight (see FLY_V): tour times of take-off and landing; scroll position s = tour time with the flight cut out
let flying = 0, flyAuto = false;         // 1 forward, -1 back, 0 = not flying
const flyA = () => FLY_V[0] + tour.clips[0].dur, flyB = () => FLY_V[1] + tour.clips[0].dur, flyLen = () => FLY_V[1] - FLY_V[0];
const s2t = s => s <= flyA() ? s : Math.min(s + flyLen(), tour.dur);
const t2s = t => t <= flyA() ? t : (t >= flyB() ? t - flyLen() : flyA());
function startFly(dir, auto){ flying = dir; flyAuto = !!auto; if (dir > 0) P.play(FLY_RATE); else P.stop(); body.classList.add('flying'); }
function land(t){
  flying = 0; body.classList.remove('flying'); target = t;
  if (!flyAuto){ P.seek(t); lastInput = performance.now(); }     // scrolled into it: hand control back to the visitor
  autoScrollTo(Math.round(t2s(t) * PX_PER_SEC));
}
function setMode(m){
  mode = m;
  for (const c of [...body.classList]) if (c.startsWith('mode-')) body.classList.remove(c);
  body.classList.add('mode-' + m);
}
function toast(msg){ const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(()=>el.classList.remove('show'), 2200); }

function toOrbit(t){
  setMode('orbit'); body.classList.remove('show-intro', 'flying'); flying = 0; entering = null; oTarget = null; oFling = false; oVel = 0; scroller.style.height = '100vh'; window.scrollTo(0,0);
  P.use(orbit, t); P.play(ORBIT_RATE); hideBanner();
}
function startEntry(){
  if (mode !== 'orbit') return;
  oTarget = null; oFling = false; oVel = 0;
  introRead = false; body.classList.add('show-intro'); setTimeout(() => $('btnRead').focus({preventScroll:true}), 700);
  const p = orbit.norm(P.t), L = orbit.dur;
  const fwd = ((ENTRY - p) % L + L) % L, back = ((p - ENTRY) % L + L) % L;
  entering = {dir: fwd <= back ? 1 : -1, left: Math.min(fwd, back)};
  setMode('entering'); $('tourHint').classList.add('gone');
  preloadAround(orbit, orbit.locate(P.t)[0]);           // start fetching the descent while the card is read
  if (entering.dir > 0 && entering.left >= 0.05) P.play(ENTER_RATE); else P.stop();
}
function beginTour(){
  entering = null; setMode('tour'); body.classList.remove('show-intro'); flying = 0;
  scroller.style.height = ((tour.dur - flyLen()) * PX_PER_SEC + innerHeight) + 'px';
  autoScrollTo(0);
  P.use(tour, 0); target = 0; lastInput = 0;
  $('tourHint').classList.remove('gone'); setTimeout(()=>$('tourHint').classList.add('gone'), 5000);
  buildChapters();
}
// The tour's last frame matches the orbit 4 frames before its loop point (measured: SSIM 0.96 there vs 0.88 at
// frame 0), so the drone picks up there and keeps circling; a short cross-fade hides the remaining difference.
const END_MATCH_BACK = 4 / 24;
let calmUntil = 0;   // after the tour hands over, ignore leftover wheel momentum for a moment
function endTour(){
  const old = P.cur;
  if (old){ old.classList.add('xfade'); old.pause(); setTimeout(() => old.classList.remove('xfade'), 900); }
  toOrbit(orbit.dur - END_MATCH_BACK); calmUntil = performance.now() + 1500;
}

/* ---------- input ---------- */
// Orbit drag: input moves a target; the frame loop eases toward it and a fling keeps gliding after release.
let touchY = null, touchX = null, oTarget = null, oPos = 0, oVel = 0, oFling = false, oLastIn = 0;
function orbitNudge(px, scale){
  const now = performance.now();
  if (oTarget === null){ oPos = P.t; oTarget = P.t; P.stop(); }
  const d = px * (scale || ORBIT_DRAG);
  oTarget += d; oFling = false;
  const gap = Math.max(16, now - oLastIn); oVel = 0.7 * oVel + 0.3 * (d / (gap / 1000)); oLastIn = now;
  lastInput = now;
}
addEventListener('wheel', e => {
  if (mode === 'orbit'){ e.preventDefault(); if (performance.now() < calmUntil) return; orbitNudge(e.deltaY - e.deltaX); swipeDone(); }
  else if (mode === 'tour'){ lastInput = performance.now(); }
}, {passive:false});
// Orbit on touch: a sideways swipe turns the tower; the building follows the finger (forward in the orbit video
// = the facade moves right, so finger right = forward). Up/down swipes are ignored in the orbit.
let swipeAxis = null;
const isUi = e => e.target.closest && e.target.closest('button,a');
addEventListener('touchstart', e => {
  touchY = e.touches[0].clientY; touchX = e.touches[0].clientX; swipeAxis = null;
  if (mode === 'tour') lastInput = performance.now();
}, {passive:true});
addEventListener('touchmove', e => {
  if (mode === 'orbit' && touchX !== null){
    const y = e.touches[0].clientY, x = e.touches[0].clientX, dx = x - touchX, dy = y - touchY;
    if (!swipeAxis && Math.abs(dx) + Math.abs(dy) > 6) swipeAxis = Math.abs(dx) >= Math.abs(dy) * 0.8 ? 'x' : 'y';
    if (swipeAxis === 'x'){ orbitNudge(dx, ORBIT_DRAG * 1.6); touchX = x; touchY = y; swipeDone(); }
    e.preventDefault();
  } else if (mode === 'tour') lastInput = performance.now();
}, {passive:false});
addEventListener('touchend', () => {
  touchY = touchX = null; swipeAxis = null;
  if (mode === 'orbit' && oTarget !== null){ oFling = performance.now() - oLastIn < 120; if (!oFling) oVel = 0; }
}, {passive:true});
// mouse: drag sideways the same way
let mouseX = null;
addEventListener('mousedown', e => { if (mode === 'orbit' && e.button === 0 && !isUi(e)){ mouseX = e.clientX; body.classList.add('dragging'); } });
addEventListener('mousemove', e => { if (mouseX !== null && mode === 'orbit'){ orbitNudge(e.clientX - mouseX); mouseX = e.clientX; swipeDone(); } });
addEventListener('mouseup', () => {
  if (mouseX === null) return; mouseX = null; body.classList.remove('dragging');
  if (mode === 'orbit' && oTarget !== null){ oFling = performance.now() - oLastIn < 120; if (!oFling) oVel = 0; }
});
// the swipe cue stays until the visitor has turned the tower once
let swiped = false;
function swipeDone(){ if (!swiped){ swiped = true; body.classList.add('swiped'); } }
addEventListener('keydown', e => {
  if (mode === 'tour' && ['ArrowDown','ArrowUp','PageDown','PageUp','Space',' ','Home','End'].includes(e.key)) lastInput = performance.now();
  if (mode === 'orbit' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')){ orbitNudge(e.key === 'ArrowRight' ? 60 : -60); swipeDone(); }
});
// a scroll that lands where the autoplay put it is ours; anything else (wheel, touch, momentum, scrollbar) is the visitor's
let lastSetY = -1;
function autoScrollTo(y){ lastSetY = y; window.scrollTo(0, y); }
addEventListener('scroll', () => {
  if (mode !== 'tour' || flying) return;          // during the flight scrolling does nothing
  if (Math.abs(scrollY - lastSetY) <= 2) return;
  lastSetY = -1; lastInput = performance.now();
  const maxY = document.documentElement.scrollHeight - innerHeight;
  target = scrollY >= maxY - 4 ? tour.dur : s2t(scrollY / PX_PER_SEC);   // the very bottom = the end
}, {passive:true});

$('btnTour').onclick = startEntry;
$('btnRead').onclick = () => { introRead = true; body.classList.remove('show-intro'); };
$('btnExit').onclick = () => toOrbit(0);

/* ---------- banners & progress ---------- */
let shownFact = null;
function hideBanner(){ $('banner').classList.remove('show'); shownFact = null; }
function updateHud(){
  const v = P.t - tour.clips[0].dur;                 // seconds after the descent
  const f = FACTS.find(f => v >= f.v[0] && v < f.v[1]) || null;
  if (f !== shownFact){
    const b = $('banner');
    if (!f){ b.classList.remove('show'); }
    else {
      b.classList.remove('show');
      setTimeout(() => {
        if (shownFact !== f) return;               // the visitor already moved on
        $('bKicker').textContent = f.k; $('bTitle').textContent = f.t; $('bText').textContent = f.x; b.classList.add('show');
      }, shownFact ? 260 : 0);
    }
    shownFact = f;
  }
  $('fill').style.width = (100 * P.t / tour.dur).toFixed(2) + '%';
  const labels = $('chapters').children, dots = $('dots').children; let cur = 0;
  CHAPTERS.forEach((c, i) => { if (v >= c.v) cur = i; });
  for (let i = 0; i < labels.length; i++){
    labels[i].classList.toggle('cur', i === cur);
    dots[i].classList.toggle('cur', i === cur); dots[i].classList.toggle('past', i <= cur);
  }
}
const chapterTime = c => Math.max(0, c.v + tour.clips[0].dur);
function buildChapters(){
  const box = $('chapters'), dbox = $('dots'); box.innerHTML = ''; dbox.innerHTML = '';
  for (const c of CHAPTERS){
    const at = (100 * chapterTime(c) / tour.dur) + '%';
    const s = document.createElement('button'); s.type = 'button'; s.textContent = c.n; s.style.right = at;
    const d = document.createElement('button'); d.type = 'button'; d.style.right = at; d.setAttribute('aria-label', 'מעבר אל ' + c.n);
    s.onclick = d.onclick = e => { e.stopPropagation(); jumpTo(chapterTime(c)); };
    box.appendChild(s); dbox.appendChild(d);
  }
}
// jump straight to a point of the tour (chapter dot/label or a tap on the bar)
function jumpTo(t){
  if (mode !== 'tour') return;
  t = Math.min(Math.max(t, 0), tour.dur - 0.2);
  flying = 0; body.classList.remove('flying');
  if (t > flyA() - 0.05 && t < flyB()){                 // into the flight: it takes off from there by itself
    P.seek(Math.max(t, flyA())); target = P.t; lastInput = performance.now(); startFly(1, false);
    autoScrollTo(Math.round(flyA() * PX_PER_SEC)); updateHud(); return;
  }
  P.seek(t); target = t; lastInput = performance.now();
  autoScrollTo(Math.round(t2s(t) * PX_PER_SEC));
  updateHud();
}
$('bar').addEventListener('click', e => {
  if (e.target.closest('.dots button')) return;
  const r = $('bar').getBoundingClientRect();
  jumpTo((r.right - e.clientX) / r.width * tour.dur);    // RTL: the tour runs from right to left
});

/* ---------- main loop ---------- */
let lastT = performance.now(), rafPending = false;
function schedule(){ if (!rafPending){ rafPending = true; requestAnimationFrame(t => { rafPending = false; frame(t); }); } }
// backup clock: if animation frames stall (hidden or throttled views), keep the state machine moving
setInterval(() => { if (performance.now() - lastT > 200) frame(performance.now()); }, 100);
function frame(now){
  const dt = Math.min(0.5, (now - lastT) / 1000); lastT = now;
  if (mode === 'orbit'){
    if (P.track === orbit){
      if (oTarget !== null){
        if (oFling){ oTarget += oVel * dt; oVel *= Math.pow(0.04, dt); if (Math.abs(oVel) < 0.05) oFling = false; }
        oPos += (oTarget - oPos) * Math.min(1, dt * 9);
        P.seek(oPos);
        if (!oFling && now - lastInput > IDLE_MS && Math.abs(oTarget - oPos) < 0.01){ oTarget = null; oVel = 0; }
      } else if (!P.native) P.play(ORBIT_RATE);
      P.tick();
    }
  } else if (mode === 'entering'){
    if (entering.left > 0.02){
      const before = P.t;
      if (entering.dir > 0){ P.tick(); }
      else { P.seek(P.t - ENTER_RATE * dt); }
      let moved = entering.dir > 0 ? ((P.t - before) % orbit.dur + orbit.dur) % orbit.dur
                                   : ((before - P.t) % orbit.dur + orbit.dur) % orbit.dur;
      if (moved > orbit.dur / 2) moved = 0;
      entering.left -= moved;
      if (entering.left <= 0.02) P.seek(ENTRY);      // arrived: hold on the entry frame
    }
    if (entering.left <= 0.02 && introRead) beginTour();   // the tour starts only after "קראתי"
  } else if (mode === 'tour'){
    const A = flyA(), B = flyB();
    const idle = now - lastInput > IDLE_MS;
    if (flying > 0){                                    // the flight plays by itself; scrolling is ignored
      if (!P.native || P.rate !== FLY_RATE) P.play(FLY_RATE);
      P.tick(); target = P.t;
      if (P.t >= B - 0.03) land(B);
    } else if (flying < 0){                             // scrolled back past the landing: fly back to the lobby door
      P.seek(Math.max(A, P.t - FLY_BACK_RATE * dt)); target = P.t;
      if (P.t <= A + 0.001) land(A);
    } else if (P.t > A + 0.01 && P.t < B - 0.03){        // somehow inside the flight: finish it
      startFly(1, idle);
    } else if (idle){
      const v = P.t - tour.clips[0].dur;
      const rate = AUTO_RATE * (v >= OFFICE[0] && v < OFFICE[1] ? OFFICE_SLOW : 1);
      if (!P.native || P.rate !== rate) P.play(rate);
      P.tick(); target = P.t;
      if (P.t >= A && P.t < B - 0.03) startFly(1, true);
      const y = Math.round(t2s(P.t) * PX_PER_SEC);
      if (Math.abs(scrollY - y) > 2) autoScrollTo(y);
    } else {
      let nt = P.t + (target - P.t) * Math.min(1, dt * 7);
      if (P.t <= A && target > A){                       // scrolled up to the take-off point
        nt = Math.min(nt, A);
        if (A - nt < 0.02){ P.seek(A); startFly(1, false); nt = null; }
      } else if (P.t >= B && target < B){                // scrolled back to the landing point
        nt = Math.max(nt, B);
        if (nt - B < 0.02){ P.seek(B); startFly(-1, false); nt = null; }
      }
      if (nt !== null) P.seek(Math.abs(target - nt) < 0.005 ? target : nt);
    }
    updateHud();
    if (P.t >= tour.dur - 0.06) endTour();
  }
  schedule();
}

/* ---------- boot ---------- */
// Phones held upright get media_p: only the middle half of the frame (all a tall screen shows), 640x720.
// Phones held sideways get media_m (720p); larger screens get media (1080p). Same frames and timing in all three.
const PHONE = Math.min(screen.width, screen.height) <= 820 || matchMedia('(pointer:coarse) and (max-width:1024px)').matches;
function pickMedia(){ return !PHONE ? 'media/' : (innerWidth < innerHeight ? 'media_p/' : 'media_m/'); }
let MEDIA = pickMedia();
addEventListener('resize', () => {
  const m = pickMedia(); if (m === MEDIA || !orbit) return;
  MEDIA = m;                                          // phone turned: point the loaded clips at the other set
  for (const c of orbit.clips.concat(tour.clips)) if (c.el.getAttribute('src')){ c.el.src = MEDIA + c.file; c.el.load(); }
  const wasNative = P.native, cur = P.cur; P.cur = null; if (cur) cur.classList.remove('on');
  P.show(true); if (wasNative) P.play(P.rate);
});
fetch('media/manifest.json').then(r => r.json()).then(m => {
  M = m;
  const mk = list => list.map(c => ({file:c.file, dur:c.dur, el:null}));
  const oc = mk(m.orbit), tc = mk(m.tour);
  for (const c of oc.concat(tc)) c.el = makeVideo();
  orbit = new Track(oc, true); tour = new Track(tc, false);
  ENTRY = m.entry_orbit_time;
  P.use(orbit, 0); if (!PHONE) preloadAround(tour, 0);
  // loading bar: first orbit clip + descent
  const need = PHONE ? [oc[0].el] : [oc[0].el, tc[0].el];
  const bar = $('loading').firstElementChild;
  const upd = () => { const ok = need.filter(v => v.readyState >= 3).length; bar.style.width = (100 * ok / need.length) + '%'; if (ok === need.length) bar.style.opacity = 0; };
  need.forEach(v => { v.addEventListener('canplay', upd); v.addEventListener('loadeddata', upd); }); upd();
  P.play(ORBIT_RATE);
  schedule();
  window.__tour = { P, get mode(){ return mode; }, tour, orbit, startEntry, beginTour };
}).catch(() => { toast('לא ניתן לטעון את קבצי הווידאו'); });
})();
