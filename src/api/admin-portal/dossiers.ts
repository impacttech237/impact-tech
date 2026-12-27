/* ------------------------------------------------------------------
   Dossiers de projet côté admin : lecture, fichiers, et versement dans
   l'espace client quand la demande devient un projet.
------------------------------------------------------------------- */
import { Hono } from "hono";
import { CHAMPS, PARTIES, manques, texte, type Champ, type Partie } from "../../lib/dossier";
import { streamObject } from "../../lib/portal/files";
import { dossierUrl } from "../../lib/portal/mail";
import type { TemplateChecklistItem } from "../../lib/portal/projects";
import { nowIso, parseJson } from "../../lib/portal/util";

const app = new Hono();

export async function chargeDossier(db: any, requestId: number) {
  const b = await db.prepare("SELECT * FROM project_briefs WHERE request_id = ?").bind(requestId).first();
  if (!b) return null;
  const { results } = await db.prepare("SELECT * FROM brief_files WHERE brief_id = ? ORDER BY id").bind(b.id).all();
  return { ...b, answers: parseJson<any>(b.answers, {}), files: results || [] };
}

/* Avancement de chaque dossier, pour la liste des demandes. */
app.get("/dossiers", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT * FROM project_briefs").all();
  const { results: files } = await c.env.DB.prepare("SELECT brief_id, slot FROM brief_files").all();
  const out: any = {};
  for (const b of results || []) {
    const f = files.filter((x: any) => x.brief_id === b.id);
    out[b.request_id] = { pret: PARTIES.length - manques(parseJson(b.answers, {}), f).length, total: PARTIES.length, fichiers: f.length, envoye: b.submitted_at, modifie: b.updated_at };
  }
  return c.json({ ok: true, dossiers: out });
});

app.get("/dossiers/:requestId", async (c) => {
  const d = await chargeDossier(c.env.DB, parseInt(c.req.param("requestId"), 10));
  if (!d) return c.json({ ok: false, error: "Pas de dossier pour cette demande" }, 404);
  return c.json({
    ok: true, lien: dossierUrl(d.token), envoye: d.submitted_at, modifie: d.updated_at, manques: manques(d.answers, d.files),
    parties: PARTIES.map((p) => ({
      id: p.id, titre: p.titre,
      champs: p.champs.map((f) => ({
        id: f.id, label: f.label, valeur: texte(d.answers[f.id]),
        fichiers: d.files.filter((x: any) => x.slot === f.id).map((x: any) => ({ id: x.id, name: x.name, size: x.size, mime_type: x.mime_type })),
      })),
    })),
  });
});

app.get("/dossier-fichiers/:id", async (c) => {
  const f = await c.env.DB.prepare("SELECT * FROM brief_files WHERE id = ?").bind(parseInt(c.req.param("id"), 10)).first();
  if (!f) return c.json({ ok: false, error: "Fichier introuvable" }, 404);
  return streamObject(c, f.r2_key, { name: f.name, mime: f.mime_type, download: c.req.query("download") === "1" });
});

/* Dans l'espace client, on ne redemande que ce qui manque. */
const aDesFichiers = (d: any, ...slots: string[]) => d.files.some((f: any) => slots.includes(f.slot));
/* Questions reprises dans l'espace : celles qui ont une réponse, plus les indispensables restées vides. */
const vide = (d: any, f: Champ) => !d.answers[f.id]?.length;
const reprises = (d: any, p: Partie) => p.champs.filter((f) => f.type !== "fichiers" && (!vide(d, f) || (f.cle && !f.ou)));
const incomplet = (d: any, p: Partie) => reprises(d, p).some((f) => vide(d, f));

export function checklistDossier(d: any): TemplateChecklistItem[] {
  const l: TemplateChecklistItem[] = [];
  for (const p of PARTIES) {
    const q = reprises(d, p), reste = incomplet(d, p);
    if (q.length) l.push({ label: `Dossier : ${p.titre}`, help: reste ? "Il manque des réponses : complète les champs vides." : "Tes réponses de départ. Tu peux les corriger.", kind: "form", category: "textes", due_days: reste ? 4 : undefined, config: q.map((f) => ({ q: f.label, hint: f.choix ? f.choix.join(" / ") : f.ex, long: f.type === "long" })) });
  }
  if (!aDesFichiers(d, "logo") && d.answers.logo_etat !== "Je n’ai pas de logo") l.push({ label: "Ton logo", help: "Le fichier de meilleure qualité possible (PNG, SVG, PDF).", kind: "file", category: "logo", due_days: 3 });
  if (!aDesFichiers(d, "photos")) l.push({ label: "Tes photos", help: "Tes produits, ton lieu, ton équipe. Celles de ton téléphone suffisent.", kind: "file", category: "photos", due_days: 5 });
  if (!aDesFichiers(d, "catalogue") && !d.answers.offre_texte) l.push({ label: "Ta liste de produits ou de services, avec les prix", help: "Excel, PDF ou photo : tout marche.", kind: "file", category: "documents", due_days: 5 });
  return l;
}

/* Réponses et fichiers passent dans le projet, sans rien recopier dans R2. */
export async function verseDossier(db: any, d: any, projectId: number) {
  const t = nowIso(), stmts: any[] = [];
  for (const p of PARTIES) {
    const q = reprises(d, p), reste = incomplet(d, p);
    if (q.length) stmts.push(db.prepare("UPDATE checklist_items SET answer = ?, status = ?, sent_at = ? WHERE project_id = ? AND label = ?").bind(JSON.stringify(q.map((f) => texte(d.answers[f.id]))), reste ? "todo" : "sent", reste ? null : t, projectId, `Dossier : ${p.titre}`));
  }
  for (const f of d.files)
    stmts.push(db.prepare("INSERT INTO client_files (project_id, name, r2_key, size, mime_type, uploaded_by, category, created_at) VALUES (?, ?, ?, ?, ?, 'client', ?, ?)")
      .bind(projectId, f.name, f.r2_key, f.size, f.mime_type, CHAMPS[f.slot]?.categorie || "autre", f.created_at));
  if (stmts.length) await db.batch(stmts);
}

/* Suppression d'une demande : son dossier part avec elle. Les fichiers déjà
   versés dans un projet appartiennent au projet et restent. */
export async function supprimeDossier(env: any, requestId: number) {
  const d = await chargeDossier(env.DB, requestId).catch(() => null);
  if (!d) return;
  const { results } = await env.DB.prepare("SELECT r2_key FROM client_files WHERE r2_key LIKE ?").bind(`dossiers/${d.id}/%`).all();
  const gardes = new Set((results || []).map((r: any) => r.r2_key));
  const cles = d.files.map((f: any) => f.r2_key).filter((k: string) => !gardes.has(k));
  if (cles.length && env.MEDIA) await env.MEDIA.delete(cles);
  await env.DB.batch([env.DB.prepare("DELETE FROM brief_files WHERE brief_id = ?").bind(d.id), env.DB.prepare("DELETE FROM project_briefs WHERE id = ?").bind(d.id)]);
}

export default app;
