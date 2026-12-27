/* Dossier de projet : réponses enregistrées au fil de l'eau, fichiers envoyés en morceaux.
   Le lien secret est après le # : il n'est jamais transmis au serveur dans l'adresse. */
(function () {
  'use strict';
  var app = document.getElementById('app'), etat = document.getElementById('etat');
  var token = (location.hash.match(/[a-f0-9]{40}/) || [''])[0];
  var lit = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var ecrit = function (k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  if (!token) token = lit('cadeau-dossier') || '';
  var API = '/api/dossier/' + token, ATTENTE = 'dossier-attente-' + token.slice(0, 12);
  var D = null, vue = null, attente = {}, minuteur, enCours = false, essais = 0, file = [], envoiActif = false, numero = 0;
  var dernier = false; // réponse ou fichier ajouté pendant cette visite

  // ---- petits outils ----
  function el(n, a) {
    var e = document.createElement(n), i, k;
    for (k in a || {}) { if (k === 'texte') e.textContent = a[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), a[k]); else if (a[k] === true) e.setAttribute(k, ''); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k]); }
    for (i = 2; i < arguments.length; i++) if (arguments[i]) e.appendChild(typeof arguments[i] === 'string' ? document.createTextNode(arguments[i]) : arguments[i]);
    return e;
  }
  var taille = function (o) { return o < 1048576 ? Math.max(1, Math.round(o / 1024)) + ' Ko' : (o / 1048576).toFixed(1).replace('.', ',') + ' Mo'; };
  var dit = function (t, souci) { etat.textContent = t; etat.classList.toggle('souci', !!souci); };
  function api(chemin, methode, corps) {
    var stop = window.AbortController ? new AbortController() : null, m = stop && setTimeout(function () { stop.abort(); }, 30000);
    return fetch(API + chemin, { method: methode || 'GET', headers: corps ? { 'Content-Type': 'application/json' } : {}, body: corps ? JSON.stringify(corps) : undefined, signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { clearTimeout(m); if (!r.ok || !d.ok) { var e = new Error(d.error || 'Erreur'); e.code = r.status; throw e; } return d; }); }, function (e) { clearTimeout(m); throw e; });
  }

  // ---- réponses : gardées sur le téléphone tant que le serveur ne les a pas ----
  function change(id, v) {
    D.answers[id] = v; attente[id] = v; dernier = true; essais = 0; ecrit(ATTENTE, JSON.stringify(attente)); dit('Enregistrement…');
    clearTimeout(minuteur); minuteur = setTimeout(sauve, 900);
  }
  function sauve() {
    clearTimeout(minuteur);
    if (enCours) return enCours;
    var lot = attente; if (!Object.keys(lot).length) return Promise.resolve(true);
    attente = {};
    enCours = api('', 'PUT', { changes: lot }).then(function () {
      enCours = false; essais = 0; ecrit(ATTENTE, Object.keys(attente).length ? JSON.stringify(attente) : null);
      if (Object.keys(attente).length) return sauve();
      dit('Enregistré ✓'); return true;
    }, function (e) {
      enCours = false; Object.keys(lot).forEach(function (k) { if (!(k in attente)) attente[k] = lot[k]; }); ecrit(ATTENTE, JSON.stringify(attente));
      if (e.code === 409) { location.reload(); return false; }
      dit('Pas de réseau : tes réponses sont gardées sur ton téléphone', true);
      minuteur = setTimeout(sauve, Math.min(60000, 4000 * Math.pow(2, essais++))); return false;
    });
    return enCours;
  }
  addEventListener('online', function () { essais = 0; sauve(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && D) sauve(); });
  addEventListener('beforeunload', function (e) { if (file.some(function (f) { return !f.erreur; })) { e.preventDefault(); e.returnValue = ''; } });

  // ---- avancement ----
  function plein(id) {
    var c = null; D.parties.forEach(function (p) { p.champs.forEach(function (x) { if (x.id === id) c = x; }); });
    if (c && c.type === 'fichiers') return D.files.some(function (f) { return f.slot === id; });
    return !!(D.answers[id] && D.answers[id].length);
  }
  function bilan(p) {
    var manque = p.champs.some(function (c) { return c.cle && !plein(c.id) && !(c.ou && plein(c.ou)); });
    return !manque ? 'ok' : p.champs.some(function (c) { return plein(c.id); }) ? 'encours' : 'vide';
  }
  var ETATS = { ok: '✓ Prêt', encours: 'En cours', vide: 'À remplir' };

  // ---- envoi des fichiers ----
  // Les photos de téléphone sont réduites à 2560 px : assez pour un site, et beaucoup moins de données à payer.
  function allege(f) {
    if (!/^image\/jpe?g$/.test(f.type) || f.size < 1500000 || !window.createImageBitmap) return Promise.resolve(f);
    return createImageBitmap(f, { imageOrientation: 'from-image' }).then(function (b) {
      var k = Math.min(1, 2560 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); if (b.close) b.close();
      return new Promise(function (ok) { c.toBlob(function (n) { ok(n && n.size < f.size ? n : f); }, 'image/jpeg', .88); });
    }).catch(function () { return f; });
  }
  function morceau(x, blob, url, avance) {
    return new Promise(function (ok, non) {
      var r = new XMLHttpRequest(); x.requete = r; r.open('PUT', url); r.timeout = 300000; r.setRequestHeader('Content-Type', 'application/octet-stream');
      r.upload.onprogress = function (e) { avance(e.loaded); };
      r.onload = function () { var d = {}; try { d = JSON.parse(r.responseText); } catch (e) {} if (r.status === 200 && d.ok) ok(d); else { var e = new Error(d.error || ''); e.code = r.status; non(e); } };
      r.onerror = r.ontimeout = function () { non(new Error('reseau')); }; r.onabort = function () { var e = new Error('annule'); e.code = 499; non(e); }; r.send(blob);
    });
  }
  function encore(f, x, n) { // réessaie après une coupure, sans repartir de zéro
    return f().catch(function (e) {
      if (x.annule || (e.code >= 400 && e.code < 500) || n <= 0) throw e;
      x.note = 'Connexion coupée, on réessaie…'; dessineFichier(x);
      return new Promise(function (ok) { setTimeout(ok, (6 - n) * 2500); }).then(function () { return encore(f, x, n - 1); });
    });
  }
  function ajoute(slot, liste) {
    Array.prototype.forEach.call(liste, function (f) {
      var x = { n: ++numero, slot: slot, name: f.name, size: f.size, f: f, part: 0 };
      if (f.size > 100 * 1048576) { x.erreur = 'Trop lourd : 100 Mo maximum'; x.fini = true; } else if (!f.size) { x.erreur = 'Ce fichier est vide'; x.fini = true; }
      file.push(x); dessineFichier(x);
    });
    suivant();
  }
  function suivant() {
    if (envoiActif) return;
    var x = file.filter(function (y) { return !y.erreur; })[0];
    if (!x) return;
    envoiActif = x.actif = true; var base = null, etags = [], mime = x.f.type || 'application/octet-stream';
    (/^(photos|avis)$/.test(x.slot) ? allege(x.f) : Promise.resolve(x.f)).then(function (b) {
      x.size = b.size; x.blob = b; var infos = { slot: x.slot, name: x.name, size: b.size, mime: mime };
      return encore(function () { return api('/files/start', 'POST', infos); }, x, 5);
    }).then(function (s) {
      base = s; var total = Math.ceil(x.blob.size / s.partSize), k = 0;
      return (function boucle() {
        if (x.annule) { var e = new Error('annule'); e.code = 499; throw e; }
        if (k >= total) return;
        var debut = k * s.partSize, bout = x.blob.slice(debut, debut + s.partSize), n = k + 1;
        return encore(function () {
          return morceau(x, bout, API + '/files/part?key=' + encodeURIComponent(s.key) + '&uploadId=' + encodeURIComponent(s.uploadId) + '&part=' + n, function (o) { x.note = ''; x.part = Math.min(.99, (debut + o) / x.blob.size); dessineFichier(x); });
        }, x, 5).then(function (d) { etags.push({ partNumber: d.partNumber, etag: d.etag }); k++; return boucle(); });
      })();
    }).then(function () {
      return encore(function () { return api('/files/complete', 'POST', { key: base.key, uploadId: base.uploadId, parts: etags, slot: x.slot, name: x.name, mime: mime }); }, x, 5);
    }).then(function (d) {
      dernier = true; retire(x); D.files.push(d.file); dessineFichier(d.file);
      if (x.annule) supprime(d.file); else dit('Fichier envoyé ✓');
    }, function (e) {
      if (base) api('/files/abort', 'POST', { key: base.key, uploadId: base.uploadId }).catch(function () {});
      if (x.annule) retire(x); else { x.erreur = e.code >= 400 && e.code < 500 ? e.message : 'L’envoi n’est pas passé'; x.fini = e.code === 413; x.part = 0; dessineFichier(x); }
    }).then(function () { envoiActif = x.actif = false; suivant(); });
  }
  function retire(x) { file = file.filter(function (y) { return y !== x; }); var l = ligne(x); if (l) l.remove(); }
  function supprime(f) {
    return api('/files/' + f.id, 'DELETE').then(function () { D.files = D.files.filter(function (y) { return y !== f; }); var l = ligne(f); if (l) l.remove(); dit('Fichier retiré'); }, function () { dit('Le fichier n’a pas pu être retiré. Réessaie.', true); });
  }
  var cleLigne = function (x) { return x.id ? 'f' + x.id : 'x' + x.n; };
  var ligne = function (x) { return document.getElementById(cleLigne(x)); };
  function dessineFichier(x) {
    var ul = document.getElementById('l-' + x.slot); if (!ul) return;
    var vieux = ligne(x), ext = (x.name.split('.').pop() || '').slice(0, 4).toUpperCase();
    if (vieux && !x.id && !x.erreur && vieux.className === '') { // en cours : on ne touche qu'à la barre, le bouton reste utilisable
      vieux.querySelector('small').textContent = x.note || Math.round(x.part * 100) + ' %'; vieux.querySelector('.monte i').style.width = x.part * 100 + '%'; return;
    }
    var img = x.id && /^image\/(png|jpe?g|gif|webp|avif)$/.test(x.mime_type);
    var li = el('li', { id: cleLigne(x), 'class': x.erreur ? 'rate' : '' },
      img ? el('img', { src: API + '/files/' + x.id, alt: '', loading: 'lazy' }) : el('span', { 'class': 'genre', 'aria-hidden': 'true', texte: ext }),
      el('span', {}, el('b', { texte: x.name }), el('small', { texte: x.erreur || (x.id ? taille(x.size) + ' · envoyé ✓' : x.part ? Math.round(x.part * 100) + ' %' : 'En attente') })),
      el('span', {}, x.erreur && !x.fini ? el('button', { type: 'button', 'class': 'lien', texte: 'Réessayer', onclick: function () { x.erreur = ''; dessineFichier(x); suivant(); } }) : null, ' ',
        el('button', { type: 'button', 'class': 'lien', 'aria-label': 'Retirer ' + x.name, texte: 'Retirer', onclick: function () { if (x.id) { supprime(x); return; } if (!x.actif) return retire(x); x.annule = true; if (x.requete) x.requete.abort(); } })),
      !x.id && !x.erreur ? el('span', { 'class': 'monte' }, el('i')) : null);
    if (vieux) ul.replaceChild(li, vieux); else ul.appendChild(li);
  }

  // ---- un champ ----
  function champ(c, p) {
    var libre = !c.cle && !p.champs.some(function (x) { return x.ou === c.id; }) ? el('em', { texte: ' facultatif' }) : null;
    var v = D.answers[c.id], id = 'c-' + c.id, aide = c.aide ? el('p', { 'class': 'aide', id: 'a-' + c.id, texte: c.aide }) : null, desc = aide ? aide.id : null;
    if (c.type === 'text' || c.type === 'long') {
      var i = c.type === 'long' ? el('textarea', { id: id, rows: 4, maxlength: 4000, placeholder: c.ex, 'aria-describedby': desc }) : el('input', { id: id, maxlength: 400, placeholder: c.ex, 'aria-describedby': desc, type: 'text', inputmode: /^(tel|wa)_/.test(c.id) ? 'tel' : /^email/.test(c.id) ? 'email' : null });
      i.value = v || ''; i.addEventListener('input', function () { change(c.id, i.value); });
      return el('div', { 'class': 'champ' }, el('label', { 'for': id }, c.label, libre), aide, i);
    }
    var titre = el('p', { 'class': 'label', id: 't-' + c.id }, c.label, libre);
    if (c.type === 'fichiers') {
      var inp = el('input', { type: 'file', multiple: true, accept: c.accept, 'aria-labelledby': 't-' + c.id, 'aria-describedby': desc, onchange: function () { ajoute(c.id, inp.files); inp.value = ''; } });
      var z = el('div', { 'class': 'depot', ondragover: function (e) { e.preventDefault(); z.classList.add('survol'); }, ondragleave: function () { z.classList.remove('survol'); }, ondrop: function (e) { e.preventDefault(); z.classList.remove('survol'); ajoute(c.id, e.dataTransfer.files); } }, el('u', { 'aria-hidden': 'true', texte: '+' }), el('span', { texte: c.id === 'photos' ? 'Choisir mes photos' : 'Choisir un fichier' }), inp);
      return el('div', { 'class': 'champ', role: 'group', 'aria-labelledby': 't-' + c.id }, titre, aide, z, el('ul', { 'class': 'fichiers', id: 'l-' + c.id }));
    }
    var multi = c.type === 'plusieurs', b = el('div', { 'class': 'choix' });
    c.choix.forEach(function (o) {
      var x = el('input', { type: multi ? 'checkbox' : 'radio', name: c.id, value: o }); x.checked = multi ? (v || []).indexOf(o) >= 0 : v === o;
      x.addEventListener('change', function () { change(c.id, multi ? Array.prototype.map.call(b.querySelectorAll(':checked'), function (y) { return y.value; }) : o); });
      b.appendChild(el('label', {}, x, el('span', { texte: o })));
    });
    return el('div', { 'class': 'champ', role: multi ? 'group' : 'radiogroup', 'aria-labelledby': 't-' + c.id }, titre, aide, b);
  }

  // ---- écrans ----
  function pose() { app.textContent = ''; for (var i = 0; i < arguments.length; i++) if (arguments[i]) app.appendChild(arguments[i]); }
  function va(id, sansHistorique) {
    vue = id; if (!sansHistorique) history.pushState({ v: id }, '', '#' + token);
    id ? ecranPartie(id) : accueil(); scrollTo(0, 0); var h = app.querySelector('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  addEventListener('popstate', function (e) {
    var t = (location.hash.match(/[a-f0-9]{40}/) || [''])[0]; if (t && t !== token) return location.reload();
    if (D && !D.espace) va(e.state && e.state.v || null, true);
  });

  function accueil(alerte) {
    var prets = D.parties.filter(function (p) { return bilan(p) === 'ok'; }).length, reste = D.parties.filter(function (p) { return bilan(p) !== 'ok'; }), tout = !reste.length, noms = reste.map(function (p) { return '« ' + p.titre + ' »'; }).join(', ');
    var ajouts = D.envoye && D.modifie && D.modifie > D.envoye;
    var premier = reste[0], bas;
    if (D.envoye) bas = el('section', { 'class': 'boite jaune' }, el('h2', { texte: 'Ton dossier est arrivé.' }), el('p', { texte: 'On étudie tes réponses et tes fichiers. Ensuite, on ouvre ton espace client : tu y suis ton projet et tu échanges avec nous.' + (D.email ? ' On te prévient par email à ' + D.email + '.' : ' Garde le lien de cette page : il t’y conduira.') }),
      ajouts || dernier ? el('button', { type: 'button', 'class': 'achat', texte: 'Envoyer mes ajouts', onclick: envoyer }) : el('p', { texte: tout ? 'Tu as oublié quelque chose ? Ouvre une partie et ajoute-le.' : 'Pour qu’on commence plus vite, complète encore : ' + noms + '.' }));
    else bas = el('section', { 'class': 'boite' + (tout ? ' jaune' : '') }, el('h2', { texte: tout ? 'Tout est prêt.' : 'Envoie ton dossier' }),
      el('p', { texte: tout ? 'Envoie-nous ton dossier. Tu pourras encore ajouter des choses après.' : (prets ? 'Il reste : ' + noms : 'Il y a ' + D.parties.length + ' parties courtes') + '. Tu peux aussi envoyer maintenant et compléter plus tard.' }),
      el('div', { 'class': 'actions' }, premier ? el('button', { type: 'button', 'class': 'achat', texte: prets ? 'Continuer' : 'Commencer', onclick: function () { va(premier.id); } }) : null,
        el('button', { type: 'button', 'class': tout ? 'achat' : 'lien', texte: tout ? 'Envoyer mon dossier' : 'Envoyer comme ça', onclick: envoyer })));
    var h = el('h1', { texte: 'Ton dossier de projet' });
    pose(D.entreprise ? el('div', { 'class': 'eyebrow', texte: D.entreprise }) : null, h, el('p', { 'class': 'chapo', texte: (D.prenom ? D.prenom + ', d' : 'D') + 'onne-nous tout ce qu’il faut pour créer ton site et ton outil. Commence par la partie que tu veux. Tout s’enregistre, tu peux t’arrêter et revenir.' }),
      el('div', { 'class': 'jauge' }, el('div', { 'class': 'barre', 'aria-hidden': 'true' }, el('i', { style: 'width:' + prets / D.parties.length * 100 + '%' })), el('b', { texte: prets + ' sur ' + D.parties.length })),
      alerte ? el('p', { 'class': 'alerte', role: 'alert', texte: alerte }) : null, D.envoye ? bas : null,
      (function () { var ul = el('ul', { 'class': 'parties' }); D.parties.forEach(function (p) { var b = bilan(p); ul.appendChild(el('li', {}, el('button', { type: 'button', 'class': 'partie', onclick: function () { va(p.id); } }, el('strong', { texte: p.titre }), el('span', { 'class': 'marque ' + b, texte: ETATS[b] }), el('small', { texte: p.intro })))); }); return ul; })(),
      D.envoye ? null : bas,
      el('p', { 'class': 'micro' }, 'On utilise tes réponses et tes fichiers seulement pour ton projet. ', D.email ? 'Le lien de ce dossier est aussi dans tes emails.' : ''));
  }

  function ecranPartie(id) {
    var k = 0; D.parties.forEach(function (p, i) { if (p.id === id) k = i; });
    var p = D.parties[k], n = D.parties[k + 1];
    var carte = el('div', { 'class': 'carte light' }, el('p', { 'class': 'avance', texte: 'Partie ' + (k + 1) + ' sur ' + D.parties.length }), el('h1', { texte: p.titre }), el('p', { 'class': 'intro', texte: p.intro }));
    p.champs.forEach(function (c) { carte.appendChild(champ(c, p)); });
    carte.appendChild(el('div', { 'class': 'actions' }, el('button', { type: 'button', 'class': 'retour', texte: 'Voir tout', onclick: function () { sauve(); va(null); } }), el('button', { type: 'button', 'class': 'achat', texte: n ? 'Continuer' : 'Terminer', onclick: function () { sauve(); va(n ? n.id : null); } })));
    carte.appendChild(el('p', { 'class': 'petit', texte: 'Tu ne sais pas ? Laisse vide et continue. On verra ensemble.' }));
    pose(el('p', {}, el('button', { type: 'button', 'class': 'lien', texte: '← Mon dossier', onclick: function () { sauve(); va(null); } })), carte);
    D.files.concat(file).forEach(dessineFichier);
  }

  function envoyer(e) {
    if (file.some(function (f) { return !f.erreur; })) return accueil('Des fichiers sont encore en cours d’envoi. Attends qu’ils soient passés.');
    var b = e.currentTarget; b.disabled = true; b.textContent = 'Envoi…';
    Promise.resolve(sauve()).then(function (ok) { if (ok === false) throw new Error(); return api('/submit', 'POST', {}); })
      .then(function (d) { D.envoye = D.modifie = d.envoye; dernier = false; dit(''); va(null, true); }, function () { accueil('L’envoi n’est pas passé. Tes réponses sont gardées : vérifie ta connexion et réessaie.'); });
  }

  function perdu(titre, texte) {
    var i = el('input', { id: 'mail', type: 'email', autocomplete: 'email', required: true }), m = el('p', { role: 'status' });
    var f = el('form', { onsubmit: function (e) {
      e.preventDefault(); if (!/^\S+@\S+\.\S{2,}$/.test(i.value.trim())) { m.textContent = 'Cette adresse email semble incomplète.'; i.focus(); return; }
      m.textContent = 'Envoi…'; fetch('/api/dossier/lien', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: i.value.trim() }) }).then(function (r) { if (!r.ok) throw 0; m.textContent = 'Si un dossier existe avec cette adresse, son lien arrive dans ta boîte. Regarde aussi dans les spams.'; }).catch(function () { m.textContent = 'La demande n’est pas passée. Réessaie.'; });
    }, novalidate: true }, el('div', { 'class': 'champ' }, el('label', { 'for': 'mail', texte: 'Ton email' }), i), el('button', { 'class': 'achat', texte: 'Recevoir mon lien' }), m);
    pose(el('h1', { texte: titre }), el('p', { 'class': 'chapo', texte: texte }), el('div', { 'class': 'boite light' }, f), el('p', {}, el('a', { href: '/cadeau/#projet', texte: 'Je n’ai pas encore de dossier : décrire mon projet' })));
  }

  // ---- ouverture ----
  function ouvre() {
    if (!token) return perdu('Retrouve ton dossier', 'Écris l’email que tu as donné : on t’envoie le lien.');
    api('').then(function (d) {
      D = d; ecrit('cadeau-dossier', token);
      if (location.hash.indexOf(token) < 0) history.replaceState(null, '', '#' + token);
      if (d.espace) { ecrit(ATTENTE, null); return pose(el('h1', { texte: 'Ton espace client est ouvert' }), el('p', { 'class': 'chapo', texte: 'Tes réponses et tes fichiers y sont déjà. C’est là que tu suis ton projet, que tu envoies des fichiers et que tu nous écris.' }), el('a', { 'class': 'achat', href: d.espace, texte: 'Ouvrir mon espace' })); }
      try { attente = JSON.parse(lit(ATTENTE) || '{}') || {}; } catch (e) { attente = {}; }
      Object.keys(attente).forEach(function (k) { D.answers[k] = attente[k]; }); if (Object.keys(attente).length) sauve();
      history.replaceState({ v: null }, '', '#' + token); va(null, true);
    }, function (e) {
      if (e.code === 404) { if (lit('cadeau-dossier') === token) ecrit('cadeau-dossier', null); return perdu('Ce lien ne marche pas', 'Il est peut-être coupé. Écris l’email que tu as donné : on te renvoie le bon.'); }
      pose(el('h1', { texte: 'Pas de connexion' }), el('p', { 'class': 'chapo', texte: 'Ton dossier n’a pas pu s’ouvrir. Tes réponses ne sont pas perdues.' }), el('button', { type: 'button', 'class': 'achat', texte: 'Réessayer', onclick: ouvre }));
    });
  }
  ouvre();
})();
