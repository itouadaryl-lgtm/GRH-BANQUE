import type { Express } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import multer from "multer";
import type { Database } from "../store/database.js";
import { addAuditLog } from "../services/audit.service.js";
import { checkIsVoirTout, getReqUser, requirePermission } from "../middleware/auth.js";

// Répertoire de stockage physique des pièces GED (volume dédié en dev)
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) =>
    cb(null, `${Date.now()}-${crypto.randomBytes(4).toString("hex")}${path.extname(file.originalname)}`),
});
const uploadSingle = multer({ storage: uploadStorage, limits: { fileSize: 50 * 1024 * 1024 } });

function canReadDocument(
  req: Parameters<typeof checkIsVoirTout>[0],
  db: Database,
  doc: Record<string, unknown>
): boolean {
  const currentUser = getReqUser(req);
  if (checkIsVoirTout(req, currentUser, db)) return true;
  if (doc.agencyId !== currentUser.agencyId) return false;
  const roleObj = db.roles.find((r) => r.id === currentUser.roleId);
  const perms = (roleObj?.permissions as string[] | undefined) ?? [];
  if (perms.includes("*") || perms.includes("DOCUMENT_READ")) return true;
  return perms.includes("OWN_DOCUMENT_READ") && doc.employeeId === currentUser.id;
}

export function registerDocumentsRoutes(app: Express, db: Database): void {
  app.get("/api/documents", (req, res) => {
    const currentUser = getReqUser(req);
    const isVoirTout = checkIsVoirTout(req, currentUser, db);
    const { search, category, type, employee, isDeleted } = req.query;
    let list = db.documents;

    if (isDeleted === "true") {
      list = db.documents.filter((d) => d.isDeleted);
    } else {
      list = db.documents.filter((d) => !d.isDeleted);
    }

    if (!isVoirTout) {
      list = list.filter((d) => d.agencyId === currentUser.agencyId);
    }

    // Lecture restreinte au dossier personnel (OWN_DOCUMENT_READ) sans DOCUMENT_READ global
    const roleObj = db.roles.find((r) => r.id === currentUser.roleId);
    const perms = (roleObj?.permissions as string[] | undefined) ?? [];
    if (!perms.includes("*") && !perms.includes("DOCUMENT_READ")) {
      list = perms.includes("OWN_DOCUMENT_READ")
        ? list.filter((d) => d.employeeId === currentUser.id)
        : [];
    }

    if (search) {
      const s = String(search).toLowerCase();
      list = list.filter(
        (d) =>
          String(d.originalFileName).toLowerCase().includes(s) ||
          String(d.description || "").toLowerCase().includes(s)
      );
    }

    if (category) {
      const validTypes = db.documentTypes
        .filter((dt) => dt.categoryId === category)
        .map((dt) => dt.id);
      list = list.filter((d) => validTypes.includes(d.documentTypeId as string));
    }

    if (type) {
      list = list.filter((d) => d.documentTypeId === type);
    }

    if (employee) {
      list = list.filter((d) => d.employeeId === employee);
    }

    res.json({ success: true, data: list });
  });

  app.post("/api/documents", requirePermission(db, "DOCUMENT_CREATE"), (req, res) => {
    const currentUser = getReqUser(req);
    const { originalFileName, documentTypeId, employeeId, description, fileSize, mimeType } = req.body;

    const newDoc = {
      id: `doc-${Date.now()}`,
      fileName: originalFileName,
      originalFileName,
      filePath: `/${currentUser.agencyId}/2026/05/${Date.now()}.bin`,
      fileSize: fileSize || 532000,
      mimeType: mimeType || "application/pdf",
      checksum: `sha-${Math.random().toString(36).substr(2, 9)}`,
      documentTypeId,
      employeeId: employeeId || currentUser.id,
      agencyId: currentUser.agencyId,
      uploadedById: currentUser.id,
      version: 1,
      description: description || "Téléversé manuellement",
      isDeleted: false,
      uploadDate: new Date().toISOString(),
    };

    db.documents.unshift(newDoc);
    addAuditLog(db, currentUser.id, "UPLOAD", "Document", originalFileName);

    const folderExists = db.folders.find((f) => f.ownerId === employeeId);
    if (!folderExists && employeeId) {
      const empUser = db.users.find((u) => u.id === employeeId);
      db.folders.push({
        id: `f-${Date.now()}`,
        name: `Dossier Employé - ${empUser?.fullName || "Collaborateur"}`,
        type: "EMPLOYEE",
        ownerId: employeeId,
        agencyId: currentUser.agencyId,
        description: `Dossier auto-créé lors de l'upload`,
        isDeleted: false,
        createdAt: new Date().toISOString(),
      });
    }

    db.scheduleSave();
    res.json({ success: true, message: "Document téléversé et indexé avec succès !", data: newDoc });
  });

  // Import réel d'une pièce : le fichier est stocké sur le volume GED
  app.post(
    "/api/documents/upload",
    requirePermission(db, "DOCUMENT_CREATE"),
    uploadSingle.single("file"),
    (req, res) => {
      const currentUser = getReqUser(req);
      const file = req.file;

      if (!file) {
        return res.status(400).json({ success: false, message: "Aucun fichier reçu." });
      }

      const { documentTypeId, employeeId, description, originalFileName } = req.body;
      const finalName =
        (originalFileName as string) || Buffer.from(file.originalname, "latin1").toString("utf8");

      const newDoc = {
        id: `doc-${Date.now()}`,
        fileName: finalName,
        originalFileName: finalName,
        storedFileName: file.filename,
        filePath: `/uploads/${file.filename}`,
        fileSize: file.size,
        mimeType: file.mimetype || "application/octet-stream",
        checksum: crypto.createHash("sha256").update(fs.readFileSync(file.path)).digest("hex"),
        documentTypeId,
        employeeId: employeeId || currentUser.id,
        agencyId: currentUser.agencyId,
        uploadedById: currentUser.id,
        version: 1,
        description: description || "Téléversé manuellement",
        isDeleted: false,
        uploadDate: new Date().toISOString(),
      };

      db.documents.unshift(newDoc);
      addAuditLog(db, currentUser.id, "UPLOAD", "Document", finalName);

      const folderExists = db.folders.find((f) => f.ownerId === employeeId);
      if (!folderExists && employeeId) {
        const empUser = db.users.find((u) => u.id === employeeId);
        db.folders.push({
          id: `f-${Date.now()}`,
          name: `Dossier Employé - ${empUser?.fullName || "Collaborateur"}`,
          type: "EMPLOYEE",
          ownerId: employeeId,
          agencyId: currentUser.agencyId,
          description: `Dossier auto-créé lors de l'upload`,
          isDeleted: false,
          createdAt: new Date().toISOString(),
        });
      }

      db.scheduleSave();
      res.json({
        success: true,
        message: "Document téléversé et indexé avec succès !",
        data: newDoc,
      });
    }
  );

  // Téléchargement du fichier original importé
  app.get("/api/documents/:id/download", (req, res) => {
    const currentUser = getReqUser(req);
    const doc = db.documents.find((d) => d.id === req.params.id);

    if (!doc || doc.isDeleted) {
      return res.status(404).json({ success: false, message: "Document non trouvé" });
    }
    if (!canReadDocument(req, db, doc)) {
      return res.status(403).json({ success: false, message: "Accès refusé à ce document." });
    }

    const storedFileName = doc.storedFileName as string | undefined;
    if (!storedFileName) {
      return res
        .status(404)
        .json({ success: false, message: "Fichier source non disponible pour cette archive." });
    }

    const fullPath = path.join(UPLOAD_DIR, path.basename(storedFileName));
    if (!fs.existsSync(fullPath)) {
      return res
        .status(404)
        .json({ success: false, message: "Fichier source introuvable sur le coffre-fort." });
    }

    addAuditLog(db, currentUser.id, "DOWNLOAD", "Document", doc.originalFileName as string);
    return res.download(fullPath, doc.originalFileName as string);
  });

  app.delete("/api/documents/:id", requirePermission(db, "DOCUMENT_DELETE"), (req, res) => {
    const currentUser = getReqUser(req);
    const doc = db.documents.find((d) => d.id === req.params.id);

    if (!doc) {
      return res.status(404).json({ success: false, message: "Document non trouvé" });
    }

    doc.isDeleted = true;
    doc.deletedAt = new Date().toISOString();
    doc.deletedByUserId = currentUser.id;
    doc.retentionDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

    addAuditLog(db, currentUser.id, "DELETE", "Document", doc.originalFileName as string);
    db.scheduleSave();
    res.json({ success: true, message: "Document déplacé vers la Corbeille." });
  });

  app.post("/api/documents/:id/restore", requirePermission(db, "DOCUMENT_RESTORE"), (req, res) => {
    const currentUser = getReqUser(req);
    const doc = db.documents.find((d) => d.id === req.params.id);

    if (!doc) {
      return res.status(404).json({ success: false, message: "Document non trouvé" });
    }

    doc.isDeleted = false;
    doc.deletedAt = undefined;
    doc.deletedByUserId = undefined;
    doc.retentionDate = undefined;

    addAuditLog(db, currentUser.id, "RESTORE", "Document", doc.originalFileName as string);
    db.scheduleSave();
    res.json({ success: true, message: "Document restauré avec succès !" });
  });

  app.delete("/api/documents/:id/permanent", requirePermission(db, "DOCUMENT_DELETE"), (req, res) => {
    const currentUser = getReqUser(req);
    const docIndex = db.documents.findIndex((d) => d.id === req.params.id);

    if (docIndex === -1) {
      return res.status(404).json({ success: false, message: "Document non trouvé" });
    }

    const doc = db.documents[docIndex];
    if (doc.storedFileName) {
      const storedPath = path.join(UPLOAD_DIR, path.basename(doc.storedFileName as string));
      if (fs.existsSync(storedPath)) fs.unlinkSync(storedPath);
    }
    db.documents.splice(docIndex, 1);

    addAuditLog(db, currentUser.id, "PERM_DELETE", "Document", doc.originalFileName as string);
    db.scheduleSave();
    res.json({ success: true, message: "Document définitivement purgé du disque." });
  });

  app.delete("/api/trash/empty", requirePermission(db, "DOCUMENT_DELETE"), (req, res) => {
    const currentUser = getReqUser(req);
    const deletedCount = db.documents.filter((d) => d.isDeleted).length;
    db.documents.splice(0, db.documents.length, ...db.documents.filter((d) => !d.isDeleted));

    addAuditLog(db, currentUser.id, "PERM_DELETE", "Corbeille", `${deletedCount} documents purgés`);
    db.scheduleSave();
    res.json({ success: true, message: "La corbeille a été vidée." });
  });

  app.put("/api/documents/:id", requirePermission(db, "DOCUMENT_UPDATE"), (req, res) => {
    const currentUser = getReqUser(req);
    const { id } = req.params;
    const { originalFileName, documentTypeId, employeeId, description, fileSize, mimeType, version } =
      req.body;
    const docIdx = db.documents.findIndex((d) => d.id === id);
    if (docIdx !== -1) {
      db.documents[docIdx] = {
        ...db.documents[docIdx],
        originalFileName:
          originalFileName !== undefined ? originalFileName : db.documents[docIdx].originalFileName,
        documentTypeId:
          documentTypeId !== undefined ? documentTypeId : db.documents[docIdx].documentTypeId,
        employeeId: employeeId !== undefined ? employeeId : db.documents[docIdx].employeeId,
        description: description !== undefined ? description : db.documents[docIdx].description,
        fileSize: fileSize !== undefined ? fileSize : db.documents[docIdx].fileSize,
        mimeType: mimeType !== undefined ? mimeType : db.documents[docIdx].mimeType,
        version: version !== undefined ? version : db.documents[docIdx].version || 1,
      };
      addAuditLog(
        db,
        currentUser.id,
        "UPDATE",
        "Document",
        db.documents[docIdx].originalFileName as string
      );
      db.scheduleSave();
      return res.json({
        success: true,
        message: "Informations d'archivage mises à jour avec succès !",
        data: db.documents[docIdx],
      });
    }
    res.status(404).json({ success: false, message: "Document introuvable" });
  });

  app.get("/api/categories", (_req, res) => {
    res.json({ success: true, data: db.categories });
  });

  app.get("/api/document-types", (_req, res) => {
    res.json({ success: true, data: db.documentTypes });
  });

  app.post("/api/document-types", (req, res) => {
    const currentUser = getReqUser(req);
    const { name, categoryId, description } = req.body;

    const newType = {
      id: `dt-${Date.now()}`,
      name,
      categoryId,
      description,
      isActive: true,
      iconColor: "indigo-500",
      iconType: "FileText",
    };

    db.documentTypes.push(newType);
    addAuditLog(db, currentUser.id, "UPDATE", "DocumentType", name);
    db.scheduleSave();
    res.json({ success: true, message: "Type de document ajouté avec succès !", data: newType });
  });

  app.put("/api/document-types/:id", (req, res) => {
    const currentUser = getReqUser(req);
    const { id } = req.params;
    const { name, categoryId, description, isActive } = req.body;
    const dtIndex = db.documentTypes.findIndex((t) => t.id === id);
    if (dtIndex !== -1) {
      db.documentTypes[dtIndex] = {
        ...db.documentTypes[dtIndex],
        name: name !== undefined ? name : db.documentTypes[dtIndex].name,
        categoryId:
          categoryId !== undefined ? categoryId : db.documentTypes[dtIndex].categoryId,
        description:
          description !== undefined ? description : db.documentTypes[dtIndex].description,
        isActive: isActive !== undefined ? isActive : db.documentTypes[dtIndex].isActive,
      };
      addAuditLog(db, currentUser.id, "UPDATE", "DocumentType", db.documentTypes[dtIndex].name);
      db.scheduleSave();
      return res.json({
        success: true,
        message: "Type de document mis à jour avec succès !",
        data: db.documentTypes[dtIndex],
      });
    }
    res.status(404).json({ success: false, message: "Type de document non trouvé" });
  });

  app.delete("/api/document-types/:id", (req, res) => {
    const currentUser = getReqUser(req);
    const { id } = req.params;
    const dtIndex = db.documentTypes.findIndex((t) => t.id === id);
    if (dtIndex !== -1) {
      const deleted = db.documentTypes[dtIndex];
      db.documentTypes.splice(dtIndex, 1);
      addAuditLog(db, currentUser.id, "DELETE", "DocumentType", deleted.name);
      db.scheduleSave();
      return res.json({ success: true, message: "Type de document supprimé avec succès !" });
    }
    res.status(404).json({ success: false, message: "Type de document non trouvé" });
  });

  app.delete("/api/activity-logs/:id", requirePermission(db, "*"), (req, res) => {
    const { id } = req.params;
    const idx = db.activityLogs.findIndex((l) => l.id === id);
    if (idx !== -1) {
      db.activityLogs.splice(idx, 1);
      db.scheduleSave();
      return res.json({ success: true, message: "Entrée de log d'audit supprimée !" });
    }
    res.status(404).json({ success: false, message: "Log introuvable" });
  });

  app.get("/api/activity-logs", (req, res) => {
    const currentUser = getReqUser(req);
    const isVoirTout = checkIsVoirTout(req, currentUser, db);
    let list = db.activityLogs;
    if (!isVoirTout) {
      list = db.activityLogs.filter((l) => l.agencyId === currentUser.agencyId);
    }
    res.json({ success: true, data: list });
  });
}
