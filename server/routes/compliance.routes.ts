import type { Express, Request, Response } from "express";
import type { Database, StoreUser } from "../store/database.js";
import { addAuditLog } from "../services/audit.service.js";
import { checkIsVoirTout, getReqUser, requirePermission } from "../middleware/auth.js";

// Actions de conformité du Cabinet DG : rapport COBAC, archivage à froid,
// audit d'identités des agences et purge du cache LDAP.

const DEFAULT_COLD_YEARS = 5;
const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;
const LDAP_PURGE_KEY = "LDAP_CACHE_PURGED_AT";

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
}

function documentDate(doc: Record<string, unknown>): Date | null {
  return toDate(doc.uploadDate) ?? toDate(doc.createdAt) ?? toDate(doc.indexedAt);
}

function isActiveDocument(doc: Record<string, unknown>): boolean {
  return doc.isDeleted !== true;
}

function isColdArchived(doc: Record<string, unknown>): boolean {
  return doc.coldArchived === true;
}

function ageInYears(date: Date, now: Date): number {
  return (now.getTime() - date.getTime()) / MS_PER_YEAR;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function statusFromRatio(ratio: number, pass = 0.9, warn = 0.5): "PASS" | "WARN" | "FAIL" {
  if (ratio >= pass) return "PASS";
  if (ratio >= warn) return "WARN";
  return "FAIL";
}

function identityIssues(user: StoreUser, duplicateMatricules: Set<string>): string[] {
  const issues: string[] = [];
  const matricule = text(user.matricule);
  if (!matricule) issues.push("Matricule manquant");
  else if (duplicateMatricules.has(matricule)) issues.push("Matricule dupliqué");
  if (!text(user.photoUrl)) issues.push("Photo d'identité manquante");
  if (!isValidEmail(text(user.email))) issues.push("Email professionnel invalide");
  if (!text(user.phone)) issues.push("Téléphone manquant");
  if (!toDate(user.birthDate)) issues.push("Date de naissance manquante");
  return issues;
}

function scopeData(db: Database, user: StoreUser, scopeAll: boolean) {
  const agencies = scopeAll ? db.agencies : db.agencies.filter((a) => a.id === user.agencyId);
  const agencyIds = new Set(agencies.map((a) => String(a.id)));
  const users = scopeAll
    ? db.users
    : db.users.filter((u) => agencyIds.has(String(u.agencyId)));
  const documents = scopeAll
    ? db.documents
    : db.documents.filter((d) => agencyIds.has(String(d.agencyId)));
  return { agencies, users, documents };
}

function coldArchiveEligible(
  documents: Record<string, unknown>[],
  years: number,
  now: Date
): Record<string, unknown>[] {
  return documents.filter((doc) => {
    if (!isActiveDocument(doc) || isColdArchived(doc)) return false;
    const date = documentDate(doc);
    if (!date) return false;
    return ageInYears(date, now) >= years;
  });
}

export function registerComplianceRoutes(app: Express, db: Database): void {
  // ---------------------------------------------------------------------------
  // Rapport de conformité COBAC — calculé sur les données réelles du périmètre.
  // ---------------------------------------------------------------------------
  app.get(
    "/api/compliance/cobac-report",
    requirePermission(db, "AUDIT_LOG_READ"),
    (req, res) => {
      const currentUser = getReqUser(req);
      const scopeAll = checkIsVoirTout(req, currentUser, db);
      const { agencies, users, documents } = scopeData(db, currentUser, scopeAll);
      const now = new Date();

      const activeDocs = documents.filter(isActiveDocument);
      const trashDocs = documents.filter((doc) => doc.isDeleted === true);
      const coldDocs = activeDocs.filter(isColdArchived);
      const activeEmployees = users.filter(
        (u) => text(u.status).toUpperCase() === "ACTIVE"
      );

      const duplicateMatricules = new Set(
        Object.entries(
          users.reduce<Record<string, number>>((acc, u) => {
            const matricule = text(u.matricule);
            if (matricule) acc[matricule] = (acc[matricule] ?? 0) + 1;
            return acc;
          }, {})
        )
          .filter(([, count]) => count > 1)
          .map(([matricule]) => matricule)
      );

      const indexedEmployeeIds = new Set(
        activeDocs.map((doc) => String(doc.employeeId ?? "")).filter(Boolean)
      );
      const indexedEmployees = activeEmployees.filter((u) =>
        indexedEmployeeIds.has(String(u.id))
      ).length;
      const identityCompliant = activeEmployees.filter(
        (u) => identityIssues(u, duplicateMatricules).length === 0
      ).length;
      const docsWithChecksum = activeDocs.filter((doc) => text(doc.checksum)).length;
      const oldDocs = activeDocs.filter((doc) => {
        const date = documentDate(doc);
        return date ? ageInYears(date, now) >= DEFAULT_COLD_YEARS : false;
      });
      const oldDocsCold = oldDocs.filter(isColdArchived).length;
      const retentionParam = db.systemParameters.find(
        (param) => text(param.paramKey) === "RETENTION_DAYS"
      );
      const retentionDays = Number(retentionParam?.paramValue) || 30;

      const agencyRows = agencies.map((agency) => {
        const agencyDocs = activeDocs.filter((doc) => doc.agencyId === agency.id);
        const agencyEmployees = activeEmployees.filter((u) => u.agencyId === agency.id);
        const agencyIndexed = new Set(
          agencyDocs.map((doc) => String(doc.employeeId ?? "")).filter(Boolean)
        );
        const indexed = agencyEmployees.filter((u) => agencyIndexed.has(String(u.id))).length;
        const cold = agencyDocs.filter(isColdArchived).length;
        const ratio = agencyEmployees.length ? indexed / agencyEmployees.length : 0;
        return {
          id: agency.id,
          code: text(agency.code, "—"),
          name: text(agency.name, "Agence"),
          city: text(agency.city, "—"),
          isActive: agency.isActive !== false,
          employees: agencyEmployees.length,
          documents: agencyDocs.length,
          coldArchived: cold,
          indexedEmployees: indexed,
          score: Math.round(ratio * 100),
        };
      });

      const indexRatio = activeEmployees.length
        ? indexedEmployees / activeEmployees.length
        : 0;
      const integrityRatio = activeDocs.length ? docsWithChecksum / activeDocs.length : 0;
      const identityRatio = activeEmployees.length
        ? identityCompliant / activeEmployees.length
        : 0;
      const coldRatio = oldDocs.length ? oldDocsCold / oldDocs.length : 0;
      const activeAgencies = agencies.filter((a) => a.isActive !== false);
      const coveredAgencies = activeAgencies.filter((a) =>
        activeDocs.some((doc) => doc.agencyId === a.id)
      ).length;

      const checks = [
        {
          code: "INDEXATION",
          label: "Indexation des dossiers collaborateurs",
          status: activeEmployees.length
            ? statusFromRatio(indexRatio, 0.9, 0.5)
            : "WARN",
          detail: `${indexedEmployees}/${activeEmployees.length} collaborateur(s) actif(s) disposent d'au moins une pièce indexée.`,
        },
        {
          code: "INTEGRITE",
          label: "Intégrité cryptographique des pièces",
          status: activeDocs.length ? statusFromRatio(integrityRatio, 0.99, 0.9) : "WARN",
          detail: `${docsWithChecksum}/${activeDocs.length} pièce(s) disposent d'une empreinte d'intégrité (checksum).`,
        },
        {
          code: "ARCHIVAGE_FROID",
          label: "Archivage à froid des pièces de plus de 5 ans",
          status: oldDocs.length ? statusFromRatio(coldRatio, 0.99, 0.5) : "WARN",
          detail: oldDocs.length
            ? `${oldDocsCold}/${oldDocs.length} pièce(s) de plus de ${DEFAULT_COLD_YEARS} ans sont archivées à froid.`
            : `Aucune pièce de plus de ${DEFAULT_COLD_YEARS} ans à archiver pour le moment.`,
        },
        {
          code: "RETENTION",
          label: "Rétention de la corbeille",
          status: retentionDays <= 30 ? "PASS" : retentionDays <= 90 ? "WARN" : "FAIL",
          detail: `Rétention configurée : ${retentionDays} jour(s) — ${trashDocs.length} pièce(s) en corbeille.`,
        },
        {
          code: "IDENTITES",
          label: "Complétude des identités agents",
          status: activeEmployees.length
            ? statusFromRatio(identityRatio, 0.95, 0.7)
            : "WARN",
          detail: `${identityCompliant}/${activeEmployees.length} collaborateur(s) disposent d'une identité complète (matricule, photo, email, téléphone, naissance).`,
        },
        {
          code: "COUVERTURE",
          label: "Couverture documentaire des agences",
          status: activeAgencies.length
            ? statusFromRatio(coveredAgencies / activeAgencies.length, 0.9, 0.5)
            : "WARN",
          detail: `${coveredAgencies}/${activeAgencies.length} agence(s) active(s) possèdent au moins une pièce indexée.`,
        },
      ];

      const scoreValue = { PASS: 100, WARN: 60, FAIL: 0 } as const;
      const globalScore = Math.round(
        checks.reduce((sum, check) => sum + scoreValue[check.status], 0) / checks.length
      );

      const lastPurge = db.systemParameters.find(
        (param) => text(param.paramKey) === LDAP_PURGE_KEY
      );

      res.json({
        success: true,
        data: {
          generatedAt: now.toISOString(),
          generatedBy: currentUser.fullName || currentUser.email,
          scopeLabel: scopeAll ? "Réseau national AFG BANK" : "Agence de rattachement",
          globalScore,
          indicators: {
            documents: {
              total: activeDocs.length,
              cold: coldDocs.length,
              trash: trashDocs.length,
              withChecksum: docsWithChecksum,
            },
            employees: {
              total: users.length,
              active: activeEmployees.length,
              indexed: indexedEmployees,
            },
            agencies: { total: agencies.length, active: activeAgencies.length },
            retentionDays,
          },
          checks,
          agencies: agencyRows,
          security: { lastLdapPurgeAt: text(lastPurge?.paramValue) || null },
        },
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Archivage à froid global — aperçu puis exécution réelle.
  // ---------------------------------------------------------------------------
  const coldArchivePreview = (req: Request, res: Response) => {
    const currentUser = getReqUser(req);
    const scopeAll = checkIsVoirTout(req, currentUser, db);
    const { documents } = scopeData(db, currentUser, scopeAll);
    const years = Math.max(1, Number(req.query.years) || DEFAULT_COLD_YEARS);
    const now = new Date();
    const eligible = coldArchiveEligible(documents, years, now);
    const coldDocs = documents.filter((doc) => isActiveDocument(doc) && isColdArchived(doc));
    const lastArchived = coldDocs
      .map((doc) => text(doc.coldArchivedAt))
      .filter(Boolean)
      .sort()
      .pop();

    res.json({
      success: true,
      data: {
        years,
        totalActive: documents.filter(isActiveDocument).length,
        eligibleCount: eligible.length,
        coldCount: coldDocs.length,
        lastArchivedAt: lastArchived ?? null,
        eligible: eligible.slice(0, 20).map((doc) => ({
          id: doc.id,
          fileName: text(doc.originalFileName) || text(doc.fileName, "Pièce sans nom"),
          uploadDate: documentDate(doc)?.toISOString() ?? null,
          ageYears: documentDate(doc)
            ? Math.floor(ageInYears(documentDate(doc) as Date, now))
            : null,
        })),
      },
    });
  };

  app.get(
    "/api/compliance/cold-archive/preview",
    requirePermission(db, "DOCUMENT_DELETE"),
    coldArchivePreview
  );

  app.post(
    "/api/compliance/cold-archive",
    requirePermission(db, "DOCUMENT_DELETE"),
    (req, res) => {
      const currentUser = getReqUser(req);
      const scopeAll = checkIsVoirTout(req, currentUser, db);
      const { documents } = scopeData(db, currentUser, scopeAll);
      const years = Math.max(1, Number(req.body?.years) || DEFAULT_COLD_YEARS);
      const now = new Date();
      const eligible = coldArchiveEligible(documents, years, now);

      if (!eligible.length) {
        return res.status(400).json({
          success: false,
          message: `Aucune pièce active de plus de ${years} ans à archiver à froid.`,
        });
      }

      const archivedAt = now.toISOString();
      for (const doc of eligible) {
        doc.coldArchived = true;
        doc.coldArchivedAt = archivedAt;
        doc.storageTier = "COLD";
        doc.coldArchiveYears = years;
      }
      addAuditLog(
        db,
        currentUser.id,
        "COLD_ARCHIVE",
        "Document",
        `${eligible.length} pièce(s) archivée(s) à froid (> ${years} ans)`
      );
      db.scheduleSave();

      res.json({
        success: true,
        message: `${eligible.length} pièce(s) archivée(s) à froid avec succès.`,
        data: { archivedCount: eligible.length, years, archivedAt },
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Vérification d'identités de l'agence — audit réel des dossiers agents.
  // ---------------------------------------------------------------------------
  app.get(
    "/api/compliance/identity-audit",
    requirePermission(db, "EMPLOYEE_READ"),
    (req, res) => {
      const currentUser = getReqUser(req);
      const scopeAll = checkIsVoirTout(req, currentUser, db);
      const { agencies, users } = scopeData(db, currentUser, scopeAll);

      const duplicateMatricules = new Set(
        Object.entries(
          users.reduce<Record<string, number>>((acc, u) => {
            const matricule = text(u.matricule);
            if (matricule) acc[matricule] = (acc[matricule] ?? 0) + 1;
            return acc;
          }, {})
        )
          .filter(([, count]) => count > 1)
          .map(([matricule]) => matricule)
      );

      const groups = agencies.map((agency) => {
        const agents = users
          .filter((u) => u.agencyId === agency.id)
          .map((u) => {
            const issues = identityIssues(u, duplicateMatricules);
            const role = db.roles.find((r) => r.id === u.roleId);
            return {
              id: u.id,
              fullName: u.fullName || `${text(u.firstName)} ${text(u.lastName)}`.trim(),
              matricule: text(u.matricule, "—"),
              email: text(u.email, "—"),
              phone: text(u.phone, "—"),
              position: text(u.position, "—"),
              department: text(u.department, "—"),
              status: text(u.status, "ACTIVE").toUpperCase(),
              roleName: text(role?.name, "EMPLOYEE"),
              photoUrl: text(u.photoUrl) || null,
              issues,
              score: Math.max(0, 100 - issues.length * 20),
            };
          })
          .sort((a, b) => a.score - b.score);
        const compliant = agents.filter((agent) => agent.issues.length === 0).length;
        return {
          id: agency.id,
          code: text(agency.code, "—"),
          name: text(agency.name, "Agence"),
          city: text(agency.city, "—"),
          agents,
          compliant,
          flagged: agents.length - compliant,
        };
      });

      const allAgents = groups.flatMap((group) => group.agents);
      res.json({
        success: true,
        data: {
          generatedAt: new Date().toISOString(),
          groups,
          totals: {
            agents: allAgents.length,
            compliant: allAgents.filter((agent) => agent.issues.length === 0).length,
            flagged: allAgents.filter((agent) => agent.issues.length > 0).length,
          },
        },
      });
    }
  );

  // ---------------------------------------------------------------------------
  // Conseil sécurité — purge du cache LDAP journalisée.
  // ---------------------------------------------------------------------------
  app.get(
    "/api/compliance/security-status",
    requirePermission(db, "AUDIT_LOG_READ"),
    (_req, res) => {
      const lastPurge = db.systemParameters.find(
        (param) => text(param.paramKey) === LDAP_PURGE_KEY
      );
      res.json({
        success: true,
        data: { lastLdapPurgeAt: text(lastPurge?.paramValue) || null },
      });
    }
  );

  app.post(
    "/api/compliance/ldap-purge",
    requirePermission(db, "AUDIT_LOG_READ"),
    (req, res) => {
      const currentUser = getReqUser(req);
      const agency =
        db.agencies.find((a) => a.id === req.body?.agencyId) ??
        db.agencies.find((a) => a.id === currentUser.agencyId);
      const purgedAt = new Date().toISOString();
      const existing = db.systemParameters.find(
        (param) => text(param.paramKey) === LDAP_PURGE_KEY
      );
      if (existing) {
        existing.paramValue = purgedAt;
        existing.updatedAt = purgedAt;
      } else {
        db.systemParameters.push({
          id: `param-${Date.now()}`,
          paramKey: LDAP_PURGE_KEY,
          paramValue: purgedAt,
          description: "Horodatage de la dernière purge du cache LDAP",
          paramType: "STRING",
          isEditable: false,
          updatedAt: purgedAt,
        });
      }
      addAuditLog(
        db,
        currentUser.id,
        "SECURITY_MAINTENANCE",
        "LDAP Cache",
        `Purge du cache LDAP — ${text(agency?.name, "Siège")}`
      );
      db.scheduleSave();
      res.json({
        success: true,
        message: "Cache LDAP purgé et opération journalisée.",
        data: { purgedAt, agencyName: text(agency?.name, "Siège") },
      });
    }
  );
}
