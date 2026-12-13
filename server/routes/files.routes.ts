// server/routes/files.routes.ts
// § Archivage binaire — stockage du fichier original et restitution (aperçu / téléchargement)

import type { Express, Request, Response } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import type { Database } from "../store/database.js";
import { getReqUser } from "../middleware/auth.js";
import { addAuditLog } from "../services/audit.service.js";

export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || "uploads");

function ensureUploadDir(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/** Chemin absolu du fichier original stocké pour un document. */
export function resolveStoredFile(doc: Record<string, unknown>): string | null {
  const stored = typeof doc.storagePath === "string" ? doc.storagePath : "";
  if (!stored) return null;
  return path.join(UPLOAD_DIR, path.basename(stored));
}

/** Supprime le fichier original du disque (purge définitive). */
export function removeStoredFile(doc: Record<string, unknown>): void {
  const filePath = resolveStoredFile(doc);
  if (!filePath) return;
  fs.promises.unlink(filePath).catch(() => undefined);
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir();
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 12).replace(/[^.\w-]/g, "");
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

function sha256OfFile(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

export function registerFilesRoutes(app: Express, db: Database): void {
  ensureUploadDir();

  // ═══════════════════════════════════════════════════════════════════════════
  // POST /api/documents/upload — Versement d'un fichier original (multipart)
  // ═══════════════════════════════════════════════════════════════════════════
  app.post("/api/documents/upload", upload.single("file"), (req: Request, res: Response) => {
    const currentUser = getReqUser(req);
    const file = req.file;

    if (!file) {
      return res.status(400).json({ success: false, message: "Aucun fichier reçu." });
    }

    const body = req.body as {
      documentTypeId?: string;
      employeeId?: string;
      description?: string;
      agencyId?: string;
    };

    const originalFileName = Buffer.from(file.originalname, "latin1").toString("utf8");
    const now = new Date();

    const newDoc: Record<string, unknown> = {
      id: `doc-${crypto.randomUUID()}`,
      fileName: originalFileName,
      originalFileName,
      filePath: `/${currentUser.agencyId}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${file.filename}`,
      storagePath: file.filename,
      fileSize: file.size,
      mimeType: file.mimetype || "application/octet-stream",
      checksum: sha256OfFile(file.path),
      documentTypeId: body.documentTypeId || null,
      employeeId: body.employeeId || currentUser.id,
      agencyId: body.agencyId || currentUser.agencyId,
      uploadedById: currentUser.id,
      uploadedBy: currentUser.id,
      version: 1,
      description: body.description || "Téléversé manuellement",
      isDeleted: false,
      isArchived: false,
      folderId: null,
      uploadDate: now.toISOString(),
    };

    db.documents.unshift(newDoc);
    addAuditLog(db, currentUser.id, "UPLOAD", "Document", originalFileName, req.ip || "127.0.0.1");
    db.scheduleSave();

    return res.json({
      success: true,
      message: "Document téléversé et indexé avec succès !",
      data: newDoc,
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // GET /api/documents/:id/file — Aperçu du fichier original (inline)
  // GET /api/documents/:id/download — Téléchargement du fichier original
  // ═══════════════════════════════════════════════════════════════════════════
  const serveOriginal = (attachment: boolean) => (req: Request, res: Response) => {
    const doc = db.documents.find((d) => d.id === req.params.id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Document non trouvé" });
    }

    const filePath = resolveStoredFile(doc);
    if (!filePath || !fs.existsSync(filePath)) {
      return res
        .status(404)
        .json({ success: false, message: "Fichier original non disponible pour ce document." });
    }

    const fileName = String(doc.originalFileName || path.basename(filePath));
    res.setHeader("Content-Type", String(doc.mimeType || "application/octet-stream"));
    res.setHeader(
      "Content-Disposition",
      `${attachment ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(fileName)}`
    );

    return fs.createReadStream(filePath).pipe(res);
  };

  app.get("/api/documents/:id/file", serveOriginal(false));
  app.get("/api/documents/:id/download", serveOriginal(true));
}
