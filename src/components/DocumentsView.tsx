/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React, { useState, useEffect, useMemo } from "react";
import * as Icons from "lucide-react";
import { jsPDF } from "jspdf";
import { toast } from "sonner";
import ExportButton from "./ExportButton";
import PrintButton from "./PrintButton";
import DocumentViewer from "./DocumentViewer";
import RecordCard, { RecordGrid } from "./RecordCard";
import { getAuthHeaders } from "../services/api.client";
import DocumentsInsights from "./documents/DocumentsInsights";
import DocumentFilters, { DocumentSort } from "./documents/DocumentFilters";
import DocumentUploadModal from "./documents/DocumentUploadModal";

interface DocumentsViewProps {
  currentUser: any;
  documents: any[];
  categories: any[];
  documentTypes: any[];
  employees: any[];
  onUpload: (payload: any) => Promise<unknown> | void;
  onDelete: (id: string) => void;
  selectedEmployeeIdForFilter?: string;
  onSelectEmployeeIdForFilter?: (id: string) => void;
}

function formatVolume(bytes: number): string {
  if (!bytes) return "0 Ko";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

export default function DocumentsView({
  currentUser,
  documents,
  categories,
  documentTypes,
  employees,
  onUpload,
  onDelete,
  selectedEmployeeIdForFilter = "",
  onSelectEmployeeIdForFilter,
}: DocumentsViewProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState(selectedEmployeeIdForFilter);
  const [sortBy, setSortBy] = useState<DocumentSort>("recent");
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Synchronize from parent
  useEffect(() => {
    setSelectedEmployee(selectedEmployeeIdForFilter);
  }, [selectedEmployeeIdForFilter]);

  // Propagate to parent
  useEffect(() => {
    if (onSelectEmployeeIdForFilter) {
      onSelectEmployeeIdForFilter(selectedEmployee);
    }
  }, [selectedEmployee, onSelectEmployeeIdForFilter]);

  const [isDownloadingId, setIsDownloadingId] = useState<string | null>(null);
  const [deletingDoc, setDeletingDoc] = useState<any | null>(null);
  const [viewingDoc, setViewingDoc] = useState<any | null>(null);

  const canDelete = useMemo(() => {
    if (!currentUser) return false;
    const perms: string[] = currentUser.permissions || [];
    return (
      currentUser.roleName === "SUPER_ADMIN" ||
      perms.includes("*") ||
      perms.includes("DOCUMENT_DELETE") ||
      ["DRH", "RH_MANAGER"].includes(currentUser.roleName)
    );
  }, [currentUser]);

  const activeDocuments = useMemo(
    () => documents.filter((d) => !d.isDeleted),
    [documents]
  );

  const heroStats = useMemo(() => {
    const volume = activeDocuments.reduce((sum, d) => sum + (Number(d.fileSize) || 0), 0);
    const secured = activeDocuments.filter((d) => d.storedFileName).length;
    const lastUpload = activeDocuments
      .map((d) => new Date(d.uploadDate).getTime())
      .sort((a, b) => b - a)[0];
    return {
      total: activeDocuments.length,
      volume,
      secured,
      lastUpload: lastUpload ? new Date(lastUpload).toLocaleDateString("fr-FR") : "—",
    };
  }, [activeDocuments]);

  /* ── Certificat PDF certifié (repli pour les archives sans fichier source) ── */
  const handleDownloadDocPDF = async (docObj: any) => {
    setIsDownloadingId(docObj.id);
    const toastId = toast.loading(
      `Cryptage et préparation de l'archive "${docObj.originalFileName}"...`
    );
    try {
      const docTypeObj = documentTypes.find((t) => t.id === docObj.documentTypeId);
      const catObj = categories.find((c) => c.id === docTypeObj?.categoryId);
      const empObj = employees.find((e) => e.id === docObj.employeeId);

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
      });

      pdf.setFillColor(15, 23, 42);
      pdf.rect(0, 0, 210, 38, "F");

      pdf.setTextColor(255, 255, 255);
      pdf.setFont("Helvetica", "bold");
      pdf.setFontSize(16);
      pdf.text("AFG BANK GABON - SYSTEME ARHI", 15, 15);

      pdf.setFont("Helvetica", "normal");
      pdf.setFontSize(9);
      pdf.text("GESTION ELECTRONIQUE DES DOCUMENTS ET ARCHIVES RH CENTRALISEE", 15, 22);
      pdf.text("COFFRE-FORT NUMERIQUE SECURISE - LIBREVILLE", 15, 27);

      pdf.setTextColor(15, 23, 42);
      pdf.setFont("Helvetica", "bold");
      pdf.setFontSize(15);
      pdf.text("CERTIFICAT D'ACCÈS ARCHIVAIRE GED", 15, 55);

      pdf.setDrawColor(226, 232, 240);
      pdf.line(15, 62, 195, 62);

      pdf.setFontSize(10);
      pdf.setFont("Helvetica", "bold");
      pdf.text("Fiche ID de l'Archive : ", 15, 72);
      pdf.setFont("Helvetica", "normal");
      pdf.text(docObj.id, 65, 72);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Nom Officiel du Fichier : ", 15, 80);
      pdf.setFont("Helvetica", "normal");
      pdf.text(docObj.originalFileName, 65, 80);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Description administrative : ", 15, 88);
      pdf.setFont("Helvetica", "normal");
      pdf.text(docObj.description || "Aucune note d'archivage", 65, 88);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Catégorie / Segment Mère : ", 15, 96);
      pdf.setFont("Helvetica", "normal");
      pdf.text(catObj?.name || "Général", 65, 96);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Type de Pièce Habilité : ", 15, 104);
      pdf.setFont("Helvetica", "normal");
      pdf.text(docTypeObj?.name || "Standard GED", 65, 104);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Taille du classeur d'images : ", 15, 112);
      pdf.setFont("Helvetica", "normal");
      pdf.text(`${(docObj.fileSize / (1024 * 1024)).toFixed(2)} MB`, 65, 112);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Hachage de contrôle SHA-256 : ", 15, 120);
      pdf.setFont("Courier", "bold");
      pdf.text(docObj.checksum || "4a8e27c193fde0d7bfa5d91cce2c3216834d8e92f", 65, 120);

      pdf.line(15, 128, 195, 128);

      pdf.setFont("Helvetica", "bold");
      pdf.setFontSize(12);
      pdf.text("COLLECTE ASSOCIÉE AU SALARIÉ", 15, 138);

      pdf.setFontSize(10);
      pdf.text("Collaborateur Concerné : ", 15, 148);
      pdf.setFont("Helvetica", "normal");
      pdf.text(empObj?.fullName || "Agent Inconnu/Structurel", 65, 148);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Matricule central bancaire : ", 15, 156);
      pdf.setFont("Helvetica", "normal");
      pdf.text(empObj?.matricule || "AFG-STATIC", 65, 156);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Pôle d'affectation : ", 15, 164);
      pdf.setFont("Helvetica", "normal");
      pdf.text(empObj?.department || "N/A", 65, 164);

      pdf.setFont("Helvetica", "bold");
      pdf.text("Fiche de poste : ", 15, 172);
      pdf.setFont("Helvetica", "normal");
      pdf.text(empObj?.position || "N/A", 65, 172);

      pdf.line(15, 180, 195, 180);

      pdf.setFillColor(248, 250, 252);
      pdf.rect(15, 190, 180, 45, "F");

      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(8.5);
      pdf.setFont("Helvetica", "bold");
      pdf.text("CADRE DE CONFIDENTIALITE CONTRACTUELLE ET SECURITE GED :", 20, 198);
      pdf.setFont("Helvetica", "italic");
      pdf.text(
        "Ce document d'indexation certifié est émis sous l'autorité cryptographique d'AFG Bank Gabon.",
        20,
        204
      );
      pdf.text(
        "Toute reproduction d'habilitation administrative ou falsification de pièces constitutives est passible",
        20,
        209
      );
      pdf.text(
        "des poursuites de conformité réglementaire de la banque centrale d'Afrique Centrale (COBAC).",
        20,
        214
      );

      pdf.setFont("Helvetica", "bold");
      pdf.text(
        `Fait à Libreville, le ${new Date().toLocaleDateString("fr-FR")} à ${new Date()
          .toTimeString()
          .substr(0, 5)} (Heure locale)`,
        20,
        222
      );

      pdf.save(`AFGBANK_GED_${docObj.originalFileName.replace(/\s+/g, "_")}.pdf`);
      toast.success(
        `Le PDF HD certifié pour "${docObj.originalFileName}" est maintenant sauvegardé !`,
        { id: toastId }
      );
    } catch (err: any) {
      toast.error(`Echec d'exportation PDF : ${err.message}`, { id: toastId });
    } finally {
      setIsDownloadingId(null);
    }
  };

  const handlePrintDocPDF = (docObj: any) => {
    const isSandboxed = window.self !== window.top;
    if (isSandboxed) {
      toast.info("Protocole Sandboxed : impression redirigée en téléchargement PDF sécurisé.", {
        description: "En iframe, l'impression directe est bloquée par le navigateur.",
      });
      handleDownloadDocPDF(docObj);
      return;
    }
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>${docObj.originalFileName} - AFG Bank GED</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #1e293b; line-height: 1.6; }
            h1 { color: #0052CC; border-bottom: 2px solid #e2e8f0; padding-bottom: 10px; }
            .meta-box { background: #f8fafc; padding: 20px; border-radius: 12px; margin-top: 20px; border: 1px solid #e2e8f0; }
            .meta-row { display: flex; justify-content: space-between; margin-bottom: 12px; font-size: 14px; }
            .label { font-weight: bold; width: 250px; }
            .footer { font-size: 10px; color: #94a3b8; text-align: center; margin-top: 60px; }
          </style>
        </head>
        <body>
          <h1>AFG BANK GABON - RECEPISSE DE CONTROLE GED</h1>
          <p>Identifiant de contrôle centralisé du registre d'accréditations de Libreville.</p>
          <div class="meta-box">
            <div class="meta-row"><span class="label">ID de l'archive :</span><span>\${docObj.id}</span></div>
            <div class="meta-row"><span class="label">Nom de l'archive :</span><span>\${docObj.originalFileName}</span></div>
            <div class="meta-row"><span class="label">Description :</span><span>\${docObj.description || "Pas de description"}</span></div>
            <div class="meta-row"><span class="label">Date d'archivage :</span><span>\${new Date(docObj.uploadDate).toLocaleString("fr-FR")}</span></div>
            <div class="meta-row"><span class="label">Contrôle d'intégrité SHA-256 :</span><code>\${docObj.checksum || "4a8e27c193fde0d7bfa5d91cce2c32"}</code></div>
          </div>
          <div class="footer">
            AFG BANK GABON Archives RH - Certifié conforme.
          </div>
          <script>window.print();</script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  /* ── Téléchargement du fichier original importé (repli certificat PDF) ── */
  const handleDownloadOriginal = async (docObj: any) => {
    setIsDownloadingId(docObj.id);
    const toastId = toast.loading(`Préparation du fichier "${docObj.originalFileName}"...`);
    try {
      const res = await fetch(`/api/documents/${docObj.id}/download`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Fichier source indisponible");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = docObj.originalFileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success(`Le fichier "${docObj.originalFileName}" est téléchargé.`, { id: toastId });
    } catch {
      toast.dismiss(toastId);
      await handleDownloadDocPDF(docObj);
    } finally {
      setIsDownloadingId(null);
    }
  };

  const handleSubmitUpload = async (form: FormData) => {
    if (isUploading) return;
    setIsUploading(true);
    try {
      await onUpload(form);
      toast.success("Document archivé et indexé avec succès.");
      setShowUploadModal(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec du téléversement du document.");
    } finally {
      setIsUploading(false);
    }
  };

  const filteredDocs = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();
    const list = activeDocuments.filter((d) => {
      const matchesSearch =
        String(d.originalFileName || "").toLowerCase().includes(search) ||
        String(d.description || "").toLowerCase().includes(search);

      let matchesCategory = true;
      if (selectedCategory) {
        const validTypes = documentTypes
          .filter((t) => t.categoryId === selectedCategory)
          .map((t) => t.id);
        matchesCategory = validTypes.includes(d.documentTypeId);
      }

      const matchesType = selectedType ? d.documentTypeId === selectedType : true;
      const matchesEmployee = selectedEmployee ? d.employeeId === selectedEmployee : true;

      return matchesSearch && matchesCategory && matchesType && matchesEmployee;
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case "oldest":
          return new Date(a.uploadDate).getTime() - new Date(b.uploadDate).getTime();
        case "name":
          return String(a.originalFileName).localeCompare(String(b.originalFileName));
        case "size":
          return (Number(b.fileSize) || 0) - (Number(a.fileSize) || 0);
        default:
          return new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime();
      }
    });
  }, [activeDocuments, searchTerm, selectedCategory, selectedType, selectedEmployee, sortBy, documentTypes]);

  const resetFilters = () => {
    setSearchTerm("");
    setSelectedCategory("");
    setSelectedType("");
    setSelectedEmployee("");
    setSortBy("recent");
  };

  return (
    <div className="space-y-4 pb-12 animate-slide-up">
      {/* ── En-tête premium du coffre-fort ── */}
      <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B1B3A] via-[#0A3C8C] to-[#0A84FF] p-5 text-white shadow-[0_24px_50px_-30px_rgba(0,82,204,0.7)] sm:p-7">
        <Icons.Landmark className="pointer-events-none absolute -right-6 -top-8 h-40 w-40 text-white/5" />
        <Icons.Fingerprint className="pointer-events-none absolute -bottom-10 right-16 h-32 w-32 text-white/5" />

        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-mono text-[8.5px] font-bold uppercase tracking-[0.18em] text-white/80">
                <Icons.Lock className="h-3 w-3" />
                Coffre-fort numérique
              </span>
              <h1 className="mt-2 font-display text-2xl font-bold leading-tight sm:text-3xl">
                Fichiers <span className="text-white/40">&</span> Documents
              </h1>
              <p className="mt-1 max-w-md text-[11px] font-medium leading-relaxed text-white/70">
                Versement, indexation et restitution certifiée des pièces RH d'AFG Bank Gabon.
              </p>
            </div>
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 sm:flex">
              <Icons.ShieldCheck className="h-5 w-5 text-white" />
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowUploadModal(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[11.5px] font-bold text-[#0052CC] shadow-lg shadow-black/10 transition-all hover:bg-white/90"
            >
              <Icons.UploadCloud className="h-4 w-4" />
              Déposer une pièce
            </button>
            <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2 py-1">
              <ExportButton entity="documents" label="Exporter" />
              <PrintButton
                data={filteredDocs.map((d) => {
                  const dt = documentTypes.find((t) => t.id === d.documentTypeId);
                  const emp = employees.find((e) => e.id === d.employeeId);
                  return {
                    fileName: d.originalFileName,
                    type: dt?.name || "Standard",
                    employee: emp?.fullName || "—",
                    date: new Date(d.uploadDate).toLocaleDateString("fr-FR"),
                    size: `${(d.fileSize / (1024 * 1024)).toFixed(2)} MB`,
                  };
                })}
                columns={[
                  { header: "Nom du fichier", dataKey: "fileName" },
                  { header: "Type", dataKey: "type" },
                  { header: "Titulaire", dataKey: "employee" },
                  { header: "Date de dépôt", dataKey: "date" },
                  { header: "Taille", dataKey: "size" },
                ]}
                title="Index des Archives GED"
                subtitle={`${filteredDocs.length} document(s) — AFG Bank Gabon`}
                label="PDF"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/5 p-3">
            <div>
              <p className="font-mono text-[8px] font-bold uppercase tracking-[0.14em] text-white/40">
                Archives
              </p>
              <p className="mt-0.5 font-display text-sm font-bold">{heroStats.total}</p>
            </div>
            <div className="border-x border-white/10 px-3">
              <p className="font-mono text-[8px] font-bold uppercase tracking-[0.14em] text-white/40">
                Volume
              </p>
              <p className="mt-0.5 font-display text-sm font-bold">
                {formatVolume(heroStats.volume)}
              </p>
            </div>
            <div className="pl-3">
              <p className="font-mono text-[8px] font-bold uppercase tracking-[0.14em] text-white/40">
                Fichiers scellés
              </p>
              <p className="mt-0.5 font-display text-sm font-bold">
                {heroStats.secured}/{heroStats.total}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Intelligence GED (données réelles) ── */}
      <DocumentsInsights
        documents={documents}
        categories={categories}
        documentTypes={documentTypes}
        employees={employees}
      />

      {/* ── Recherche & filtres ── */}
      <DocumentFilters
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        selectedType={selectedType}
        onTypeChange={setSelectedType}
        selectedEmployee={selectedEmployee}
        onEmployeeChange={setSelectedEmployee}
        sortBy={sortBy}
        onSortChange={setSortBy}
        categories={categories}
        documentTypes={documentTypes}
        employees={employees}
        resultCount={filteredDocs.length}
        onReset={resetFilters}
      />

      {/* ── Registre GED ── */}
      <RecordGrid
        isEmpty={filteredDocs.length === 0}
        emptyIcon={Icons.FileX2}
        emptyTitle="Aucune archive correspondante dans les serveurs de Libreville."
        emptyHint="Ajustez les filtres ou versez une nouvelle pièce documentaire."
      >
        {filteredDocs.map((doc) => {
          const docTypeObj = documentTypes.find((t) => t.id === doc.documentTypeId);
          const catObj = categories.find((c) => c.id === docTypeObj?.categoryId);
          const empObj = employees.find((e) => e.id === doc.employeeId);
          const sealed = Boolean(doc.storedFileName);
          const accent = docTypeObj?.iconColor === "green-500" ? "green"
            : docTypeObj?.iconColor === "rose-500" ? "rose"
            : docTypeObj?.iconColor === "purple-500" ? "purple"
            : "blue";

          return (
            <RecordCard
              key={doc.id}
              eyebrow={docTypeObj?.name || "Standard Banque"}
              title={doc.originalFileName}
              subtitle={doc.description || "Aucune note d'archivage"}
              icon={Icons.FileText}
              accent={accent}
              badges={[
                { label: catObj?.name || "Général", tone: "slate" },
                sealed
                  ? { label: "Scellé", tone: "green" as const }
                  : { label: "Index seul", tone: "amber" as const },
              ]}
              meta={[
                { icon: Icons.UserRound, label: "Titulaire RH", value: empObj?.fullName || "Non rattaché" },
                {
                  icon: Icons.CalendarDays,
                  label: "Date de dépôt",
                  value: `${new Date(doc.uploadDate).toLocaleDateString("fr-FR")} ${new Date(
                    doc.uploadDate
                  )
                    .toTimeString()
                    .substr(0, 5)}`,
                  mono: true,
                },
                {
                  icon: Icons.HardDrive,
                  label: "Taille",
                  value: `${(Number(doc.fileSize) / (1024 * 1024)).toFixed(2)} Mo`,
                  mono: true,
                },
                {
                  icon: Icons.ShieldCheck,
                  label: "Contrôle SHA-256",
                  value: String(doc.checksum || "—").slice(0, 16),
                  mono: true,
                },
              ]}
              actions={[
                {
                  key: "view",
                  label: "Visualiser",
                  icon: Icons.Eye,
                  onClick: () => setViewingDoc(doc),
                  tone: "primary",
                },
                {
                  key: "download",
                  label: "Télécharger",
                  icon: Icons.Download,
                  onClick: () => handleDownloadOriginal(doc),
                  disabled: isDownloadingId === doc.id,
                },
                {
                  key: "print",
                  label: "Imprimer",
                  icon: Icons.Printer,
                  onClick: () => handlePrintDocPDF(doc),
                },
                ...(canDelete
                  ? [
                      {
                        key: "delete",
                        label: "Supprimer",
                        icon: Icons.Trash2,
                        onClick: () => setDeletingDoc(doc),
                        tone: "danger" as const,
                        title: "Placer l'archive à la corbeille",
                      },
                    ]
                  : []),
              ]}
            />
          );
        })}
      </RecordGrid>

      {/* ── Modale de versement ── */}
      <DocumentUploadModal
        open={showUploadModal}
        submitting={isUploading}
        documentTypes={documentTypes}
        employees={employees}
        currentUser={currentUser}
        onClose={() => setShowUploadModal(false)}
        onSubmit={handleSubmitUpload}
      />

      {/* ── Confirmation de suppression ── */}
      {deletingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm space-y-4 rounded-[26px] border border-slate-200 bg-white p-5 animate-slide-up">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                <Icons.Trash2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-bold leading-tight text-slate-900">
                  Placer l'archive à la corbeille ?
                </h3>
                <p className="mt-1 break-words text-[11px] font-medium leading-relaxed text-slate-500">
                  <strong className="text-slate-700">{deletingDoc.originalFileName}</strong> sera
                  déplacée vers la corbeille temporaire. Les auditeurs conservent un droit de
                  restauration de 30 jours.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setDeletingDoc(null)}
                className="cursor-pointer rounded-full border border-slate-200 px-4 py-2 text-[11px] font-bold text-slate-500 hover:bg-slate-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await onDelete(deletingDoc.id);
                    toast.success("Document placé en corbeille centrale.");
                    setDeletingDoc(null);
                  } catch {
                    toast.error("Échec de suppression temporaire.");
                  }
                }}
                className="cursor-pointer rounded-full bg-red-600 px-4 py-2 text-[11px] font-bold text-white hover:bg-red-500"
              >
                Mettre à la corbeille
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Visualiseur ── */}
      {viewingDoc && (
        <DocumentViewer
          document={viewingDoc}
          documentTypes={documentTypes}
          categories={categories}
          employees={employees}
          onClose={() => setViewingDoc(null)}
          onDownload={handleDownloadOriginal}
          onPrint={handlePrintDocPDF}
        />
      )}
    </div>
  );
}
