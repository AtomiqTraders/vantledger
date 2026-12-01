/* VANTLEDGER. No cookies, no storage, no tracking. Text comes from config.js. */
(function () {
  "use strict";
  var C = window.VANTLEDGER;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var desktop = matchMedia("(hover: hover) and (pointer: fine)").matches;
  var root = document.documentElement;
  var lang = "en";

  /* Fonts: added here so they never block the first paint. */
  var font = document.createElement("link");
  font.rel = "stylesheet";
  font.href = "https://fonts.googleapis.com/css2?family=Anton&family=Manrope:wght@400;600&family=Noto+Sans+Devanagari:wght@400&display=swap";
  document.head.appendChild(font);

  /* Elements on screen only */
  function watch(el, fn, opt) {
    if (!el) return;
    if (!("IntersectionObserver" in window)) { fn(true); return; }
    new IntersectionObserver(function (es) { fn(es[es.length - 1].isIntersecting); }, opt || {}).observe(el);
  }

  /* Sticky bar first: it must work even if config.js is broken. */
  var stick = $("#stick"), heroIn = true, endIn = false, demoIn = false;
  function bar() { if (stick) stick.classList.toggle("show", !heroIn && !endIn && !demoIn); }
  watch($(".hero .acts"), function (v) { heroIn = v; bar(); });
  watch($(".end .btn"), function (v) { endIn = v; bar(); });

  /* Out of the way while the demo panel fills most of the screen, or most of it is showing. */
  if ("IntersectionObserver" in window && $("#app")) {
    var marks = [];
    for (var i = 0; i <= 40; i++) marks.push(i / 40);
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1], room = Math.min(e.boundingClientRect.height, innerHeight);
      demoIn = room > 0 && e.intersectionRect.height / room >= .6;
      bar();
    }, { threshold: marks }).observe($("#app"));
  }

  if (!C) return;

  /* ---------- Text ---------- */
  var base = { brand: C.brand, owner: C.owner, city: C.city, phone: C.phone };
  Object.keys(C.prices).forEach(function (k) { base[k] = C.prices[k]; });
  function fill(s, extra) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      if (extra && k in extra) return extra[k];
      return k in base ? base[k] : m;
    });
  }
  function t(key, extra) {
    if (key === "phone") return C.phone;
    var v = C.text[lang] && C.text[lang][key];
    if (v === undefined) v = C.text.en[key];
    return v === undefined ? "" : fill(v, extra);
  }
  function put(el, s) { if (el.textContent !== s) el.textContent = s; }

  function words(el) {
    var s = t(el.getAttribute("data-words"));
    if (el.textContent.trim() === s) return;
    el.textContent = "";
    s.split(" ").forEach(function (w, i) {
      var a = document.createElement("span"), b = document.createElement("span");
      if (i) el.appendChild(document.createTextNode(" "));
      a.className = "w"; a.setAttribute("data-w", w); b.textContent = w;
      a.appendChild(b); el.appendChild(a);
    });
  }
  function paintText() {
    root.lang = lang === "hi" ? "hi-Latn" : "en-IN";
    document.title = t("meta.title");
    [["name", "description", "meta.desc"], ["property", "og:title", "meta.title"], ["property", "og:description", "meta.desc"]].forEach(function (m) {
      var el = $("meta[" + m[0] + '="' + m[1] + '"]');
      if (el) el.content = t(m[2]);
    });
    $$("[data-t]").forEach(function (el) { put(el, t(el.getAttribute("data-t"))); });
    $$("[data-words]").forEach(words);
    $$("[data-aria]").forEach(function (el) { el.setAttribute("aria-label", t(el.getAttribute("data-aria"))); });
    $$("[data-p]").forEach(function (el) { put(el, C.prices[el.getAttribute("data-p")]); });
    $$("[data-wa]").forEach(function (el) {
      el.href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(fill(C.messages[el.getAttribute("data-wa")]));
    });
    $$("[data-lang]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-lang") === lang)); });
  }
  $$("[data-lang]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (lang === b.getAttribute("data-lang")) return;
      lang = b.getAttribute("data-lang");
      $(".hero h1").classList.add("still");
      paintText(); render(); if (current) preview();
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    });
  });

  /* ---------- Numbers ---------- */
  function rupee(n) { return "₹" + Math.round(n).toLocaleString("en-IN"); }
  function count(el, from, to) {
    var my = (el._run = (el._run || 0) + 1);
    if (calm) { el.textContent = rupee(to); return; }
    var t0 = performance.now();
    (function step(now) {
      if (el._run !== my) return;
      var p = Math.min(1, Math.max(0, (now - t0) / 700)), e = 1 - Math.pow(1 - p, 4);
      el.textContent = rupee(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ---------- Live demo. State lives in memory only. ---------- */
  var DAY = 864e5, D = C.demo, members, total, filter = "today", nextId, current = null, msgLang = "hindi";
  var list = $("#list"), totalEl = $("#total"), live = $("#live"), remind = $("#remind"), adder = $("#adder");

  function todayAt(n) { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function daysTo(d) {
    var n = new Date();
    return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / DAY);
  }
  function dateText(d, locale) { return d.toLocaleDateString(locale || "en-IN", { day: "numeric", month: "long" }); }
  function bucket(m) { var n = daysTo(m.due); return n < 0 ? "late" : n === 0 ? "today" : n <= 3 ? "soon" : "later"; }
  function shown(f) {
    return members.filter(function (m) { return f === "all" || (!m.paid && bucket(m) === f); })
      .sort(function (a, b) { return (a.paid - b.paid) || (a.due - b.due) || (a.id - b.id); });
  }
  function seed() {
    nextId = 1; total = D.total;
    members = D.members.map(function (m) { return { id: nextId++, name: m.name, plan: m.plan, due: todayAt(m.due), paid: false }; });
  }
  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function status(m) {
    if (m.paid) return [t("demo.settled"), "is-paid"];
    var n = daysTo(m.due);
    if (n < 0) return [n === -1 ? t("demo.lateOne") : t("demo.lateMany", { n: -n }), "is-late"];
    if (n === 0) return [t("demo.dueToday"), ""];
    if (n <= 3) return [n === 1 ? t("demo.soonOne") : t("demo.soonMany", { n: n }), ""];
    return [t("demo.later", { date: dateText(m.due) }), ""];
  }
  function rowFor(m) {
    var r = make("div", "row"), s = status(m), meta = make("div", "meta"), go = make("div", "go");
    r.setAttribute("role", "listitem"); r.setAttribute("data-id", m.id);
    r.appendChild(make("b", "", m.name));
    r.appendChild(make("span", "amt2", rupee(D.plans[m.plan])));
    meta.appendChild(make("div", s[1], s[0])); meta.appendChild(make("div", "", t("ui." + m.plan)));
    r.appendChild(meta);
    if (!m.paid) {
      [["remind", "demo.remind"], ["pay", "demo.pay"]].forEach(function (b) {
        var el = make("button", b[0], t(b[1]));
        el.type = "button"; el.setAttribute("aria-label", t(b[1]) + ": " + m.name);
        el.addEventListener("click", function (e) { b[0] === "pay" ? pay(m, r, e.detail === 0) : openRemind(m, el); });
        go.appendChild(el);
      });
    }
    if (m.paid) {
      var back = make("button", "back", t("demo.undo"));
      back.type = "button"; back.setAttribute("aria-label", t("demo.undo") + ": " + m.name);
      back.addEventListener("click", function () { undo(m); });
      go.appendChild(back);
    }
    r.appendChild(go);
    return r;
  }
  /* Undo: offered for 6 seconds after Paid, and always on paid rows in the All list. */
  var undoBox = $("#undo"), undoBtn = $("#undo-btn"), lastPaid = null, undoTimer = 0, undoAt = 0;
  function paintUndo() {
    undoBox.hidden = !lastPaid;
    list.classList.toggle("pad", !!lastPaid);
    if (!lastPaid) return;
    $("#undo-text").textContent = t("demo.undoText", { name: lastPaid.name });
    undoBtn.textContent = t("demo.undo");
    undoBtn.setAttribute("aria-label", t("demo.undo") + ": " + lastPaid.name);
  }
  function focusPay(i) {
    var btns = $$(".pay", list);
    (btns[Math.min(i, btns.length - 1)] || list).focus({ preventScroll: true });
  }
  function clearUndo() {
    var had = undoBox.contains(document.activeElement);
    clearTimeout(undoTimer); lastPaid = null; paintUndo();
    if (had) focusPay(undoAt);
  }
  function offerUndo(m, at) {
    clearTimeout(undoTimer); lastPaid = m; undoAt = at; paintUndo();
    undoTimer = setTimeout(clearUndo, 6000);
  }
  function undo(m) {
    if (!m || !m.paid) return;
    var from = total;
    m.paid = false; total -= D.plans[m.plan];
    if (lastPaid === m) clearUndo();
    render(); count(totalEl, from, total);
    live.textContent = t("demo.saidUndone", { name: m.name, total: rupee(total) });
    var r = $('[data-id="' + m.id + '"]', list);
    if (r) {
      var lo = r.offsetTop + r.offsetHeight - list.clientHeight;
      if (r.offsetTop < list.scrollTop) list.scrollTop = r.offsetTop; else if (lo > list.scrollTop) list.scrollTop = lo;
      if (!calm && r.animate) r.animate([{ opacity: 0, transform: "translateX(36px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: "cubic-bezier(.16,1,.3,1)" });
    }
    ((r && $(".pay", r)) || list).focus({ preventScroll: true });
  }
  undoBtn.addEventListener("click", function () { undo(lastPaid); });
  /* Holding Enter on Paid must not run straight into Undo. */
  undoBtn.addEventListener("keydown", function (e) { if (e.repeat) e.preventDefault(); });

  function render() {
    paintUndo();
    $$("#tabs button").forEach(function (b) {
      var f = b.getAttribute("data-f");
      b.setAttribute("aria-pressed", String(f === filter));
      $("b", b).textContent = shown(f).length;
    });
    list.textContent = "";
    var ms = shown(filter);
    ms.forEach(function (m) { list.appendChild(rowFor(m)); });
    if (!ms.length) { var e = make("p", "empty", t("demo.empty")); e.setAttribute("role", "listitem"); list.appendChild(e); }
  }
  function pay(m, r, byKey) {
    if (m.paid) return;
    m.paid = true;
    var from = total; total += D.plans[m.plan];
    count(totalEl, from, total);
    if (navigator.vibrate) { try { navigator.vibrate(18); } catch (e) { /* not available */ } }
    live.textContent = t("demo.saidPaid", { name: m.name, total: rupee(total) });
    var rows = $$(".row", list), at = rows.indexOf(r), tops = {}, hadFocus = r.contains(document.activeElement);
    offerUndo(m, at);
    if (byKey && hadFocus) { undoBtn.focus({ preventScroll: true }); hadFocus = false; }
    function settle() {
      if (!r.isConnected) return;                      /* list was redrawn meanwhile */
      rows = $$(".row", list); tops = {};
      rows.forEach(function (x) { tops[x.getAttribute("data-id")] = x.offsetTop; });
      render();
      if (!calm && Element.prototype.animate) $$(".row", list).forEach(function (x) {
        var was = tops[x.getAttribute("data-id")];
        if (was !== undefined && was !== x.offsetTop) x.animate([{ transform: "translateY(" + (was - x.offsetTop) + "px)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(.16,1,.3,1)" });
      });
      if (hadFocus) focusPay(at);
    }
    if (calm || !r.animate) { settle(); return; }
    r.animate([{ transform: "none", opacity: 1 }, { transform: "translateX(36px)", opacity: 0 }], { duration: 320, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" }).onfinish = settle;
  }

  /* Dialogs */
  var opener = null;
  function show(d, from) { opener = from; if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }
  function hide(d) { if (d.close) d.close(); else { d.removeAttribute("open"); d.dispatchEvent(new Event("close")); } }
  [remind, adder].forEach(function (d) {
    $("[data-close]", d).addEventListener("click", function () { hide(d); });
    d.addEventListener("click", function (e) { if (e.target === d) { var b = d.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) hide(d); } });
    d.addEventListener("close", function () { current = null; if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; });
  });

  /* Remind: shows the text. There is deliberately no link and no phone number here. */
  function preview() {
    var R = D.reminders[msgLang], b = bucket(current), msg = $("#rmsg");
    $("#rto").textContent = t("demo.to", { name: current.name });
    msg.lang = msgLang === "hindi" ? "hi" : "en-IN";
    msg.textContent = fill(R[b === "later" ? "soon" : b], {
      name: current.name, plan: R.plans[current.plan], fee: rupee(D.plans[current.plan]),
      date: dateText(current.due, msgLang === "hindi" ? "hi-IN" : "en-IN")
    });
    $$("[data-m]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-m") === msgLang)); });
  }
  function openRemind(m, from) { current = m; preview(); show(remind, from); }
  $$("[data-m]").forEach(function (b) { b.addEventListener("click", function () { msgLang = b.getAttribute("data-m"); preview(); }); });

  $$("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { filter = b.getAttribute("data-f"); list.scrollTop = 0; render(); });
  });

  /* Add member */
  var fName = $("#f-name"), fPlan = $("#f-plan"), fDate = $("#f-date"), fErr = $("#f-err");
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  $("#add").addEventListener("click", function () {
    fName.value = ""; fPlan.value = "monthly"; fDate.value = iso(todayAt(0)); fErr.textContent = "";
    fName.removeAttribute("aria-invalid"); fDate.removeAttribute("aria-invalid");
    show(adder, this); fName.focus();
  });
  function save() {
    var name = fName.value.trim(), p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fDate.value);
    fName.setAttribute("aria-invalid", String(!name)); fDate.setAttribute("aria-invalid", String(!p));
    if (!name) { fErr.textContent = t("demo.needName"); fName.focus(); return; }
    if (!p) { fErr.textContent = t("demo.needDate"); fDate.focus(); return; }
    var m = { id: nextId++, name: name, plan: fPlan.value, due: new Date(+p[1], p[2] - 1, +p[3]), paid: false };
    members.push(m);
    filter = bucket(m) === "later" ? "all" : bucket(m);
    hide(adder); render();
    var r = $('[data-id="' + m.id + '"]', list);
    if (r) {
      list.scrollTop = r.offsetTop;
      if (!calm && r.animate) r.animate([{ opacity: 0, transform: "translateY(-16px)" }, { opacity: 1, transform: "none" }], { duration: 450, easing: "cubic-bezier(.16,1,.3,1)" });
    }
    live.textContent = t("demo.saidAdded", { name: name });
  }
  $("#save").addEventListener("click", save);
  fName.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); save(); } });
  $("#reset").addEventListener("click", function () {
    var from = total;
    clearUndo(); seed(); filter = "today"; list.scrollTop = 0; render(); count(totalEl, from, total);
    live.textContent = t("demo.saidReset");
  });

  paintText(); seed(); render(); totalEl.textContent = rupee(total);

  /* ---------- Feature loops run only on screen ---------- */
  $$(".tile").forEach(function (el) { watch(el, function (v) { el.classList.toggle("run", v); }, { threshold: .2 }); });

  /* ---------- Hero phone ---------- */
  var ht = $("#htotal"), rows = $$("#hphone .hr"), hOn = false, hTimer = 0, at = 0, hSum = D.total;
  ht.textContent = rupee(hSum);
  function beat() {
    clearTimeout(hTimer);
    if (!hOn || document.hidden) return;
    if (at < rows.length) {
      var add = +rows[at].getAttribute("data-amt");
      rows[at].classList.add("on"); count(ht, hSum, hSum + add); hSum += add; at++;
      hTimer = setTimeout(beat, at === rows.length ? 3200 : 1250);
    } else {
      rows.forEach(function (r) { r.classList.remove("on"); });
      count(ht, hSum, D.total); hSum = D.total; at = 0;
      hTimer = setTimeout(beat, 2000);
    }
  }
  if (calm) { rows.slice(0, 2).forEach(function (r) { r.classList.add("on"); hSum += +r.getAttribute("data-amt"); }); ht.textContent = rupee(hSum); }
  else {
    watch($("#hphone"), function (v) {
      hOn = v; $(".hero").classList.toggle("off", !v);
      clearTimeout(hTimer); if (v) hTimer = setTimeout(beat, 1300);
    });
    document.addEventListener("visibilitychange", function () { clearTimeout(hTimer); if (!document.hidden && hOn) hTimer = setTimeout(beat, 800); });
  }

  /* Pointer tilt and magnetic button: desktop only. */
  if (desktop && !calm) {
    var tilt = $("#tilt"), tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    var ease = function () {
      cx += (tx - cx) * .08; cy += (ty - cy) * .08;
      tilt.style.transform = "rotateX(" + (8 - cy * 12) + "deg) rotateY(" + (-26 + cx * 20) + "deg) rotateZ(5deg)";
      raf = Math.abs(tx - cx) + Math.abs(ty - cy) > .002 ? requestAnimationFrame(ease) : 0;
    };
    $(".hero").addEventListener("pointermove", function (e) {
      if (innerWidth < 900) return;
      tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5;
      if (!raf) raf = requestAnimationFrame(ease);
    }, { passive: true });
    $$(".magnet").forEach(function (b) {
      b.style.transition = "transform .5s cubic-bezier(.16,1,.3,1)";
      var box = null;
      b.addEventListener("pointerenter", function () { b.style.transform = ""; box = b.getBoundingClientRect(); });
      b.addEventListener("pointermove", function (e) {
        if (!box) return;
        b.style.transform = "translate(" + (e.clientX - box.left - box.width / 2) * .16 + "px," + (e.clientY - box.top - box.height / 2) * .3 + "px)";
      });
      b.addEventListener("pointerleave", function () { box = null; b.style.transform = ""; });
    });
  }

  /* ---------- Scroll scenes. GSAP is optional: without it the page is simply still. ---------- */
  var CDN = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/";
  function load(file, sri, next) {
    var s = document.createElement("script");
    s.src = CDN + file; s.integrity = sri; s.crossOrigin = "anonymous"; s.onload = next;
    document.head.appendChild(s);
  }
  function scenes() {
    var gsap = window.gsap, ST = window.ScrollTrigger;
    if (!gsap || !ST) return;
    gsap.registerPlugin(ST);
    var below = function (el) { return el.getBoundingClientRect().top >= innerHeight - 80; };

    /* 2. Register becomes phone. Skipped if the visitor has already reached it. */
    var prob = $("#problem");
    if (below(prob)) {
      root.classList.add("motion");
      var tl = gsap.timeline({ defaults: { ease: "power2.inOut" }, scrollTrigger: { trigger: prob, start: "top top", end: "bottom bottom", scrub: .4 } });
      var ink = function (s, pos, d) {
        tl.fromTo(s, { xPercent: -101 }, { xPercent: 0, duration: d, stagger: d * .42, ease: "none" }, pos);
        tl.fromTo($$(".scr > span").filter(function (x) { return s.indexOf(x.parentNode) > -1; }), { xPercent: 101 }, { xPercent: 0, duration: d, stagger: d * .42, ease: "none" }, pos);
      };
      var caps = $$(".caps p");
      gsap.set(caps.slice(1), { opacity: 0, y: 18 });
      gsap.set(".l1", { z: 2 }); gsap.set(".l2", { z: 1 }); gsap.set(".pr", { z: 0 });
      gsap.set(".clean", { opacity: 0, scale: .82, rotateY: 40 });
      ink($$(".pl .scr"), 0, .3); ink($$(".l1 .page:first-child .scr"), .5, .3);
      tl.fromTo(".pl .smudge, .l1 .smudge", { opacity: 0, scale: .6 }, { opacity: .24, scale: 1, duration: .5, stagger: .2 }, 1.2)
        .to(caps[0], { opacity: 0, y: -18, duration: .25 }, 1.8).to(caps[1], { opacity: 1, y: 0, duration: .25 }, 2)
        .to(".l1", { rotateY: -180, z: 1, duration: .9 }, 1.8)
        .fromTo(".ring", { opacity: 0, scale: 1.3 }, { opacity: .45, scale: 1, duration: .2 }, 2.5)
        .to(".l2", { rotateY: -180, z: 2, duration: .9 }, 2.7)
        .to(".pr", { rotateY: -180, z: 3, duration: .9 }, 3.5)
        .to(caps[1], { opacity: 0, y: -18, duration: .25 }, 3.7).to(caps[2], { opacity: 1, y: 0, duration: .25 }, 4)
        .to(".book", { xPercent: 25, rotateY: 14, duration: .9 }, 3.5)
        .to(".book", { scaleX: .55, scaleY: .9, rotateY: 80, duration: .5, ease: "power2.in" }, 4.4)
        .to(".book", { opacity: 0, duration: .12, ease: "none" }, 4.8)
        .to(".clean", { opacity: 1, duration: .12, ease: "none" }, 4.82)
        .to(".clean", { scale: 1, rotateY: 0, duration: .6, ease: "power2.out" }, 4.82)
        .fromTo(".clean .hr", { opacity: 0, x: 24 }, { opacity: 1, x: 0, duration: .25, stagger: .08, ease: "power2.out" }, 5)
        .to({}, { duration: .6 });
    }

    /* Staggered reveals, only for things the visitor has not seen yet. */
    var hidden = $$(".rv, .step > div, .qs details").filter(below);
    gsap.set(hidden, { opacity: 0, y: 34 });
    ST.batch(hidden, {
      start: "top 92%", once: true,
      onEnter: function (els) { gsap.to(els, { opacity: 1, y: 0, duration: .9, ease: "expo.out", stagger: .08, clearProps: "transform,opacity" }); }
    });
    /* Never leave something hidden when it is reached by keyboard. */
    document.addEventListener("focusin", function (e) {
      var h = e.target.closest && e.target.closest(".rv, .qs details");
      if (h) gsap.set(h, { opacity: 1, y: 0 });
    });

    /* 5. The sample site scrolls inside its frames. */
    $$(".mocks .view").forEach(function (v) {
      var m = $(".m", v);
      gsap.fromTo(m, { y: 0 }, { y: function () { return Math.min(0, v.clientHeight - m.offsetHeight); }, ease: "none", scrollTrigger: { trigger: ".mocks", start: "top 60%", end: "bottom 45%", scrub: true, invalidateOnRefresh: true } });
    });

    /* 6. The line draws itself. */
    gsap.fromTo(".track i", { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: ".steps", start: "top 70%", end: "bottom 70%", scrub: true } });

    /* 9. Closing line. */
    var end = $("#end");
    if (below(end)) {
      gsap.fromTo(".end .rise .v", { yPercent: 60 }, { yPercent: 0, ease: "none", scrollTrigger: { trigger: end, start: "top bottom", end: "bottom bottom", scrub: true } });
      ST.create({ trigger: end, start: "top 60%", once: true, onEnter: function () {
        gsap.fromTo($$(".end .w > span"), { yPercent: 104 }, { yPercent: 0, duration: 1, ease: "expo.out", stagger: .12, clearProps: "transform" });
      } });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { ST.refresh(); });
  }
  var saver = navigator.connection && navigator.connection.saveData;
  if (!calm && !saver) {
    var start = function () {
      load("gsap.min.js", "sha512-7eHRwcbYkK4d9g/6tD/mhkf++eoTHwpNM9woBxtPUBWm67zeAfFC+HrdoE2GanKeocly/VxeLvIqwvCdk7qScg==", function () {
        load("ScrollTrigger.min.js", "sha512-onMTRKJBKz8M1TnqqDuGBlowlH0ohFzMXYRNebz+yOcc5TQr/zAKsthzhuv0hiyUKEiQEQXEynnXCvNTOk50dg==", function () {
          try { scenes(); } catch (e) {
            root.classList.remove("motion");
            $$(".rv, .step > div, .qs details, .book, .clean, .caps p").forEach(function (el) { el.style.opacity = ""; el.style.transform = ""; });
          }
        });
      });
    };
    if (document.readyState === "complete") start(); else addEventListener("load", start);
  }
})();
