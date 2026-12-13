// server/services/arhi.context.ts
// Construit le contexte réel de la base AFG BANK pour l'assistant ARHI.

import type { Database, StoreUser } from "../store/database.js";

export interface ArhiContext {
  userName: string;
  roleName: string;
  agencyName: string;
  documents: { total: number; trash: number; byType: { label: string; count: number }[] };
  folders: { total: number; names: string[] };
  employees: { total: number; active: number; byDepartment: { label: string; count: number }[] };
  leaves: { pending: number; approved: number; rejected: number };
  accessRequests: { pending: number; total: number };
  cards: { total: number };
  notifications: { unread: number };
  retentionDays: number;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function countByStatus(list: Record<string, unknown>[], status: string): number {
  return list.filter((item) => text(item.status).toUpperCase() === status).length;
}

export function buildArhiContext(
  db: Database,
  user: StoreUser,
  options: { scopeAll?: boolean } = {}
): ArhiContext {
  // Même périmètre que les écrans : agence courante, ou tout le réseau si la supervision est activée.
  const scopeAll = options.scopeAll === true;
  const scopedDocuments = scopeAll
    ? db.documents
    : db.documents.filter((doc) => doc.agencyId === user.agencyId);
  const scopedUsers = scopeAll
    ? db.users
    : db.users.filter((item) => item.agencyId === user.agencyId);
  const scopedFolders = scopeAll
    ? db.folders
    : db.folders.filter((folder) => !folder.agencyId || folder.agencyId === user.agencyId);
  const scopedNotifications = db.userNotifications.filter(
    (item) => !item.userId || item.userId === user.id
  );

  const activeDocs = scopedDocuments.filter((doc) => !doc.isDeleted);
  const trashDocs = scopedDocuments.filter((doc) => doc.isDeleted);

  const typeCounts = new Map<string, number>();
  for (const doc of activeDocs) {
    const typeId = text(doc.documentTypeId, "inconnu");
    typeCounts.set(typeId, (typeCounts.get(typeId) ?? 0) + 1);
  }
  const byType = Array.from(typeCounts.entries())
    .map(([id, count]) => ({
      label: text(db.documentTypes.find((type) => type.id === id)?.name, "Non classé"),
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const departmentCounts = new Map<string, number>();
  for (const employee of scopedUsers) {
    const department = text(employee.department, "Non renseigné");
    departmentCounts.set(department, (departmentCounts.get(department) ?? 0) + 1);
  }
  const byDepartment = Array.from(departmentCounts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const retentionParam = db.systemParameters.find(
    (param) => text(param.paramKey) === "RETENTION_DAYS"
  );
  const retentionDays = Number(retentionParam?.paramValue) || 30;

  const role = db.roles.find((item) => item.id === user.roleId);
  const agency = db.agencies.find((item) => item.id === user.agencyId);

  return {
    userName: user.fullName || user.email,
    roleName: text(role?.name, "Rôle non défini"),
    agencyName: text(agency?.name, "Siège"),
    documents: { total: activeDocs.length, trash: trashDocs.length, byType },
    folders: {
      total: scopedFolders.length,
      names: scopedFolders.slice(0, 5).map((folder) => text(folder.name, "Dossier sans nom")),
    },
    employees: {
      total: scopedUsers.length,
      active: scopedUsers.filter((item) => text(item.status).toUpperCase() === "ACTIVE").length,
      byDepartment,
    },
    leaves: {
      pending: countByStatus(db.leaveRequests, "PENDING"),
      approved: countByStatus(db.leaveRequests, "APPROVED"),
      rejected: countByStatus(db.leaveRequests, "REJECTED"),
    },
    accessRequests: {
      pending: countByStatus(db.accessRequests, "PENDING"),
      total: db.accessRequests.length,
    },
    cards: { total: db.professionalCards.length },
    notifications: {
      unread: scopedNotifications.filter((item) => item.read !== true).length,
    },
    retentionDays,
  };
}

/** Contexte textuel injecté dans l'instruction système du modèle. */
export function formatArhiContext(context: ArhiContext): string {
  const lines = [
    `Utilisateur courant : ${context.userName} — rôle ${context.roleName} — agence ${context.agencyName}.`,
    `Documents actifs dans la GED : ${context.documents.total}. Corbeille : ${context.documents.trash} document(s) (purge automatique après ${context.retentionDays} jours).`,
    `Dossiers RH : ${context.folders.total}${context.folders.names.length ? ` (${context.folders.names.join(", ")})` : ""}.`,
    `Collaborateurs : ${context.employees.total} au total, ${context.employees.active} actifs.`,
    `Demandes de congés : ${context.leaves.pending} en attente, ${context.leaves.approved} approuvées, ${context.leaves.rejected} refusées.`,
    `Demandes d'accès documentaires : ${context.accessRequests.pending} en attente sur ${context.accessRequests.total}.`,
    `Cartes professionnelles générées : ${context.cards.total}. Notifications non lues : ${context.notifications.unread}.`,
  ];
  if (context.documents.byType.length) {
    lines.push(
      `Répartition des documents par type : ${context.documents.byType
        .map((item) => `${item.label} (${item.count})`)
        .join(", ")}.`
    );
  }
  if (context.employees.byDepartment.length) {
    lines.push(
      `Collaborateurs par département : ${context.employees.byDepartment
        .map((item) => `${item.label} (${item.count})`)
        .join(", ")}.`
    );
  }
  return lines.join("\n");
}

/**
 * Réponse contextuelle déterministe, calculée sur les données réelles.
 * Utilisée quand aucune clé de modèle génératif n'est configurée.
 */
export function answerArhiQuestion(context: ArhiContext, message: string): string {
  const query = message.toLowerCase();
  const has = (...words: string[]) => words.some((word) => query.includes(word));

  if (has("bonjour", "salut", "hello", "bonsoir")) {
    return `Bonjour ${context.userName.split(" ")[0]} ! Je suis ARHI, connecté au coffre AFG BANK (${context.agencyName}).\n\nActuellement : **${context.documents.total} document(s)** en GED, **${context.employees.total} collaborateur(s)** référencés et **${context.leaves.pending} demande(s) de congé** en attente.\n\nJe peux vous détailler les documents, les effectifs, la corbeille, les demandes d'accès ou les droits liés à votre rôle (${context.roleName}).`;
  }

  if (has("corbeille", "rétention", "retention", "purge", "supprim")) {
    return `**Corbeille et rétention**\n- Documents actuellement en corbeille : **${context.documents.trash}**.\n- Délai de rétention configuré : **${context.retentionDays} jours**, après quoi la purge est automatique.\n- Restauration réservée aux rôles disposant de la permission de restauration documentaire ; la suppression définitive requiert la permission de suppression.\n\nVous retrouvez la corbeille dans le menu « Corbeille de Rétention ».`;
  }

  if (has("collaborateur", "employé", "employe", "effectif", "personnel", "équipe", "equipe")) {
    const departments = context.employees.byDepartment
      .map((item) => `- ${item.label} : ${item.count}`)
      .join("\n");
    return `**Registre des collaborateurs**\n- Total référencé : **${context.employees.total}**, dont **${context.employees.active}** avec le statut ACTIVE.\n${departments ? `\nRépartition par département :\n${departments}` : ""}\n\nLa fiche complète de chaque collaborateur est accessible depuis « Registre Collaborateurs ».`;
  }

  if (has("congé", "conge", "absence", "leave")) {
    return `**Demandes de congés**\n- En attente : **${context.leaves.pending}**\n- Approuvées : **${context.leaves.approved}**\n- Refusées : **${context.leaves.rejected}**\n\nLes validations se font dans « Workflows », selon votre rôle (${context.roleName}).`;
  }

  if (has("accès", "acces", "demande")) {
    return `**Demandes d'accès documentaires**\n- En attente de validation : **${context.accessRequests.pending}**\n- Total enregistré : **${context.accessRequests.total}**\n\nLes demandes en attente sont traitées dans « Workflows » par les rôles habilités.`;
  }

  if (has("rôle", "role", "droit", "permission", "admin", "habilitation")) {
    return `**Vos habilitations**\nVotre compte ${context.userName} utilise le rôle **${context.roleName}** sur l'agence ${context.agencyName}.\n\nLes rôles de la plateforme (SUPER_ADMIN, ADMIN, DRH, RH_MANAGER, AUDITOR, AGENT_ADMIN, EMPLOYEE, RETIRED) et leurs permissions détaillées sont listés dans « Rôles & Permissions », réservé aux administrateurs.`;
  }

  if (has("dossier", "folder")) {
    const names = context.folders.names.length ? `\n- ${context.folders.names.join("\n- ")}` : "";
    return `**Dossiers RH**\n- Nombre de dossiers : **${context.folders.total}**${names ? `\n\nDerniers dossiers :${names}` : ""}\n\nGestion complète depuis le menu « Dossiers RH ».`;
  }

  if (has("carte", "badge", "accréditation", "accreditation")) {
    return `**Cartes professionnelles**\n- Cartes générées : **${context.cards.total}**\n\nLa génération d'une carte nécessite une photo 4x4 importée sur la fiche du collaborateur, puis l'action « Générer la carte » dans « Cartes Professionnelles ».`;
  }

  if (has("notification", "alerte")) {
    return `**Notifications**\n- Notifications non lues pour votre compte : **${context.notifications.unread}**\n\nLe détail est disponible dans le menu « Notifications ».`;
  }

  if (has("document", "archive", "ged", "fichier", "pdf", "statistique", "stat", "combien", "nombre")) {
    const breakdown = context.documents.byType.length
      ? `\n\nRépartition par type :\n${context.documents.byType.map((item) => `- ${item.label} : ${item.count}`).join("\n")}`
      : "\n\nAucun document n'est encore indexé : versez une première pièce depuis « Fichiers & Documents ».";
    return `**État de la GED (${context.agencyName})**\n- Documents actifs : **${context.documents.total}**\n- Documents en corbeille : **${context.documents.trash}**\n- Dossiers RH : **${context.folders.total}**${breakdown}`;
  }

  return `Je suis ARHI, l'assistant du système AFG BANK. Voici l'état réel du coffre pour votre compte (${context.roleName}, ${context.agencyName}) :\n\n- Documents actifs : **${context.documents.total}**\n- Corbeille : **${context.documents.trash}** (rétention ${context.retentionDays} jours)\n- Collaborateurs : **${context.employees.total}** (${context.employees.active} actifs)\n- Congés en attente : **${context.leaves.pending}**\n- Demandes d'accès en attente : **${context.accessRequests.pending}**\n- Cartes professionnelles : **${context.cards.total}**\n\nPosez-moi une question sur les documents, les collaborateurs, les congés, la corbeille ou vos droits d'accès.`;
}
