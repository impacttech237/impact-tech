/* ------------------------------------------------------------------
   Dossier de projet : tout ce que l'agence demande avant de créer un
   site et un outil de gestion. Une seule liste de questions, utilisée
   par la page du prospect, l'admin et l'espace client.
   Types : text, long, un (un choix), plusieurs (choix multiples), fichiers.
   cle : réponse indispensable pour démarrer (ou : un autre champ qui la remplace).
------------------------------------------------------------------- */
export interface Champ {
  id: string;
  type: "text" | "long" | "un" | "plusieurs" | "fichiers";
  label: string;
  aide?: string;
  ex?: string;
  choix?: string[];
  cle?: boolean;
  ou?: string;
  accept?: string;
  categorie?: string; // catégorie du fichier dans l'espace client
}
export interface Partie { id: string; titre: string; intro: string; champs: Champ[] }

const IMAGES = "image/*";
const DOCS = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.odt,.ods";

export const PARTIES: Partie[] = [
  {
    id: "entreprise", titre: "Ton entreprise", intro: "Écris comme tu parles à un client. On met les textes en forme.",
    champs: [
      { id: "presentation", type: "long", label: "Que fait ton entreprise ?", ex: "Je vends du riz, du savon et de l’huile à Bonabéri depuis 2018…", cle: true },
      { id: "clients", type: "text", label: "Qui sont tes clients ?", ex: "Familles du quartier, restaurants, entreprises…", cle: true },
      { id: "difference", type: "long", label: "Pourquoi les gens achètent chez toi et pas ailleurs ?", ex: "Tes prix, ta rapidité, ton accueil, la qualité…", cle: true },
      { id: "slogan", type: "text", label: "Tu as un slogan ?", ex: "Laisse vide si tu n’en as pas" },
    ],
  },
  {
    id: "identite", titre: "Ton logo et ton style", intro: "Pour que ton site te ressemble.",
    champs: [
      { id: "logo", type: "fichiers", label: "Ton logo", aide: "Le fichier d’origine si tu l’as (PNG, SVG, PDF). Sinon, une photo bien nette.", accept: IMAGES + ",.svg,.pdf,.ai,.eps,.psd,.cdr", categorie: "logo" },
      { id: "logo_etat", type: "un", label: "Si tu ne peux pas l’envoyer", choix: ["Je n’ai pas de logo", "Je vais l’envoyer plus tard"], cle: true, ou: "logo" },
      { id: "supports", type: "fichiers", label: "Ta carte de visite, tes flyers, ton enseigne", aide: "Une photo suffit. On reprend les mêmes couleurs.", accept: DOCS, categorie: "documents" },
      { id: "couleurs", type: "text", label: "Les couleurs que tu veux, et celles que tu ne veux pas", ex: "Vert et blanc. Pas de rouge." },
      { id: "ambiance", type: "plusieurs", label: "Ton site doit paraître…", choix: ["Simple", "Élégant", "Coloré", "Chaleureux", "Moderne", "Sérieux"] },
      { id: "modeles", type: "long", label: "Des sites ou des pages que tu aimes", aide: "Donne leur nom ou leur adresse, et dis ce qui te plaît." },
    ],
  },
  {
    id: "offre", titre: "Ce que tu vends", intro: "Tes produits ou tes services, avec les prix.",
    champs: [
      { id: "catalogue", type: "fichiers", label: "Ta liste de produits ou de services", aide: "Excel, PDF, photo de ton menu ou de ton cahier : tout marche.", accept: DOCS, categorie: "documents" },
      { id: "offre_texte", type: "long", label: "Ou écris-la ici", ex: "Riz 25 kg : 18 000 F\nTresses : à partir de 5 000 F", cle: true, ou: "catalogue" },
      { id: "prix_affiches", type: "un", label: "On affiche tes prix sur le site ?", choix: ["Oui", "Non", "Seulement certains"], cle: true },
      { id: "livraison", type: "text", label: "Tu livres ou tu te déplaces ? Où, et à quel prix ?", ex: "Livraison dans Douala, 1 000 F" },
    ],
  },
  {
    id: "photos", titre: "Tes photos", intro: "Les vraies photos donnent confiance. Celles de ton téléphone suffisent.",
    champs: [
      { id: "photos", type: "fichiers", label: "Tes produits, ton lieu, ton équipe, toi au travail", aide: "De jour, près d’une fenêtre, téléphone bien stable. Tu peux en choisir plusieurs d’un coup.", accept: IMAGES, categorie: "photos" },
      { id: "photos_etat", type: "un", label: "Si tu n’as pas de photos", choix: ["Je vais en envoyer plus tard", "J’ai besoin d’aide pour les images"], cle: true, ou: "photos" },
      { id: "videos", type: "fichiers", label: "Des vidéos courtes", aide: "100 Mo maximum par vidéo.", accept: "video/*", categorie: "videos" },
      { id: "avis", type: "fichiers", label: "Des avis de clients contents", aide: "Des captures d’écran de messages. On cache les noms et les numéros avant de les montrer.", accept: IMAGES, categorie: "documents" },
      { id: "accord", type: "un", label: "Les personnes visibles sont d’accord pour apparaître ?", choix: ["Oui", "Non, pas toutes", "Il n’y a personne"] },
    ],
  },
  {
    id: "contact", titre: "Comment on te trouve", intro: "Ce qui sera affiché sur ton site.",
    champs: [
      { id: "adresse", type: "text", label: "Ton adresse, avec un repère", ex: "Akwa, rue Joffre, en face de la pharmacie", cle: true },
      { id: "tel_public", type: "text", label: "Le numéro que tes clients peuvent appeler", ex: "+237 6…", cle: true },
      { id: "wa_public", type: "text", label: "Le numéro WhatsApp pour tes clients", ex: "Écris « le même » si c’est le même" },
      { id: "email_public", type: "text", label: "L’adresse email à afficher" },
      { id: "horaires", type: "text", label: "Tes jours et tes heures d’ouverture", ex: "Lundi à samedi, 8 h à 19 h", cle: true },
      { id: "reseaux", type: "long", label: "Tes pages Facebook, Instagram, TikTok, Google Maps", aide: "Colle les liens ou écris le nom exact de tes pages." },
    ],
  },
  {
    id: "site", titre: "Ton site web", intro: "Ce que ton site doit faire pour toi.",
    champs: [
      { id: "site_actions", type: "plusieurs", label: "Tes clients doivent pouvoir…", choix: ["Voir mes produits ou services", "Voir mes prix", "Commander", "Prendre rendez-vous", "M’écrire sur WhatsApp"], cle: true },
      { id: "site_but", type: "un", label: "Si un visiteur ne fait qu’une chose, ce doit être…", choix: ["Commander", "Prendre rendez-vous", "M’appeler ou m’écrire", "Venir chez moi"], cle: true },
      { id: "questions", type: "long", label: "Les questions que tes clients posent tout le temps", aide: "Avec tes réponses. Le site répondra à ta place.", ex: "Vous livrez à Bonabéri ? Oui, à partir de 5 000 F d’achat." },
      { id: "langues", type: "plusieurs", label: "Ton site sera en…", choix: ["Français", "Anglais"] },
      { id: "site_actuel", type: "text", label: "Tu as déjà un site ou un nom de domaine ?", aide: "Écris seulement l’adresse. N’envoie jamais de mot de passe ici.", ex: "monentreprise.com, ou « non »" },
      { id: "domaine", type: "text", label: "L’adresse que tu veux pour ton site", aide: "Donne 2 idées : la première est peut-être déjà prise.", ex: "chezrose.com ou chezrose.cm", cle: true },
    ],
  },
  {
    id: "outil", titre: "Ton outil de gestion", intro: "On l’adapte à ta façon de travailler. Montre-nous comment tu fais aujourd’hui.",
    champs: [
      { id: "outil_suivi", type: "plusieurs", label: "Tu veux suivre…", choix: ["Mes ventes", "Mon stock", "Mes dépenses", "Les crédits clients", "Mes rendez-vous", "Mes employés"], cle: true },
      { id: "gestion_actuelle", type: "long", label: "Comment tu gères aujourd’hui ?", ex: "Je note les ventes dans un cahier et je compte la caisse le soir…", cle: true },
      { id: "gestion_docs", type: "fichiers", label: "Ton cahier, ton fichier Excel, un reçu ou une facture", aide: "Une photo de 2 ou 3 pages suffit. Cache les noms de tes clients.", accept: DOCS, categorie: "documents" },
      { id: "utilisateurs", type: "un", label: "Qui va l’utiliser ?", choix: ["Moi seulement", "2 à 5 personnes", "Plus de 5 personnes"], cle: true },
      { id: "droits", type: "long", label: "Qui a le droit de voir quoi ?", ex: "La vendeuse note les ventes, mais ne voit pas les bénéfices." },
      { id: "quantites", type: "text", label: "Combien de produits, et combien de points de vente ?", ex: "Environ 80 produits, 1 boutique" },
      { id: "appareils", type: "plusieurs", label: "Tu vas l’utiliser sur…", choix: ["Téléphone Android", "iPhone", "Tablette", "Ordinateur"], cle: true },
      { id: "recu", type: "text", label: "Tu donnes des reçus ou des factures ? Qu’est-ce qui doit être écrit dessus ?", ex: "Nom, téléphone, numéro de contribuable…" },
    ],
  },
  {
    id: "organisation", titre: "Pour bien travailler ensemble", intro: "Les derniers détails avant de commencer.",
    champs: [
      { id: "date", type: "text", label: "Tu en as besoin pour quelle date ? Pourquoi ?", ex: "Avant l’ouverture de ma boutique, le 1er février", cle: true },
      { id: "decideur", type: "text", label: "Qui décide et valide le travail ?", ex: "Moi, ou le nom de la personne", cle: true },
      { id: "priorite", type: "long", label: "Qu’est-ce qui compte le plus pour toi dans ce projet ?" },
      { id: "autres_docs", type: "fichiers", label: "D’autres documents utiles", aide: "Présentation, brochure, textes déjà écrits… Pas de pièce d’identité ni de document bancaire.", accept: DOCS, categorie: "documents" },
      { id: "question", type: "long", label: "Une question à nous poser ?", aide: "On te répond dans ton espace client." },
    ],
  },
];

export const CHAMPS: Record<string, Champ> = Object.fromEntries(PARTIES.flatMap((p) => p.champs.map((f) => [f.id, f])));

/* Ne garde que les réponses connues, au bon format. null = réponse effacée. */
export function nettoie(input: any): Record<string, string | string[] | null> {
  const out: Record<string, string | string[] | null> = {};
  if (!input || typeof input !== "object") return out;
  for (const [id, v] of Object.entries(input)) {
    const f = Object.hasOwn(CHAMPS, id) ? CHAMPS[id] : null;
    if (!f || f.type === "fichiers") continue;
    if (f.type === "plusieurs") {
      const l = Array.isArray(v) ? f.choix!.filter((x) => v.includes(x)) : [];
      out[id] = l.length ? l : null;
    } else if (f.type === "un") out[id] = f.choix!.includes(v as string) ? (v as string) : null;
    else out[id] = String(v ?? "").trim().slice(0, f.type === "long" ? 4000 : 400) || null;
  }
  return out;
}

/* Parties où il manque une réponse indispensable. */
export function manques(answers: any, files: { slot: string }[]): { id: string; titre: string }[] {
  const plein = (id: string) => (CHAMPS[id]?.type === "fichiers" ? files.some((f) => f.slot === id) : !!answers?.[id]?.length);
  return PARTIES.filter((p) => p.champs.some((f) => f.cle && !plein(f.id) && !(f.ou && plein(f.ou)))).map((p) => ({ id: p.id, titre: p.titre }));
}

export const texte = (v: any) => (Array.isArray(v) ? v.join(", ") : String(v ?? ""));
