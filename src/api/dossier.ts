/* ------------------------------------------------------------------
   /api/dossier/:token — dossier de projet d'un prospect (lien secret).
   GET              questions, réponses, fichiers
   PUT              enregistre seulement les réponses modifiées
   POST /submit     envoi à l'équipe (peut être refait après des ajouts)
   /files/*         dépôt en plusieurs parties, lecture, suppression
   POST /lien       renvoie par email le lien d'un dossier commencé
------------------------------------------------------------------- */
import { Hono } from "hono";
import { PARTIES, CHAMPS, manques, nettoie, texte } from "../lib/dossier";
import { MAX_PART_SIZE, abortMultipart, completeMultipart, createMultipart, fileKey, sanitizeFileName, streamObject, uploadPart } from "../lib/portal/files";
import { dossierUrl, notifyAdmin, portalUrl, sendDossierEmail } from "../lib/portal/mail";
import { clampText, clientIp, nowIso, parseJson, randomToken } from "../lib/portal/util";

const app = new Hono();
const PARTIE = 5 * 1024 * 1024; // minimum R2 : une partie perdue en 3G coûte peu
const MAX_FICHIER = 100 * 1024 * 1024;
const MAX_TOTAL = 600 * 1024 * 1024;
const MAX_NOMBRE = 80;
const MAX_PAR_IP = 20; // par heure ; large, car les opérateurs mobiles partagent les adresses

/* Crée le dossier d'une demande. Renvoie null si trop de créations. */
export async function creeDossier(c: any, requestId: number, reponses: any): Promise<string | null> {
  const ip = clientIp(c);
  if (ip) {
    const r = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM project_briefs WHERE ip = ? AND created_at > ?").bind(ip, new Date(Date.now() - 36e5).toISOString()).first();
    if ((r?.n || 0) >= MAX_PAR_IP) return null;
  }
  const propres = Object.fromEntries(Object.entries(nettoie(reponses)).filter(([, v]) => v !== null));
  const token = randomToken(20);
  const t = nowIso();
  await c.env.DB.prepare("INSERT INTO project_briefs (request_id, token, answers, created_at, updated_at, ip) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(requestId, token, JSON.stringify(propres), t, t, ip || null).run();
  return token;
}

const fail = (c: any, error: string, status: any = 400) => c.json({ ok: false, error }, status);

app.use("*", async (c, next) => {
  if (!c.env.DB) return fail(c, "Service indisponible", 503);
  await next();
  if (!c.req.path.includes("/files/")) c.res.headers.set("cache-control", "private, no-store");
});

app.post("/lien", async (c) => {
  const body = await c.req.json().catch(() => null);
  const email = clampText(body?.email, 200).toLowerCase();
  if (!/^\S+@\S+\.\S{2,}$/.test(email)) return fail(c, "Adresse email incomplète.");
  const limite = new Date(Date.now() - 5 * 6e4).toISOString();
  const b = await c.env.DB.prepare(
    "SELECT b.id, b.token, b.link_sent_at, r.name, r.email FROM project_briefs b JOIN contact_requests r ON r.id = b.request_id WHERE lower(r.email) = ? ORDER BY b.id DESC LIMIT 1"
  ).bind(email).first();
  if (b && (!b.link_sent_at || b.link_sent_at < limite)) {
    await c.env.DB.prepare("UPDATE project_briefs SET link_sent_at = ? WHERE id = ?").bind(nowIso(), b.id).run();
    c.executionCtx.waitUntil(sendDossierEmail(b, "lien"));
  }
  return c.json({ ok: true }); // même réponse que l'adresse existe ou non
});

async function charge(c: any) {
  const token = c.req.param("token");
  if (!/^[a-f0-9]{40}$/.test(token || "")) return null;
  return c.env.DB.prepare(
    `SELECT b.*, r.name, r.email, r.phone, r.company, r.converted_client_id, cl.slug, cl.access_token
     FROM project_briefs b JOIN contact_requests r ON r.id = b.request_id LEFT JOIN clients cl ON cl.id = r.converted_client_id
     WHERE b.token = ?`
  ).bind(token).first();
}
const fichiers = async (c: any, id: number) =>
  (await c.env.DB.prepare("SELECT id, slot, name, size, mime_type FROM brief_files WHERE brief_id = ? ORDER BY id").bind(id).all()).results || [];

/* Charge le dossier ; ecrire = refuse si l'espace client a pris le relais. */
const avec = (ecrire: boolean, f: (c: any, b: any) => Promise<Response>) => async (c: any) => {
  const b = await charge(c);
  if (!b) return fail(c, "Ce lien n’est pas valable.", 404);
  if (ecrire && b.converted_client_id) return fail(c, "Ton espace client est ouvert : continue là-bas.", 409);
  return f(c, b);
};
const touche = (c: any, id: number) => c.env.DB.prepare("UPDATE project_briefs SET updated_at = ? WHERE id = ?").bind(nowIso(), id).run();

app.get("/:token", avec(false, async (c, b) =>
  c.json({
    ok: true, parties: PARTIES, prenom: String(b.name || "").split(" ")[0], entreprise: b.company, email: b.email,
    answers: parseJson(b.answers, {}), files: await fichiers(c, b.id), envoye: b.submitted_at, modifie: b.updated_at,
    espace: b.converted_client_id && b.access_token ? portalUrl(b) : null,
  })
));

app.put("/:token", avec(true, async (c, b) => {
  const body = await c.req.json().catch(() => null);
  const ch = nettoie(body?.changes), q = body?.contact;
  // Retour à la première étape : la personne corrige ses coordonnées
  if (q) {
    const v = [clampText(q.name, 200), clampText(q.phone, 50), clampText(q.email, 200), clampText(q.company, 200), clampText(q.message, 5000)];
    if (!v[0] || v[1].replace(/\D/g, "").length < 8 || !/^\S+@\S+\.\S{2,}$/.test(v[2])) return fail(c, "Coordonnées incomplètes.");
    await c.env.DB.prepare("UPDATE contact_requests SET name = ?, phone = ?, email = ?, company = ?, message = COALESCE(NULLIF(?, ''), message) WHERE id = ?").bind(...v, b.request_id).run();
  }
  // json_patch fusionne dans la base : deux appareils ne s'écrasent pas (null efface la réponse)
  if (Object.keys(ch).length) await c.env.DB.prepare("UPDATE project_briefs SET answers = json_patch(answers, ?), updated_at = ? WHERE id = ?").bind(JSON.stringify(ch), nowIso(), b.id).run();
  return c.json({ ok: true });
}));

app.post("/:token/submit", avec(true, async (c, b) => {
  const files = await fichiers(c, b.id), answers = parseJson<any>(b.answers, {}), t = nowIso();
  // Deux appuis de suite : un seul email
  const res = await c.env.DB.prepare("UPDATE project_briefs SET submitted_at = ?, updated_at = ? WHERE id = ? AND (submitted_at IS NULL OR submitted_at < ?)")
    .bind(t, t, b.id, new Date(Date.now() - 6e4).toISOString()).run();
  if (res.meta.changes) {
    const reste = manques(answers, files);
    c.executionCtx.waitUntil(Promise.all([
      notifyAdmin({
        subject: `📁 Projet ${b.submitted_at ? "complété" : "reçu"} : ${b.company || b.name}`, title: b.submitted_at ? "Projet complété" : "Nouveau projet reçu",
        lines: [`${b.name} (${b.company || "sans nom d’entreprise"})`, `${files.length} fichier(s) envoyé(s)`, reste.length ? `À compléter : ${reste.map((m) => m.titre).join(", ")}` : "Tout l’essentiel est rempli",
          ...(answers.question ? [`Sa question : ${texte(answers.question)}`] : [])],
        cta: "Voir le dossier", url: new URL("/admin/", dossierUrl("")).toString(),
      }),
      b.submitted_at ? null : sendDossierEmail(b, "recu"),
    ]));
  }
  return c.json({ ok: true, envoye: t });
}));

/* ── Fichiers ── */
const prefixe = (b: any) => `dossiers/${b.id}/`;
const cleOk = (k: any, b: any) => typeof k === "string" && k.startsWith(prefixe(b)) && !k.includes("..");
const occupe = (c: any, id: number) => c.env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS s FROM brief_files WHERE brief_id = ?").bind(id).first();
const place = (o: any, size: number) => (o.n >= MAX_NOMBRE ? `Tu as déjà envoyé ${MAX_NOMBRE} fichiers.` : o.s + size > MAX_TOTAL ? "Ton dossier est plein. Supprime des fichiers lourds." : "");

app.post("/:token/files/start", avec(true, async (c, b) => {
  if (!c.env.MEDIA) return fail(c, "Stockage indisponible", 503);
  const body = await c.req.json().catch(() => null);
  const f = Object.hasOwn(CHAMPS, body?.slot || "") ? CHAMPS[body.slot] : null, size = Number(body?.size || 0);
  if (f?.type !== "fichiers") return fail(c, "Emplacement inconnu");
  if (!(size > 0)) return fail(c, "Ce fichier est vide.");
  if (size > MAX_FICHIER) return fail(c, "Fichier trop lourd : 100 Mo maximum.", 413);
  const plein = place(await occupe(c, b.id), size);
  if (plein) return fail(c, plein, 413);
  const key = fileKey("dossiers", b.id, sanitizeFileName(body.name));
  return c.json({ ok: true, key, partSize: PARTIE, uploadId: await createMultipart(c.env, key, clampText(body.mime, 120)) });
}));

app.put("/:token/files/part", avec(true, async (c, b) => {
  const { key, uploadId, part } = c.req.query(), n = parseInt(part, 10);
  if (!cleOk(key, b) || !uploadId || !(n >= 1 && n <= MAX_FICHIER / PARTIE + 1)) return fail(c, "Paramètres invalides");
  if (parseInt(c.req.header("content-length") || "0", 10) > Math.min(PARTIE, MAX_PART_SIZE)) return fail(c, "Partie trop grande", 413);
  try {
    return c.json({ ok: true, ...(await uploadPart(c.env, key, uploadId, n, c.req.raw.body)) });
  } catch (e) {
    console.error("dossier part:", (e as Error).message);
    return fail(c, "Cette partie n’est pas passée", 502);
  }
}));

app.post("/:token/files/complete", avec(true, async (c, b) => {
  const body = await c.req.json().catch(() => null);
  if (!cleOk(body?.key, b) || !body.uploadId || !Array.isArray(body.parts) || !body.parts.length || CHAMPS[body.slot]?.type !== "fichiers") return fail(c, "Paramètres invalides");
  let obj: any;
  try {
    obj = await completeMultipart(c.env, body.key, body.uploadId, body.parts.map((p: any) => ({ partNumber: Number(p.partNumber), etag: String(p.etag) })));
  } catch (e) {
    // Réponse perdue en route puis renvoi : le fichier est peut-être déjà là
    const deja = await c.env.DB.prepare("SELECT id, slot, name, size, mime_type FROM brief_files WHERE r2_key = ?").bind(body.key).first();
    if (deja) return c.json({ ok: true, file: deja });
    obj = await c.env.MEDIA.head(body.key);
    if (!obj) { console.error("dossier complete:", (e as Error).message); return fail(c, "L’envoi n’a pas pu se terminer", 502); }
  }
  const plein = obj.size > MAX_FICHIER ? "Fichier trop lourd." : place(await occupe(c, b.id), obj.size);
  if (plein) { await c.env.MEDIA.delete(body.key).catch(() => {}); return fail(c, plein, 413); }
  const name = sanitizeFileName(body.name), mime = clampText(body.mime, 120) || "application/octet-stream";
  const res = await c.env.DB.prepare("INSERT INTO brief_files (brief_id, slot, name, r2_key, size, mime_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(b.id, body.slot, name, body.key, obj.size, mime, nowIso()).run();
  await touche(c, b.id);
  return c.json({ ok: true, file: { id: res.meta.last_row_id, slot: body.slot, name, size: obj.size, mime_type: mime } });
}));

app.post("/:token/files/abort", avec(true, async (c, b) => {
  const body = await c.req.json().catch(() => null);
  if (cleOk(body?.key, b) && body.uploadId) await abortMultipart(c.env, body.key, body.uploadId);
  return c.json({ ok: true });
}));

const unFichier = (c: any, b: any) => c.env.DB.prepare("SELECT * FROM brief_files WHERE id = ? AND brief_id = ?").bind(parseInt(c.req.param("id"), 10), b.id).first();

app.get("/:token/files/:id", avec(false, async (c, b) => {
  const f = await unFichier(c, b);
  return f ? streamObject(c, f.r2_key, { name: f.name, mime: f.mime_type }) : fail(c, "Fichier introuvable", 404);
}));

app.delete("/:token/files/:id", avec(true, async (c, b) => {
  const f = await unFichier(c, b);
  if (!f) return c.json({ ok: true });
  await c.env.MEDIA.delete(f.r2_key);
  await c.env.DB.prepare("DELETE FROM brief_files WHERE id = ?").bind(f.id).run();
  await touche(c, b.id);
  return c.json({ ok: true });
}));

export default app;
