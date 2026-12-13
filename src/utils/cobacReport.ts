/**
 * cobacReport.ts — Rapport de conformité COBAC généré côté client (jsPDF).
 * Synthèse réelle du registre documentaire : volumes, échéances, couverture
 * par agence et pièces à renouveler. Aucun service externe.
 */
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

interface ReportInput {
  documents: any[];
  employees: any[];
  agencies: any[];
  user?: any;
}

const INK: [number, number, number] = [12, 15, 22];
const GOLD: [number, number, number] = [201, 168, 76];
const MUTED: [number, number, number] = [110, 118, 135];

function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function formatDate(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

export function generateCobacReport({ documents, employees, agencies, user }: ReportInput): void {
  const active = documents.filter((doc) => !doc.isDeleted);
  const volume = active.reduce((sum, doc) => sum + (Number(doc.fileSize) || 0), 0);
  const now = Date.now();
  const expiring = active.filter((doc) => {
    if (!doc.expiresAt) return false;
    const days = (new Date(doc.expiresAt).getTime() - now) / 86_400_000;
    return days >= 0 && days <= 30;
  });
  const agencyName = (id?: string) => agencies.find((agency) => agency.id === id)?.name ?? "Non rattaché";

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const width = pdf.internal.pageSize.getWidth();

  // Bandeau institutionnel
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
  pdf.setTextColor(...GOLD);
  pdf.text("ARHI · ARCHIVES RH INTELLIGENT", 16, 21);
  pdf.setTextColor(160, 168, 185);
  pdf.text("RAPPORT DE CONFORMITÉ DOCUMENTAIRE — COBAC", 16, 26.5);
  pdf.text("CONFIDENTIEL — USAGE INTERNE", width - 16, 21, { align: "right" });
  pdf.text("LIBREVILLE · GABON", width - 16, 26.5, { align: "right" });

  pdf.setTextColor(...INK);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text("Synthèse de conformité du registre RH", 16, 48);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(...MUTED);
  pdf.text(
    `Établi le ${new Date().toLocaleString("fr-FR")} par ${user?.fullName ?? "—"}${
      user?.roleName ? ` (${user.roleName})` : ""
    }`,
    16,
    54
  );

  // Indicateurs clés
  const kpis = [
    ["Pièces archivées", String(active.length)],
    ["Volume chiffré", formatBytes(volume)],
    ["Collaborateurs suivis", String(employees.length)],
    ["Agences couvertes", String(agencies.length)],
    ["Échéances < 30 jours", String(expiring.length)],
    ["Pièces en corbeille", String(documents.length - active.length)],
  ];
  autoTable(pdf, {
    startY: 62,
    head: [["Indicateur", "Valeur"]],
    body: kpis,
    theme: "grid",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2.6, textColor: INK },
    headStyles: { fillColor: INK, textColor: [255, 255, 255], fontSize: 7.5 },
    alternateRowStyles: { fillColor: [246, 247, 251] },
    margin: { left: 16, right: 16 },
  });

  // Couverture par agence
  const perAgency = agencies.map((agency) => {
    const docs = active.filter((doc) => doc.agencyId === agency.id);
    const staff = employees.filter((employee) => employee.agencyId === agency.id);
    return [
      agency.name ?? "—",
      String(staff.length),
      String(docs.length),
      formatBytes(docs.reduce((sum, doc) => sum + (Number(doc.fileSize) || 0), 0)),
    ];
  });
  autoTable(pdf, {
    startY: (pdf as any).lastAutoTable.finalY + 10,
    head: [["Agence", "Collaborateurs", "Pièces", "Volume"]],
    body: perAgency,
    theme: "grid",
    styles: { font: "helvetica", fontSize: 7.6, cellPadding: 2.4, textColor: INK },
    headStyles: { fillColor: [201, 168, 76], textColor: INK, fontSize: 7.5 },
    alternateRowStyles: { fillColor: [246, 247, 251] },
    margin: { left: 16, right: 16 },
  });

  // Pièces à renouveler
  autoTable(pdf, {
    startY: (pdf as any).lastAutoTable.finalY + 10,
    head: [["Pièce à renouveler", "Agence", "Échéance"]],
    body: expiring.length
      ? expiring.slice(0, 18).map((doc) => [
          String(doc.originalFileName ?? "—").slice(0, 46),
          agencyName(doc.agencyId).slice(0, 26),
          formatDate(doc.expiresAt),
        ])
      : [["Aucune échéance documentaire dans les 30 prochains jours", "—", "—"]],
    theme: "grid",
    styles: { font: "helvetica", fontSize: 7.6, cellPadding: 2.4, textColor: INK },
    headStyles: { fillColor: [12, 15, 22], textColor: [255, 255, 255], fontSize: 7.5 },
    alternateRowStyles: { fillColor: [246, 247, 251] },
    margin: { left: 16, right: 16 },
  });

  // Visa
  const y = Math.min((pdf as any).lastAutoTable.finalY + 18, 268);
  pdf.setDrawColor(...GOLD);
  pdf.setLineWidth(0.3);
  pdf.line(16, y, 92, y);
  pdf.line(width - 92, y, width - 16, y);
  pdf.setFontSize(7);
  pdf.setTextColor(...MUTED);
  pdf.text("Le Directeur des Ressources Humaines", 16, y + 5);
  pdf.text("Le Contrôleur Général — Cabinet DG", width - 92, y + 5);

  pdf.save(`ARHI_rapport_conformite_COBAC_${new Date().toISOString().slice(0, 10)}.pdf`);
}
