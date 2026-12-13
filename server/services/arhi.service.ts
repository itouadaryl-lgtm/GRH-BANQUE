// server/services/arhi.service.ts
// Moteur de réponse ARHI — 100 % local, aucune dépendance à un fournisseur d'IA externe.
// Il interroge les collections réelles (documents, collaborateurs, agences, audit)
// et compose une réponse markdown sourcée.

import type { Database, StoreUser } from "../store/database.js";

export interface ArhiSource {
  id: string;
  label: string;
  kind: "document" | "employee" | "agency" | "regulation" | "log";
}

export interface ArhiAnswer {
  text: string;
  sources: ArhiSource[];
  suggestions: string[];
}

const norm = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const fmtDate = (value: unknown) => {
  if (!value) return "—";
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
};

const fmtSize = (bytes: unknown) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} o`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} Ko`;
  return `${(value / (1024 * 1024)).toFixed(1)} Mo`;
};

const daysUntil = (value: unknown) => {
  if (!value) return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
};

function table(headers: string[], rows: (string | number)[][]): string {
  const head = `| ${headers.join(" | ")} |`;
  const divider = `|${headers.map(() => "---").join("|")}|`;
  const body = rows.map((row) => `| ${row.map((cell) => String(cell)).join(" | ")} |`).join("\n");
  return [head, divider, body].filter(Boolean).join("\n");
}

interface Context {
  db: Database;
  user: StoreUser;
  role: string;
  documents: Record<string, unknown>[];
  typeName: (id: unknown) => string;
  categoryName: (typeId: unknown) => string;
  employee: (id: unknown) => StoreUser | undefined;
  agencyName: (id: unknown) => string;
}

function buildContext(db: Database, user: StoreUser, voirTout: boolean): Context {
  const role = String(db.roles.find((r) => r.id === user.roleId)?.name ?? "EMPLOYEE");
  const seesAll = voirTout && ["SUPER_ADMIN", "DRH"].includes(role);
  const documents = db.documents.filter(
    (doc) => seesAll || doc.agencyId === user.agencyId
  ) as Record<string, unknown>[];

  return {
    db,
    user,
    role,
    documents,
    typeName: (id) => String(db.documentTypes.find((t) => t.id === id)?.name ?? "Document"),
    categoryName: (typeId) => {
      const type = db.documentTypes.find((t) => t.id === typeId);
      return String(db.categories.find((c) => c.id === type?.categoryId)?.name ?? "Général");
    },
    employee: (id) => db.users.find((u) => u.id === id),
    agencyName: (id) => String(db.agencies.find((a) => a.id === id)?.name ?? "—"),
  };
}

function docLine(ctx: Context, doc: Record<string, unknown>) {
  const employee = ctx.employee(doc.employeeId);
  return {
    label: String(doc.originalFileName ?? doc.id),
    employee: employee?.fullName ?? "Non associé",
    type: ctx.typeName(doc.documentTypeId),
    date: fmtDate(doc.uploadDate),
    size: fmtSize(doc.fileSize),
    agency: ctx.agencyName(doc.agencyId).replace("AFG BANK ", ""),
  };
}

function sourcesForDocs(ctx: Context, docs: Record<string, unknown>[]): ArhiSource[] {
  return docs.slice(0, 5).map((doc) => ({
    id: String(doc.id),
    label: String(doc.originalFileName ?? "Document").slice(0, 42),
    kind: "document" as const,
  }));
}

function snapshot(ctx: Context): string {
  const active = ctx.documents.filter((doc) => !doc.isDeleted);
  const volume = active.reduce((sum, doc) => sum + (Number(doc.fileSize) || 0), 0);
  return [
    `**${active.length}** documents actifs · **${fmtSize(volume)}** scellés · **${ctx.db.users.length}** collaborateurs · **${ctx.db.agencies.length}** agences.`,
    "",
    table(
      ["Indicateur", "Valeur"],
      [
        ["Documents en corbeille", ctx.documents.filter((doc) => doc.isDeleted).length],
        ["Types de pièces", ctx.db.documentTypes.length],
        ["Demandes d'accès en attente", ctx.db.accessRequests.filter((r) => norm(r.status) === "pending").length],
        ["Entrées au journal d'audit", ctx.db.activityLogs.length],
      ]
    ),
  ].join("\n");
}

/* ── Intentions ──────────────────────────────────────────────── */

function answerExpiry(ctx: Context): ArhiAnswer {
  const candidates = ctx.documents
    .filter((doc) => !doc.isDeleted && doc.expiresAt)
    .map((doc) => ({ doc, days: daysUntil(doc.expiresAt) }))
    .filter((item): item is { doc: Record<string, unknown>; days: number } => item.days !== null)
    .sort((a, b) => a.days - b.days);

  const soon = candidates.filter((item) => item.days <= 30);
  const expired = soon.filter((item) => item.days < 0);
  const upcoming = soon.filter((item) => item.days >= 0);

  if (soon.length === 0) {
    return {
      text: [
        "### Échéances documentaires",
        "Aucune pièce n'arrive à échéance dans les 30 prochains jours sur votre périmètre.",
        "",
        snapshot(ctx),
      ].join("\n"),
      sources: [],
      suggestions: ["Quels documents sont en corbeille ?", "Répartition par agence", "Combien de contrats archivés ?"],
    };
  }

  const rows = soon.slice(0, 10).map(({ doc, days }) => [
    docLine(ctx, doc).label,
    docLine(ctx, doc).employee,
    fmtDate(doc.expiresAt),
    days < 0 ? `expiré (${Math.abs(days)} j)` : `${days} j`,
  ]);

  return {
    text: [
      `### Échéances à 30 jours`,
      `**${upcoming.length}** pièce(s) à renouveler et **${expired.length}** déjà expirée(s) sur votre périmètre.`,
      "",
      table(["Document", "Collaborateur", "Échéance", "Délai"], rows),
      "",
      "> Une pièce expirée reste consultable, mais son renouvellement doit être versé pour rester conforme.",
    ].join("\n"),
    sources: sourcesForDocs(ctx, soon.map((item) => item.doc)),
    suggestions: ["Ouvre le dossier du collaborateur concerné", "Quelle est la politique de conservation ?", "Répartition par agence"],
  };
}

function answerEmployee(ctx: Context, target: StoreUser): ArhiAnswer {
  const docs = ctx.documents.filter((doc) => doc.employeeId === target.id);
  const active = docs.filter((doc) => !doc.isDeleted);
  const agency = ctx.agencyName(target.agencyId).replace("AFG BANK ", "");
  const seniority = target.hireDate
    ? Math.max(0, Math.floor((Date.now() - new Date(target.hireDate).getTime()) / (365.25 * 86_400_000)))
    : null;

  const rows = active.slice(0, 8).map((doc) => [
    docLine(ctx, doc).type,
    docLine(ctx, doc).label.slice(0, 38),
    docLine(ctx, doc).date,
  ]);

  const logs = ctx.db.activityLogs
    .filter((log) => log.userId === target.id)
    .slice(0, 3)
    .map((log) => `- ${fmtDate(log.timestamp)} · **${log.action}** · ${log.entityLabel}`);

  return {
    text: [
      `### Dossier RH — ${target.fullName}`,
      table(
        ["Champ", "Valeur"],
        [
          ["Matricule", target.matricule],
          ["Poste", target.position ?? "—"],
          ["Département", target.department ?? "—"],
          ["Agence", agency],
          ["Embauche", fmtDate(target.hireDate)],
          ["Ancienneté", seniority !== null ? `${seniority} an(s)` : "—"],
          ["Statut", target.status ?? "ACTIVE"],
        ]
      ),
      "",
      `**${active.length}** pièce(s) active(s) au dossier${docs.length - active.length > 0 ? `, ${docs.length - active.length} en corbeille` : ""}.`,
      "",
      rows.length > 0 ? table(["Type", "Fichier", "Versé le"], rows) : "_Aucune pièce indexée pour ce collaborateur._",
      logs.length > 0 ? `\n**Dernières actions tracées**\n${logs.join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    sources: [
      { id: target.id, label: target.fullName ?? "Collaborateur", kind: "employee" },
      ...sourcesForDocs(ctx, active),
    ],
    suggestions: [
      `Quels documents de ${target.firstName} arrivent à échéance ?`,
      "Répartition des documents par agence",
      "Comment générer sa carte professionnelle ?",
    ],
  };
}

function answerStats(ctx: Context): ArhiAnswer {
  const active = ctx.documents.filter((doc) => !doc.isDeleted);
  const volume = active.reduce((sum, doc) => sum + (Number(doc.fileSize) || 0), 0);

  const byType = new Map<string, number>();
  active.forEach((doc) => {
    const name = ctx.typeName(doc.documentTypeId);
    byType.set(name, (byType.get(name) ?? 0) + 1);
  });
  const byAgency = new Map<string, number>();
  active.forEach((doc) => {
    const name = ctx.agencyName(doc.agencyId).replace("AFG BANK ", "");
    byAgency.set(name, (byAgency.get(name) ?? 0) + 1);
  });

  const typeRows = [...byType.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
  const agencyRows = [...byAgency.entries()].sort((a, b) => b[1] - a[1]);

  return {
    text: [
      "### Photographie du coffre-fort",
      `**${active.length}** documents actifs · **${fmtSize(volume)}** · **${new Set(active.map((doc) => doc.employeeId)).size}** collaborateurs couverts.`,
      "",
      "**Répartition par type de pièce**",
      table(["Type", "Documents", "Part"], typeRows.map(([name, count]) => [name, count, `${Math.round((count / Math.max(1, active.length)) * 100)} %`])),
      "",
      "**Répartition par agence**",
      table(["Agence", "Documents"], agencyRows),
    ].join("\n"),
    sources: [],
    suggestions: ["Quels documents expirent dans 30 jours ?", "Quels documents sont en corbeille ?", "Politique de conservation COBAC"],
  };
}

function answerSearch(ctx: Context, message: string): ArhiAnswer {
  const term = norm(message);
  const typeHints: Array<{ key: string; typeId: string }> = [
    { key: "contrat", typeId: "dt-contrat" },
    { key: "avenant", typeId: "dt-avenant" },
    { key: "paie", typeId: "dt-paie" },
    { key: "salaire", typeId: "dt-paie" },
    { key: "attestation", typeId: "dt-attestation-travail" },
    { key: "cnss", typeId: "dt-cnss" },
    { key: "cnas", typeId: "dt-cnas" },
    { key: "diplome", typeId: "dt-diplome" },
    { key: "identite", typeId: "dt-identite" },
  ];
  const hint = typeHints.find((item) => term.includes(item.key));

  const stopwords = new Set([
    "montre","moi","les","des","documents","document","de","du","la","le","un","une","tous","toutes",
    "cherche","trouve","liste","dans","pour","avec","sur","qui","que","quel","quels","quelle","est",
    "sont","combien","peux","tu","me","mon","ma","mes","dossier","resume","analyse","fichier","fichiers",
  ]);
  const words = term
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !stopwords.has(word));

  let matches = ctx.documents.filter((doc) => !doc.isDeleted);
  if (hint) matches = matches.filter((doc) => doc.documentTypeId === hint.typeId);
  if (words.length > 0) {
    matches = matches.filter((doc) => {
      const employee = ctx.employee(doc.employeeId);
      const haystack = norm(
        [doc.originalFileName, doc.description, employee?.fullName, employee?.matricule, ctx.typeName(doc.documentTypeId)].join(" ")
      );
      return words.some((word) => haystack.includes(word));
    });
  }

  if (matches.length === 0) {
    return {
      text: [
        "### Aucun document correspondant",
        "Je n'ai trouvé aucune pièce active sur votre périmètre pour cette recherche.",
        "",
        snapshot(ctx),
      ].join("\n"),
      sources: [],
      suggestions: ["Montre-moi tous les contrats", "Quels documents expirent bientôt ?", "Combien de documents par agence ?"],
    };
  }

  const rows = matches.slice(0, 10).map((doc) => {
    const line = docLine(ctx, doc);
    return [line.label.slice(0, 44), line.type, line.employee, line.agency, line.date];
  });

  return {
    text: [
      `### ${matches.length} pièce(s) trouvée(s)`,
      hint ? `Filtre appliqué : **${ctx.typeName(hint.typeId)}**.` : "",
      "",
      table(["Document", "Type", "Collaborateur", "Agence", "Versé le"], rows),
      matches.length > 10 ? `\n_… et ${matches.length - 10} autre(s) pièce(s) dans le module Documents._` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    sources: sourcesForDocs(ctx, matches),
    suggestions: ["Prévisualise le premier document", "Quels documents expirent dans 30 jours ?", "Répartition par agence"],
  };
}

function answerTrash(ctx: Context): ArhiAnswer {
  const trash = ctx.documents.filter((doc) => doc.isDeleted);
  if (trash.length === 0) {
    return {
      text: "### Corbeille vide\nAucune pièce n'est actuellement en corbeille sur votre périmètre. La rétention appliquée est de **30 jours** avant purge définitive.",
      sources: [],
      suggestions: ["Combien de documents actifs ?", "Politique de conservation", "Répartition par type"],
    };
  }

  const rows = trash.slice(0, 10).map((doc) => {
    const line = docLine(ctx, doc);
    const days = daysUntil(doc.retentionDate);
    return [line.label.slice(0, 40), line.employee, fmtDate(doc.deletedAt), days !== null ? `${days} j` : "—"];
  });

  return {
    text: [
      "### Corbeille & rétention",
      `**${trash.length}** pièce(s) en corbeille. Elles restent restaurables pendant **30 jours**, puis sont purgées définitivement. Chaque restauration ou purge est tracée dans le journal d'audit.`,
      "",
      table(["Document", "Collaborateur", "Mis en corbeille", "Reste"], rows),
    ].join("\n"),
    sources: sourcesForDocs(ctx, trash),
    suggestions: ["Restaure les pièces récemment supprimées", "Quelle est la politique de conservation ?", "Quels documents expirent bientôt ?"],
  };
}

function answerRegulation(ctx: Context): ArhiAnswer {
  const retention = ctx.db.systemParameters.find((param) => param.paramKey === "RETENTION_DAYS");
  return {
    text: [
      "### Cadre réglementaire & conservation",
      "**Durées appliquées par ARHI (politique interne AFG Bank Gabon)**",
      table(
        ["Catégorie de pièce", "Durée de conservation", "Base"],
        [
          ["Contrat de travail & avenants", "10 ans après la fin du contrat", "Prescription décennale (OHADA)"],
          ["Bulletins de paie", "5 ans", "Prescription civile"],
          ["Déclarations CNSS / CNAS", "5 ans minimum", "Obligations sociales gabonaises"],
          ["Pièces d'identité", "Durée du contrat + 5 ans", "Vigilance KYC"],
          ["Corbeille applicative", `${retention?.paramValue ?? "30"} jours avant purge`, "Paramètre système ARHI"],
        ]
      ),
      "",
      "**Exigences de traçabilité (COBAC)**",
      "- Journal d'audit immuable : auteur, action, ressource, adresse IP, horodatage.",
      "- Empreinte SHA-256 à chaque versement, garantissant l'intégrité du fichier.",
      "- Cloisonnement des accès par agence, avec demandes d'accès inter-agences validées.",
      "- Supervision « Voir tout » réservée aux profils habilités et elle-même journalisée.",
      "",
      "> Ces règles reflètent la politique appliquée dans l'application. Pour une décision opposable, validez la version en vigueur auprès du service juridique et de la COBAC.",
    ].join("\n"),
    sources: [
      { id: "cobac-tracabilite", label: "Traçabilité COBAC", kind: "regulation" },
      { id: "ohada-conservation", label: "Conservation OHADA", kind: "regulation" },
    ],
    suggestions: ["Quels documents expirent dans 30 jours ?", "Comment purger la corbeille ?", "Quels rôles accèdent aux archives ?"],
  };
}

function answerHelp(ctx: Context, message: string): ArhiAnswer {
  const term = norm(message);
  if (/badge|carte/.test(term)) {
    return {
      text: [
        "### Cartes professionnelles",
        "1. Ouvrez **Cartes professionnelles** depuis le menu latéral.",
        "2. Sélectionnez un collaborateur disposant d'une photo 4×4.",
        "3. Le badge est généré avec QR code et MRZ gabonais, exportable en PDF haute définition ou PNG.",
        "",
        "Les statuts disponibles sont **ACTIVE**, **SUSPENDED** et **REVOKED**. Chaque génération est inscrite au journal d'audit.",
      ].join("\n"),
      sources: [],
      suggestions: ["Combien de badges actifs ?", "Comment importer un document ?", "Quels rôles peuvent générer un badge ?"],
    };
  }
  if (/corbeille|restaur|purge|supprim/.test(term)) {
    return {
      text: [
        "### Corbeille & restauration",
        "1. Une suppression place la pièce en **corbeille** pour **30 jours** (soft delete).",
        "2. Depuis le filtre *Corbeille* du module Documents, utilisez l'icône ↺ pour restaurer.",
        "3. La purge définitive est réservée aux profils disposant de `DOCUMENT_PURGE` et reste tracée.",
      ].join("\n"),
      sources: [],
      suggestions: ["Quels documents sont en corbeille ?", "Politique de conservation", "Comment importer un document ?"],
    };
  }
  if (/acces|workflow|demande/.test(term)) {
    return {
      text: [
        "### Demandes d'accès inter-agences",
        "1. Depuis **Documents**, ouvrez la pièce et choisissez *Demander un accès*.",
        "2. Motivez la demande : elle est transmise au DRH de l'agence détentrice.",
        "3. L'approbation ou le rejet est commenté et notifié ; la décision est journalisée.",
      ].join("\n"),
      sources: [],
      suggestions: ["Combien de demandes en attente ?", "Quels rôles valident les demandes ?", "Quels documents expirent bientôt ?"],
    };
  }
  return {
    text: [
      "### Verser une archive",
      "1. Ouvrez **Documents** puis cliquez sur **Importer** (bouton doré en haut à droite).",
      "2. Glissez un ou plusieurs fichiers (PDF, Word, Excel, image — 50 Mo max).",
      "3. Choisissez le **type de pièce** et le **collaborateur**, ajoutez une description.",
      "4. Validez : ARHI calcule l'empreinte SHA-256, indexe la pièce et journalise l'opération.",
      "",
      "Vous pouvez ensuite prévisualiser, télécharger le certificat d'accès ou supprimer (soft delete).",
    ].join("\n"),
    sources: [],
    suggestions: ["Combien de documents actifs ?", "Quels documents expirent dans 30 jours ?", "Politique de conservation COBAC"],
  };
}

function findEmployee(ctx: Context, message: string): StoreUser | undefined {
  const term = norm(message);
  if (/\b(mon dossier|ma fiche|mes documents|mon profil)\b/.test(term)) return ctx.user;

  let best: { user: StoreUser; score: number } | undefined;
  ctx.db.users.forEach((user) => {
    const tokens = norm(user.fullName).split(/\s+/).filter((token) => token.length > 2);
    let score = 0;
    tokens.forEach((token) => {
      if (term.includes(token)) score += 1;
    });
    if (user.matricule && term.includes(norm(user.matricule))) score += 3;
    if (score > 0 && (!best || score > best.score)) best = { user, score };
  });
  return best?.user;
}

/* ── Point d'entrée ──────────────────────────────────────────── */

export function answerArhi(
  db: Database,
  user: StoreUser,
  message: string,
  voirTout = false
): ArhiAnswer {
  const ctx = buildContext(db, user, voirTout);
  const term = norm(message);
  const target = findEmployee(ctx, message);

  if (/^(bonjour|salut|bonsoir|coucou|hello|hey)\b/.test(term) || /^(aide|help)\s*$/.test(term)) {
    return {
      text: [
        `Bonjour ${user.firstName ?? ""}, je suis **ARHI**, votre copilote documentaire.`,
        "",
        snapshot(ctx),
        "",
        "Je peux rechercher une pièce, résumer un dossier RH, lister les échéances, expliquer une procédure ou rappeler le cadre de conservation COBAC.",
      ].join("\n"),
      sources: [],
      suggestions: ["Quels documents expirent dans 30 jours ?", "Résume le dossier de Marie Claire", "Politique de conservation COBAC"],
    };
  }

  if (/expir|echeance|renouvel|perime|validite/.test(term)) return answerExpiry(ctx);
  if (target && /(dossier|fiche|resume|profil|parle|infos|documents)/.test(term)) return answerEmployee(ctx, target);
  if (/corbeille|supprim|purge|restaur/.test(term)) return answerTrash(ctx);
  if (/cobac|reglement|conservation|retention|ohada|conformite|rgpd|duree/.test(term)) return answerRegulation(ctx);
  if (/combien|nombre|total|statistique|volume|repartition|par agence|par type|photographie/.test(term))
    return answerStats(ctx);
  if (/comment|procedure|importer|uploader|televerser|badge|carte|workflow|demande|acces/.test(term))
    return answerHelp(ctx, message);
  if (/montre|trouve|cherche|liste|quels documents|documents de|previsualise/.test(term))
    return answerSearch(ctx, message);
  if (target) return answerEmployee(ctx, target);

  return {
    text: [
      "### Je n'ai pas identifié de demande précise",
      "Voici l'état du coffre-fort au moment de votre question.",
      "",
      snapshot(ctx),
      "",
      "Précisez un collaborateur, un type de pièce, une échéance ou une procédure et je détaille la réponse.",
    ].join("\n"),
    sources: [],
    suggestions: ["Montre-moi tous les contrats", "Quels documents expirent dans 30 jours ?", "Comment importer un document ?"],
  };
}
