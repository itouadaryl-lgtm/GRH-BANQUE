// server/data/demo-data.ts
// Jeu de démonstration ARHI : archives RH, dossiers, demandes d'accès, badges et journal.
// Injecté une seule fois au démarrage lorsque le coffre-fort est vide.

import crypto from "crypto";
import type { Database } from "../store/database.js";

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const pseudo = (seed: string, min: number, max: number) => {
  const slice = parseInt(sha256(seed).slice(0, 8), 16);
  return min + (slice % (max - min));
};

interface DocumentPlan {
  suffix: string;
  typeId: string;
  description: (name: string) => string;
  mime?: string;
  expiresAt?: () => string;
  version?: number;
}

const PLANS: DocumentPlan[] = [
  {
    suffix: "Contrat_CDI",
    typeId: "dt-contrat",
    description: (name) => `Contrat à durée indéterminée signé par ${name}, dossier RH centralisé.`,
    version: 2,
  },
  {
    suffix: "Bulletin_paie",
    typeId: "dt-paie",
    description: (name) => `Bulletin de salaire mensuel de ${name}, visé par la paie.`,
  },
  {
    suffix: "Piece_identite",
    typeId: "dt-identite",
    description: (name) => `Copie de la pièce d'identité de ${name}, scannée au guichet RH.`,
    mime: "image/jpeg",
    expiresAt: () => inDays(24),
  },
  {
    suffix: "Attestation_CNSS",
    typeId: "dt-cnss",
    description: (name) => `Déclaration sociale CNSS de ${name}, trimestre en cours.`,
  },
  {
    suffix: "Diplome_Master",
    typeId: "dt-diplome",
    description: (name) => `Diplôme de niveau master présenté par ${name} à l'embauche.`,
  },
];

export function seedDemoData(db: Database): boolean {
  if (db.documents.length > 0) return false;

  const staff = db.users.filter((user) => {
    const role = db.roles.find((r) => r.id === user.roleId);
    return role?.name !== "CLIENT" && user.status !== "INACTIVE";
  });
  if (staff.length === 0) return false;

  const now = new Date();
  const documents: Record<string, unknown>[] = [];
  const folders: Record<string, unknown>[] = [];
  const logs: Record<string, unknown>[] = [];

  staff.forEach((employee, employeeIndex) => {
    folders.push({
      id: `folder-${employee.id}`,
      name: `Dossier Employé — ${employee.fullName}`,
      type: "EMPLOYEE",
      agencyId: employee.agencyId,
      ownerId: employee.id,
      path: `/RH/${employee.matricule}`,
      color: "gold",
      icon: "FolderClosed",
      accessLevel: "restricted",
      description: `Dossier RH 360° de ${employee.fullName} (${employee.position ?? "collaborateur"}).`,
      documentCount: PLANS.length,
      isDeleted: false,
      createdAt: daysAgo(420),
      updatedAt: daysAgo(3),
    });

    PLANS.forEach((plan, planIndex) => {
      const id = `doc-${employee.id}-${planIndex}`;
      const fileName = `${plan.suffix}_${String(employee.lastName ?? employee.fullName).replace(/\s+/g, "_")}.${plan.mime === "image/jpeg" ? "jpg" : "pdf"}`;
      const uploadedAt = daysAgo(planIndex === 1 ? pseudo(id, 1, 40) : pseudo(id, 45, 380));

      documents.push({
        id,
        fileName,
        originalFileName: fileName,
        filePath: `/${employee.agencyId}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${id}.bin`,
        fileSize: pseudo(`${id}-size`, 120_000, 4_800_000),
        mimeType: plan.mime ?? "application/pdf",
        checksum: sha256(id),
        documentTypeId: plan.typeId,
        employeeId: employee.id,
        folderId: `folder-${employee.id}`,
        agencyId: employee.agencyId,
        uploadedById: employee.id,
        version: plan.version ?? 1,
        description: plan.description(employee.fullName ?? "le collaborateur"),
        tags: ["AFG", "RH", plan.suffix],
        isDeleted: false,
        uploadDate: uploadedAt,
        createdAt: uploadedAt,
        updatedAt: uploadedAt,
        ...(plan.expiresAt && employeeIndex % 3 === 0 ? { expiresAt: plan.expiresAt() } : {}),
      });
    });
  });

  // Pièces en corbeille (rétention 30 jours)
  const deletedSource = documents.slice(0, 3);
  deletedSource.forEach((doc, index) => {
    documents.push({
      ...doc,
      id: `${doc.id}-trash`,
      originalFileName: `ARCHIVE_${String(doc.originalFileName)}`,
      isDeleted: true,
      deletedAt: daysAgo(4 + index),
      deletedByUserId: staff[0].id,
      retentionDate: inDays(26 - index),
      uploadDate: daysAgo(300 + index),
    });
  });

  // Journal d'audit
  const auditActions = ["UPLOAD", "CONSULT", "DOWNLOAD", "UPDATE"];
  documents.slice(0, 26).forEach((doc, index) => {
    const actor = staff[index % staff.length];
    const agency = db.agencies.find((a) => a.id === actor.agencyId);
    const role = db.roles.find((r) => r.id === actor.roleId);
    logs.push({
      id: `log-seed-${index}`,
      userId: actor.id,
      userFullName: actor.fullName,
      userPhotoUrl: actor.photoUrl,
      userRoleName: role?.name ?? "EMPLOYEE",
      action: auditActions[index % auditActions.length],
      entityType: "Document",
      entityLabel: doc.originalFileName,
      ipAddress: `10.20.${index % 12}.${20 + index}`,
      userAgent: "ARHI Desktop · Libreville",
      timestamp: daysAgo(index * 0.7 + 0.2),
      agencyCode: agency?.code ?? "SIEGE",
      agencyId: agency?.id ?? "ag-siege",
    });
  });

  const requester = staff[2] ?? staff[0];
  const reviewer = staff[1] ?? staff[0];
  const accessRequests = [
    {
      id: "req-demo-1",
      documentId: documents[1]?.id,
      requesterId: requester.id,
      requestedById: requester.id,
      reason: "Vérification des indemnités de congés avant clôture comptable.",
      status: "pending",
      priority: "high",
      createdAt: daysAgo(2),
      updatedAt: daysAgo(2),
      requestedAt: daysAgo(2),
    },
    {
      id: "req-demo-2",
      documentId: documents[4]?.id,
      requesterId: staff[3]?.id ?? requester.id,
      requestedById: staff[3]?.id ?? requester.id,
      reason: "Audit interne du dossier de fin de carrière.",
      status: "pending",
      priority: "medium",
      createdAt: daysAgo(1),
      updatedAt: daysAgo(1),
      requestedAt: daysAgo(1),
    },
    {
      id: "req-demo-3",
      documentId: documents[6]?.id,
      requesterId: staff[4]?.id ?? requester.id,
      requestedById: staff[4]?.id ?? requester.id,
      reason: "Consultation inter-agences pour rapprochement CNSS.",
      status: "approved",
      priority: "low",
      reviewedById: reviewer.id,
      reviewedAt: daysAgo(5),
      approverComment: "Accordé pour 48 h, traçabilité COBAC activée.",
      createdAt: daysAgo(6),
      updatedAt: daysAgo(5),
      requestedAt: daysAgo(6),
    },
  ];

  const professionalCards = staff.slice(0, 6).map((employee) => ({
    id: `card-${employee.id}`,
    employeeId: employee.id,
    cardNumber: `AFGBANK-2026-${employee.matricule}`,
    issueDate: daysAgo(120).slice(0, 10),
    expiryDate: inDays(610).slice(0, 10),
    qrCodeUrl: `https://archives-rh.afgbank.ga/verify/card/AFGBANK-2026-${employee.matricule}`,
    status: "ACTIVE",
    generatedAt: daysAgo(120),
    generatedById: staff[0].id,
  }));

  db.documents.push(...documents);
  db.folders.push(...folders);
  db.activityLogs.unshift(...logs);
  db.accessRequests.push(...accessRequests);
  db.professionalCards.push(...professionalCards);
  db.scheduleSave();

  console.log(
    `[ARHI] Jeu de démonstration injecté : ${documents.length} documents, ${folders.length} dossiers, ${logs.length} entrées d'audit.`
  );
  return true;
}
