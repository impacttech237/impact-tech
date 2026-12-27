/* Page /cadeau : fin d'offre, première étape du formulaire (coordonnées) ; la suite est dans dossier/dossier.js, suivi Meta. */
(function () {
  'use strict';
  var FIN = Date.parse('2027-01-15T23:59:59+01:00'); // minuit à Douala
  var WA = 'https://wa.me/237653395694?text=';
  var PIXEL_ID = '4609157669302750'; // même pixel que /livre
  var CLE = 'cadeau-brouillon';
  var $ = function (id) { return document.getElementById(id); };
  var tous = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ---- offre en cours ou terminée ----
  var ouverte = Date.now() <= FIN;
  tous('[data-offre]').forEach(function (e) { e.hidden = !ouverte; });
  tous('[data-fini]').forEach(function (e) { e.hidden = ouverte; });
  if (ouverte) {
    var j = Math.floor((FIN - Date.now()) / 864e5);
    $('reste').textContent = j > 1 ? ' · plus que ' + j + ' jours' : j === 1 ? ' · plus qu’un jour' : ' · dernier jour';
  } else document.title = 'Site web + outil de gestion | Impact Tech';

  // ---- suivi Meta, seulement sur le vrai site ----
  if (/(^|\.)impacttech237\.com$/.test(location.hostname)) {
    !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0;
      t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', PIXEL_ID); window.fbq('track', 'PageView');
  }
  var suivi = function (n) { if (window.fbq) window.fbq('track', n, { content_name: 'Offre site + outil' }); };

  // ---- formulaire ----
  var form = $('form'), envoi = false;
  var MSG = { nom: 'Écris ton nom.', tel: 'Écris un numéro de téléphone complet.', entreprise: 'Écris le nom de ton entreprise.', metier: 'Dis-nous ton métier.', ville: 'Écris ta ville et ton pays.', email: 'Cette adresse email semble incomplète.' };
  var val = function (k) { return (form.elements[k].value || '').trim(); };

  function bon(c) {
    var v = c.value.trim();
    if (c.name === 'tel') { var d = v.replace(/\D/g, ''); return d.length >= 8 && d.length <= 15; }
    if (c.name === 'email') return /^\S+@\S+\.\S{2,}$/.test(v);
    return !c.required || !!v;
  }
  function marque(c) {
    var ok = bon(c), e = $('e-' + c.name);
    if (!e) return ok;
    c.setAttribute('aria-invalid', String(!ok)); if (!c.hasAttribute('aria-describedby')) c.setAttribute('aria-describedby', e.id); e.textContent = ok ? '' : MSG[c.name];
    return ok;
  }
  var champs = function (f) { return tous('input:not([type=checkbox]):not([type=radio]),textarea', f); };

  window.Projet.coordonnees = function (oui) { form.hidden = !oui; $('app').hidden = oui; if (oui) { form.parentNode.scrollIntoView({ block: 'start' }); form.querySelector('legend').focus({ preventScroll: true }); } };

  // brouillon : rien n'est perdu si la page se recharge ou si le réseau coupe
  function garde() { try { var o = {}; new FormData(form).forEach(function (v, k) { if (k !== 'piege') (o[k] = o[k] || []).push(v); }); localStorage.setItem(CLE, JSON.stringify(o)); } catch (e) {} }
  try {
    var b = JSON.parse(localStorage.getItem(CLE) || 'null');
    if (b) Object.keys(b).forEach(function (k) { tous('[name="' + k + '"]', form).forEach(function (i) { if (/checkbox|radio/.test(i.type)) i.checked = b[k].indexOf(i.value) >= 0; else i.value = b[k][0]; }); });
  } catch (e) {}
  form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') marque(e.target); garde(); });
  form.addEventListener('change', garde);

  function resume() {
    var u = new URLSearchParams(location.search), src = [u.get('utm_source'), u.get('utm_campaign')].filter(Boolean).join(' / ');
    return [['Métier', val('metier')], ['Ville et pays', val('ville')], ['Vient de', src.slice(0, 120)]]
      .filter(function (l) { return l[1]; }).map(function (l) { return l[0] + ' : ' + l[1]; }).join('\n');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (envoi) return;
    var faux = champs(form).filter(function (c) { return c.name !== 'piege' && !marque(c); });
    if (faux.length) { faux[0].focus(); return; }
    if (form.elements.piege.value) return;
    envoi = true; var bt = $('suite'); bt.disabled = true; bt.textContent = 'Un instant…'; $('alerte').hidden = true;
    var qui = { name: val('nom'), phone: val('tel'), email: val('email'), company: val('entreprise'), message: resume() }, suite;
    if (window.Projet.actif()) suite = window.Projet.corrige(qui);
    else {
      var stop = window.AbortController ? new AbortController() : null, minuteur = stop && setTimeout(function () { stop.abort(); }, 25000);
      qui.type = 'Site + outil de gestion'; qui.budget = ouverte ? 'Offre fin d’année : 150 000 FCFA (mise en ligne)' : 'Après l’offre : à chiffrer'; qui.dossier = {};
      // un second essai après une coupure reprend le projet déjà créé
      suite = (cree ? Promise.resolve(cree) : fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: stop ? stop.signal : undefined, body: JSON.stringify(qui) })
        .then(function (r) { return r.json().then(function (d) { clearTimeout(minuteur); if (!r.ok || !d.ok) throw new Error('refus'); suivi('Lead'); return cree = d.dossier || 'sans'; }); }))
        .then(function (t) {
          if (t === 'sans') { form.hidden = true; $('merci').hidden = false; $('merci').focus({ preventScroll: true }); return; }
          return window.Projet.demarre(t);
        });
    }
    suite.catch(function () {
      var a = $('alerte'); a.textContent = 'La connexion a coupé. Tes réponses sont gardées : réessaie.'; a.hidden = false;
    }).then(function () { envoi = false; bt.disabled = false; bt.textContent = 'Continuer'; });
  });
  var cree = null;
  window.Projet.reprend().then(function (oui) { if (oui) { form.hidden = true; $('app').hidden = false; } });

  // ---- comparaisons avant / après (même principe que /livre) ----
  var CAPS = { site: 'Avant : on cherche ton nom, rien ne sort. Après : tes clients te trouvent et t’écrivent, même la nuit.', gestion: 'Avant : une vente oubliée dans le cahier. Après : chaque vente est notée et le stock se met à jour, même hors connexion.' };
  var onglets = tous('.ba-tabs button'), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  onglets.forEach(function (b) { b.addEventListener('click', function () {
    onglets.forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    tous('.ba').forEach(function (x) { x.classList.toggle('on', x.id === 'ba-' + b.dataset.ba); }); $('ba-cap').textContent = CAPS[b.dataset.ba];
  }); });
  tous('.ba').forEach(function (el) {
    var i = el.querySelector('input'), fait = false, pose = function (v) { el.style.setProperty('--p', v + '%'); };
    i.addEventListener('input', function () { fait = true; pose(i.value); });
    if (calme || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (e, io) { if (!e[0].isIntersecting || fait) return; io.disconnect(); var s = null, touche = false; i.addEventListener('input', function () { touche = true; }, { once: true });
      requestAnimationFrame(function pas(t) { if (touche) return; s = s || t; var k = Math.min(1, (t - s) / 1600), v = 50 + Math.sin(k * Math.PI * 2) * 30 * (1 - k); pose(v); i.value = v; if (k < 1) requestAnimationFrame(pas); });
    }, { threshold: .5 }).observe(el);
  });

  // ---- bouton fixe sur téléphone : visible seulement si aucun autre bouton ni le formulaire ne l'est ----
  if ('IntersectionObserver' in window) {
    var vus = [], io = new IntersectionObserver(function (l) { l.forEach(function (x) { var k = vus.indexOf(x.target); if (x.isIntersecting && k < 0) vus.push(x.target); else if (!x.isIntersecting && k >= 0) vus.splice(k, 1); }); $('fixe').classList.toggle('vu', !vus.length); });
    [$('haut'), $('projet')].concat(tous('main .achat')).forEach(function (e) { io.observe(e); });
  }
})();
