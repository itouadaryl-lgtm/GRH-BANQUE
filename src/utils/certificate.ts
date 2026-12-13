/**
 * certificate.ts — génération des pièces PDF officielles (certificat d'accès GED
 * et bordereau de téléchargement groupé). 100 % côté client, aucun service externe.
 */
import { jsPDF } from "jspdf";

export interface CertificateContext {
  typeName?: string;
  categoryName?: string;
  employeeName?: string;
  matricule?: string;
  agencyName?: string;
  userName?: string;
  userRole?: string;
}

const INK = [12, 15, 22] as const;
const GOLD = [201, 168, 76] as const;
const MUTED = [110, 118, 135] as const;

function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function formatDate(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

function header(pdf: jsPDF, subtitle: string) {
  const width = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(...INK);
  pdf.rect(0, 0, width, 34, "F");
  pdf.setFillColor(...GOLD);
  pdf.rect(0, 34, width, 0.8, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("AFG BANK GABON", 16, 15);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.setTextColor(201, 168, 76);
  pdf.text("ARHI · ARCHIVES RH INTELLIGENT", 16, 21);
  pdf.setTextColor(160, 168, 185);
  pdf.text(subtitle, 16, 26.5);

  pdf.setTextColor(160, 168, 185);
  pdf.setFontSize(7);
  pdf.text("COFFRE-FORT NUMÉRIQUE · LIBREVILLE", width - 16, 21, { align: "right" });
  pdf.text("CONFIDENTIEL — USAGE INTERNE", width - 16, 26.5, { align: "right" });
}

function footer(pdf: jsPDF, ctx: CertificateContext) {
  const width = pdf.internal.pageSize.getWidth();
  const height = pdf.internal.pageSize.getHeight();
  pdf.setDrawColor(226, 229, 236);
  pdf.line(16, height - 26, width - 16, height - 26);
  pdf.setTextColor(...MUTED);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.8);
  pdf.text(
    `Émis le ${new Date().toLocaleString("fr-FR")} par ${ctx.userName ?? "système"}${ctx.userRole ? ` (${ctx.userRole})` : ""}.`,
    16,
    height - 20
  );
  pdf.text(
    "Toute reproduction non autorisée engage la responsabilité de son auteur (règlement COBAC, politique de sécurité AFG Bank).",
    16,
    height - 16
  );
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor(...GOLD);
  pdf.text("ARHI", width - 16, height - 20, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(...MUTED);
  pdf.text("Page 1/1", width - 16, height - 16, { align: "right" });
}

function row(pdf: jsPDF, y: number, label: string, value: string, mono = false) {
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(...MUTED);
  pdf.text(label.toUpperCase(), 16, y);
  pdf.setFont(mono ? "courier" : "helvetica", "normal");
  pdf.setFontSize(mono ? 7.6 : 9.5);
  pdf.setTextColor(...INK);
  const lines = pdf.splitTextToSize(value, 118);
  pdf.text(lines, 62, y);
  return y + Math.max(8, lines.length * 4.6 + 3.4);
}

export function downloadDocumentCertificate(doc: any, ctx: CertificateContext): void {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  header(pdf, "CERTIFICAT D'ACCÈS ARCHIVAIRE");

  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.text("Certificat d'accès", 16, 50);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...MUTED);
  pdf.text(
    "Attestation d'indexation et de scellé cryptographique d'une pièce du coffre-fort RH.",
    16,
    56
  );

  let y = 70;
  y = row(pdf, y, "Référence", doc.id);
  y = row(pdf, y, "Nom du fichier", doc.originalFileName ?? doc.fileName ?? "—");
  y = row(pdf, y, "Type de document", ctx.typeName ?? "—");
  y = row(pdf, y, "Catégorie", ctx.categoryName ?? "—");
  y = row(pdf, y, "Collaborateur", `${ctx.employeeName ?? "—"}${ctx.matricule ? ` · ${ctx.matricule}` : ""}`);
  y = row(pdf, y, "Agence", ctx.agencyName ?? "—");
  y = row(pdf, y, "Version", `v${doc.version ?? 1}`);
  y = row(pdf, y, "Importé le", formatDate(doc.uploadDate));
  y = row(pdf, y, "Taille", formatBytes(Number(doc.fileSize) || 0));
  y = row(pdf, y, "Empreinte SHA-256", String(doc.checksum ?? "—"), true);
  y = row(pdf, y, "Description", doc.description || "Aucune note d'archivage.");
  y = row(pdf, y, "Statut", doc.isDeleted ? "En corbeille (rétention 30 jours)" : "Actif");

  // Scellé visuel
  const boxTop = Math.min(y + 6, 232);
  pdf.setFillColor(248, 249, 252);
  pdf.setDrawColor(226, 229, 236);
  pdf.roundedRect(16, boxTop, 178, 34, 3, 3, "FD");
  pdf.setFillColor(...GOLD);
  pdf.rect(16, boxTop, 1.6, 34, "F");
  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.text("MENTION DE CONFORMITÉ", 22, boxTop + 8);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.4);
  pdf.setTextColor(...MUTED);
  pdf.text(
    pdf.splitTextToSize(
      "La pièce référencée est enregistrée dans le coffre-fort numérique d'AFG Bank Gabon. Son empreinte SHA-256 garantit l'intégrité du fichier depuis son versement. Toute consultation est tracée dans le journal d'audit conformément aux exigences COBAC.",
      165
    ),
    22,
    boxTop + 14
  );

  footer(pdf, ctx);
  pdf.save(`ARHI_certificat_${String(doc.originalFileName ?? doc.id).replace(/\s+/g, "_")}.pdf`);
}

export function downloadManifest(docs: any[], ctx: CertificateContext): void {
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  header(pdf, "BORDEREAU DE TÉLÉCHARGEMENT GROUPÉ");

  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("Bordereau de remise documentaire", 16, 48);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(...MUTED);
  pdf.text(
    `${docs.length} pièce(s) sélectionnée(s) — demandeur : ${ctx.userName ?? "—"}${
      ctx.userRole ? ` (${ctx.userRole})` : ""
    } — ${new Date().toLocaleString("fr-FR")}`,
    16,
    54
  );

  const columns = ["#", "Référence", "Fichier", "Type", "Collaborateur", "Agence", "Date", "Empreinte SHA-256"];
  const widths = [8, 24, 58, 40, 38, 34, 22, 40];
  let y = 64;
  pdf.setFillColor(12, 15, 22);
  pdf.rect(16, y - 6, 265, 8, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(6.6);
  pdf.setTextColor(255, 255, 255);
  let x = 18;
  columns.forEach((c, ci) => {
    pdf.text(c.toUpperCase(), x, y);
    x += widths[ci];
  });
  y += 7;

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.8);
  docs.forEach((doc, index) => {
    if (y > 195) return;
    if (index % 2 === 0) {
      pdf.setFillColor(247, 248, 251);
      pdf.rect(16, y - 4.4, 265, 7, "F");
    }
    pdf.setTextColor(...INK);
    const cells = [
      String(index + 1),
      String(doc.id ?? "").slice(0, 14),
      String(doc.originalFileName ?? "").slice(0, 40),
      String(doc.typeName ?? "—").slice(0, 26),
      String(doc.employeeName ?? "—").slice(0, 24),
      String(doc.agencyName ?? "—").slice(0, 20),
      doc.uploadDate ? new Date(doc.uploadDate).toLocaleDateString("fr-FR") : "—",
      String(doc.checksum ?? "").slice(0, 20),
    ];
    x = 18;
    cells.forEach((cell, ci) => {
      pdf.text(cell, x, y);
      x += widths[ci];
    });
    y += 7;
  });

  footer(pdf, ctx);
  pdf.save(`ARHI_bordereau_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export { formatBytes, formatDate };
