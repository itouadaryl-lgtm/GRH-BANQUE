/**
 * DocumentsView.tsx — Cœur de l'application ARHI : le coffre-fort documentaire.
 * Liste (table / grille), recherche, filtres avancés, import multi-fichiers,
 * prévisualisation, téléchargement certifié, suppression douce et actions groupées.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";
import DocumentViewer from "./DocumentViewer";
import {
  downloadDocumentCertificate,
  downloadManifest,
  formatBytes,
  formatDate,
} from "../utils/certificate";
import { downloadOriginalFile, hasOriginalFile } from "../services/grh.api";

interface DocumentsViewProps {
  currentUser: any;
  documents: any[];
  trashedDocuments?: any[];
  categories: any[];
  documentTypes: any[];
  employees: any[];
  agencies?: any[];
  onUpload: (payload: any) => Promise<any> | void;
  onDelete: (id: string) => Promise<any> | void;
  onRestore?: (id: string) => Promise<any> | void;
  selectedEmployeeIdForFilter?: string;
  onSelectEmployeeIdForFilter?: (id: string) => void;
}

type ViewMode = "table" | "grid";

const PAGE_SIZE = 12;

const MIME_ICONS: Array<{ match: RegExp; icon: any; tone: string }> = [
  { match: /pdf/, icon: Icons.FileText, tone: "text-[#e2574c]" },
  { match: /(word|document|msword)/, icon: Icons.FileType2, tone: "text-[#3b7bff]" },
  { match: /(sheet|excel|csv)/, icon: Icons.FileSpreadsheet, tone: "text-[#35c77a]" },
  { match: /(image|png|jpe?g)/, icon: Icons.FileImage, tone: "text-[#c9a84c]" },
  { match: /(zip|rar|archive)/, icon: Icons.FileArchive, tone: "text-[#969eb2]" },
  { match: /text/, icon: Icons.FileCode2, tone: "text-[#8b7bff]" },
];

function fileVisual(mimeType?: string) {
  const found = MIME_ICONS.find((m) => m.match.test(String(mimeType ?? "").toLowerCase()));
  return found ?? { icon: Icons.FileText, tone: "text-[#969eb2]" };
}

function initials(name?: string) {
  if (!name) return "··";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function daysUntil(date?: string): number | null {
  if (!date) return null;
  const diff = new Date(date).getTime() - Date.now();
  if (Number.isNaN(diff)) return null;
  return Math.ceil(diff / 86_400_000);
}

export default function DocumentsView({
  currentUser,
  documents,
  trashedDocuments = [],
  categories,
  documentTypes,
  employees,
  agencies = [],
  onUpload,
  onDelete,
  onRestore,
  selectedEmployeeIdForFilter = "",
  onSelectEmployeeIdForFilter,
}: DocumentsViewProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | "trash" | "all">("active");
  const [typeFilter, setTypeFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState(selectedEmployeeIdForFilter);
  const [agencyFilter, setAgencyFilter] = useState("");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState<ViewMode>("table");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(1);
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEmployeeFilter(selectedEmployeeIdForFilter);
  }, [selectedEmployeeIdForFilter]);

  useEffect(() => {
    onSelectEmployeeIdForFilter?.(employeeFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeFilter]);

  const typeById = useMemo(
    () => new Map(documentTypes.map((t: any) => [t.id, t])),
    [documentTypes]
  );
  const categoryById = useMemo(() => new Map(categories.map((c: any) => [c.id, c])), [categories]);
  const employeeById = useMemo(() => new Map(employees.map((e: any) => [e.id, e])), [employees]);
  const agencyById = useMemo(() => new Map(agencies.map((a: any) => [a.id, a])), [agencies]);

  const scope = statusFilter === "trash" ? trashedDocuments : documents;

  const filtered = useMemo(() => {
    const now = Date.now();
    const periodStart =
      periodFilter === "7"
        ? now - 7 * 86_400_000
        : periodFilter === "30"
        ? now - 30 * 86_400_000
        : periodFilter === "90"
        ? now - 90 * 86_400_000
        : periodFilter === "365"
        ? now - 365 * 86_400_000
        : 0;

    const q = query.trim().toLowerCase();

    const list = scope.filter((doc: any) => {
      if (q) {
        const emp = employeeById.get(doc.employeeId);
        const haystack = [
          doc.originalFileName,
          doc.description,
          doc.checksum,
          doc.id,
          emp?.fullName,
          emp?.matricule,
          typeById.get(doc.documentTypeId)?.name,
          agencyById.get(doc.agencyId)?.name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (typeFilter && doc.documentTypeId !== typeFilter) return false;
      if (categoryFilter && typeById.get(doc.documentTypeId)?.categoryId !== categoryFilter) return false;
      if (employeeFilter && doc.employeeId !== employeeFilter) return false;
      if (agencyFilter && doc.agencyId !== agencyFilter) return false;
      if (periodStart && new Date(doc.uploadDate ?? 0).getTime() < periodStart) return false;
      return true;
    });

    return list.sort((a: any, b: any) => {
      if (sort === "name") return String(a.originalFileName).localeCompare(String(b.originalFileName));
      if (sort === "size") return (Number(b.fileSize) || 0) - (Number(a.fileSize) || 0);
      if (sort === "oldest")
        return new Date(a.uploadDate ?? 0).getTime() - new Date(b.uploadDate ?? 0).getTime();
      return new Date(b.uploadDate ?? 0).getTime() - new Date(a.uploadDate ?? 0).getTime();
    });
  }, [
    scope,
    query,
    typeFilter,
    categoryFilter,
    employeeFilter,
    agencyFilter,
    periodFilter,
    sort,
    typeById,
    employeeById,
    agencyById,
  ]);

  useEffect(() => setPage(1), [query, typeFilter, categoryFilter, employeeFilter, agencyFilter, periodFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const kpis = useMemo(() => {
    const volume = documents.reduce((sum: number, d: any) => sum + (Number(d.fileSize) || 0), 0);
    const expiring = documents.filter((d: any) => {
      const days = daysUntil(d.expiresAt);
      return days !== null && days >= 0 && days <= 30;
    }).length;
    const covered = new Set(documents.map((d: any) => d.employeeId).filter(Boolean)).size;
    return { volume, expiring, covered };
  }, [documents]);

  const activeFilterCount =
    [typeFilter, categoryFilter, employeeFilter, agencyFilter].filter(Boolean).length +
    (periodFilter !== "all" ? 1 : 0);

  const resetFilters = () => {
    setTypeFilter("");
    setCategoryFilter("");
    setEmployeeFilter("");
    setAgencyFilter("");
    setPeriodFilter("all");
    setStatusFilter("active");
    setQuery("");
  };

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectAllOnPage = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      const allSelected = pageItems.every((d: any) => next.has(d.id));
      pageItems.forEach((d: any) => (allSelected ? next.delete(d.id) : next.add(d.id)));
      return next;
    });
  };

  const context = (doc: any) => {
    const type = typeById.get(doc.documentTypeId);
    const emp = employeeById.get(doc.employeeId);
    return {
      typeName: type?.name,
      categoryName: categoryById.get(type?.categoryId)?.name,
      employeeName: emp?.fullName,
      matricule: emp?.matricule,
      agencyName: agencyById.get(doc.agencyId)?.name,
      userName: currentUser?.fullName,
      userRole: currentUser?.roleName,
    };
  };

  const handleDownload = async (doc: any) => {
    if (hasOriginalFile(doc)) {
      const toastId = toast.loading("Préparation du fichier original…");
      try {
        await downloadOriginalFile(doc);
        toast.success("Fichier original téléchargé.", { id: toastId });
      } catch (error: any) {
        toast.error(error?.message ?? "Téléchargement impossible", { id: toastId });
      }
      return;
    }
    const toastId = toast.loading("Scellement de l'archive en cours…");
    try {
      downloadDocumentCertificate(doc, context(doc));
      toast.success("Certificat d'accès téléchargé.", { id: toastId });
    } catch (error: any) {
      toast.error(error?.message ?? "Téléchargement impossible", { id: toastId });
    }
  };

  const handleBulkDownload = () => {
    const items = documents.filter((d: any) => selected.has(d.id));
    if (!items.length) return;
    downloadManifest(
      items.map((d: any) => ({
        ...d,
        typeName: typeById.get(d.documentTypeId)?.name,
        employeeName: employeeById.get(d.employeeId)?.fullName,
        agencyName: agencyById.get(d.agencyId)?.name,
      })),
      { userName: currentUser?.fullName, userRole: currentUser?.roleName }
    );
    toast.success(`Bordereau de ${items.length} pièce(s) téléchargé.`);
  };

  const handleBulkDelete = async () => {
    const ids = [...selected].filter((id) => documents.some((d: any) => d.id === id));
    if (!ids.length) return;
    for (const id of ids) await onDelete(id);
    setSelected(new Set());
    toast.success(`${ids.length} document(s) envoyé(s) en corbeille.`);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await onDelete(deleteTarget.id);
    toast.success(`« ${deleteTarget.originalFileName} » déplacé en corbeille.`);
    setDeleteTarget(null);
  };

  const handleRestore = async (doc: any) => {
    if (!onRestore) return;
    await onRestore(doc.id);
    toast.success(`« ${doc.originalFileName} » restauré.`);
  };

  const copyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      toast.success("Empreinte SHA-256 copiée.");
    } catch {
      toast.error("Copie impossible dans cet environnement.");
    }
  };

  return (
    <div className="pb-24">
      {/* ── En-tête ─────────────────────────────────────────────── */}
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <span className="h-1 w-1 rounded-full bg-[var(--gold)]" />
            Coffre-fort documentaire · AFG Bank Gabon
          </p>
          <h1 className="font-display mt-2 text-[34px] leading-none tracking-tight ink">
            Documents
          </h1>
          <p className="muted mt-2 max-w-xl text-[12.5px] leading-relaxed">
            Toutes les pièces RH indexées, scellées et traçables. Recherchez, prévisualisez,
            téléchargez ou versez de nouvelles archives en quelques secondes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="btn btn-soft"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-label="Filtres avancés"
          >
            <Icons.SlidersHorizontal className="h-3.5 w-3.5" />
            Filtres
            {activeFilterCount > 0 && (
              <span className="ml-0.5 rounded-full bg-[var(--gold)] px-1.5 py-0.5 text-[9px] font-bold text-[#14100a]">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button className="btn btn-gold" onClick={() => setImportOpen(true)} aria-label="Importer un document">
            <Icons.UploadCloud className="h-4 w-4" />
            Importer
          </button>
        </div>
      </header>

      {/* ── KPIs ────────────────────────────────────────────────── */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Documents actifs", value: documents.length, icon: Icons.Files, hint: "pièces scellées" },
          { label: "Volume chiffré", value: formatBytes(kpis.volume), icon: Icons.HardDrive, hint: "stockage froid" },
          { label: "Expirent sous 30 j", value: kpis.expiring, icon: Icons.TimerReset, hint: "à renouveler" },
          { label: "Corbeille", value: trashedDocuments.length, icon: Icons.Trash2, hint: "rétention 30 jours" },
        ].map((kpi, index) => (
          <div
            key={kpi.label}
            className="card anim-rise p-4"
            style={{ animationDelay: `${index * 45}ms` }}
          >
            <div className="flex items-start justify-between">
              <p className="eyebrow">{kpi.label}</p>
              <kpi.icon className="h-3.5 w-3.5 text-[var(--faint)]" />
            </div>
            <p className="mono mt-3 text-[22px] font-medium leading-none ink">{kpi.value}</p>
            <p className="faint mt-1.5 text-[10.5px]">{kpi.hint}</p>
          </div>
        ))}
      </div>

      {/* ── Barre d'outils ──────────────────────────────────────── */}
      <div className="card mt-4 p-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="relative flex-1">
            <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--faint)]" />
            <input
              ref={searchRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un fichier, un collaborateur, une empreinte…"
              className="input pl-9 pr-9"
              aria-label="Rechercher un document"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--faint)] hover:text-[var(--ink)]"
                aria-label="Effacer la recherche"
              >
                <Icons.X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border p-0.5 hairline" style={{ background: "var(--surface-2)" }}>
              {(
                [
                  { id: "active", label: "Actifs", count: documents.length },
                  { id: "trash", label: "Corbeille", count: trashedDocuments.length },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setStatusFilter(tab.id)}
                  aria-label={tab.id === "trash" ? "Afficher la corbeille" : "Afficher les documents actifs"}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                    statusFilter === tab.id
                      ? "bg-[var(--gold)] text-[#14100a]"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {tab.label}
                  <span className="ml-1.5 opacity-60">{tab.count}</span>
                </button>
              ))}
            </div>

            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="select w-[132px]"
              aria-label="Trier"
            >
              <option value="recent">Plus récents</option>
              <option value="oldest">Plus anciens</option>
              <option value="name">Nom (A→Z)</option>
              <option value="size">Taille</option>
            </select>

            <div className="flex rounded-xl border p-0.5 hairline" style={{ background: "var(--surface-2)" }}>
              <button
                onClick={() => setView("table")}
                className={`btn-icon h-7 w-7 ${view === "table" ? "!text-[var(--gold)]" : ""}`}
                aria-label="Vue tableau"
                title="Vue tableau"
              >
                <Icons.List className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setView("grid")}
                className={`btn-icon h-7 w-7 ${view === "grid" ? "!text-[var(--gold)]" : ""}`}
                aria-label="Vue grille"
                title="Vue grille"
              >
                <Icons.LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Filtres avancés */}
        {filtersOpen && (
          <div className="anim-fade mt-3 grid gap-2 border-t pt-3 sm:grid-cols-2 xl:grid-cols-5 hairline">
            <label className="block">
              <span className="eyebrow mb-1 block">Type</span>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="select"
                aria-label="Filtrer par type"
              >
                <option value="">Tous les types</option>
                {documentTypes.map((t: any) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Catégorie</span>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="select"
                aria-label="Filtrer par catégorie"
              >
                <option value="">Toutes les catégories</option>
                {categories.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Collaborateur</span>
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="select"
                aria-label="Filtrer par collaborateur"
              >
                <option value="">Tous les collaborateurs</option>
                {employees.map((e: any) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} · {e.matricule}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Agence</span>
              <select
                value={agencyFilter}
                onChange={(e) => setAgencyFilter(e.target.value)}
                className="select"
                aria-label="Filtrer par agence"
              >
                <option value="">Toutes les agences</option>
                {agencies.map((a: any) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="eyebrow mb-1 block">Période</span>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="select"
                aria-label="Filtrer par période"
              >
                <option value="all">Toute la période</option>
                <option value="7">7 derniers jours</option>
                <option value="30">30 derniers jours</option>
                <option value="90">90 derniers jours</option>
                <option value="365">12 derniers mois</option>
              </select>
            </label>
            <div className="sm:col-span-2 xl:col-span-5 flex justify-end">
              <button onClick={resetFilters} className="btn btn-ghost btn-sm">
                <Icons.RotateCcw className="h-3.5 w-3.5" />
                Réinitialiser les filtres
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Contenu ─────────────────────────────────────────────── */}
      <div className="card mt-4 overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            hasDocuments={documents.length > 0}
            onImport={() => setImportOpen(true)}
            onReset={resetFilters}
          />
        ) : view === "table" ? (
          <TableView
            items={pageItems}
            selected={selected}
            statusFilter={statusFilter}
            typeById={typeById}
            employeeById={employeeById}
            agencyById={agencyById}
            onToggle={toggleSelect}
            onSelectAll={selectAllOnPage}
            onPreview={setPreviewDoc}
            onDownload={handleDownload}
            onDelete={setDeleteTarget}
            onRestore={handleRestore}
            onCopyHash={copyHash}
          />
        ) : (
          <GridView
            items={pageItems}
            selected={selected}
            typeById={typeById}
            employeeById={employeeById}
            agencyById={agencyById}
            onToggle={toggleSelect}
            onPreview={setPreviewDoc}
            onDownload={handleDownload}
            onDelete={setDeleteTarget}
            onRestore={handleRestore}
          />
        )}

        {filtered.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 hairline">
            <p className="faint text-[11px]">
              <span className="mono text-[var(--ink)]">{filtered.length}</span> pièce(s) · page {page} /{" "}
              {totalPages}
            </p>
            <div className="flex items-center gap-1">
              <button
                className="btn-icon"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                aria-label="Page précédente"
              >
                <Icons.ChevronLeft className="h-4 w-4" />
              </button>
              {Array.from({ length: Math.min(5, totalPages) }).map((_, index) => {
                const start = Math.max(1, Math.min(page - 2, totalPages - 4));
                const value = start + index;
                if (value > totalPages) return null;
                return (
                  <button
                    key={value}
                    onClick={() => setPage(value)}
                    className={`h-8 w-8 rounded-lg text-[11.5px] font-semibold transition-colors ${
                      value === page
                        ? "bg-[var(--gold)] text-[#14100a]"
                        : "text-[var(--muted)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {value}
                  </button>
                );
              })}
              <button
                className="btn-icon"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                aria-label="Page suivante"
              >
                <Icons.ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Barre d'actions groupées ────────────────────────────── */}
      {selected.size > 0 && (
        <div className="anim-pop fixed bottom-6 left-1/2 z-40 -translate-x-1/2">
          <div className="glass flex items-center gap-2 rounded-full px-3 py-2 shadow-2xl">
            <span className="mono ml-1 rounded-full bg-[var(--gold)] px-2 py-1 text-[10px] font-bold text-[#14100a]">
              {selected.size}
            </span>
            <span className="muted text-[11.5px]">sélectionné(s)</span>
            <span className="mx-1 h-5 w-px bg-[var(--line)]" />
            <button className="btn btn-soft btn-sm" onClick={handleBulkDownload}>
              <Icons.Download className="h-3.5 w-3.5" />
              Télécharger
            </button>
            <button className="btn btn-soft btn-sm !text-[var(--danger)]" onClick={handleBulkDelete}>
              <Icons.Trash2 className="h-3.5 w-3.5" />
              Supprimer
            </button>
            <button className="btn-icon" onClick={() => setSelected(new Set())} aria-label="Annuler la sélection">
              <Icons.X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── Modales ─────────────────────────────────────────────── */}
      {previewDoc && (
        <DocumentViewer
          document={previewDoc}
          documentTypes={documentTypes}
          categories={categories}
          employees={employees}
          onClose={() => setPreviewDoc(null)}
          onDownload={handleDownload}
          onPrint={(doc: any) => {
            downloadDocumentCertificate(doc, context(doc));
            toast.info("Impression : le récépissé PDF a été généré.");
          }}
        />
      )}

      {deleteTarget && (
        <Modal onClose={() => setDeleteTarget(null)} width="max-w-md">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(226,87,76,0.12)] text-[var(--danger)]">
              <Icons.AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-[15px] font-semibold ink">Déplacer vers la corbeille ?</h3>
              <p className="muted mt-1 text-[12px] leading-relaxed">
                «&nbsp;{deleteTarget.originalFileName}&nbsp;» sera conservé 30 jours puis purgé
                définitivement. L'action est tracée dans le journal d'audit.
              </p>
            </div>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn btn-soft" onClick={() => setDeleteTarget(null)}>
              Annuler
            </button>
            <button
              className="btn"
              style={{ background: "var(--danger)", color: "#fff" }}
              onClick={confirmDelete}
            >
              <Icons.Trash2 className="h-3.5 w-3.5" />
              Envoyer en corbeille
            </button>
          </div>
        </Modal>
      )}

      {importOpen && (
        <ImportModal
          documentTypes={documentTypes}
          employees={employees}
          currentUser={currentUser}
          onClose={() => setImportOpen(false)}
          onUpload={onUpload}
          onOpenDocument={(doc: any) => {
            setImportOpen(false);
            setPreviewDoc(doc);
          }}
        />
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────
   Table
   ──────────────────────────────────────────────────────────────── */
function TableView({
  items,
  selected,
  statusFilter,
  typeById,
  employeeById,
  agencyById,
  onToggle,
  onSelectAll,
  onPreview,
  onDownload,
  onDelete,
  onRestore,
  onCopyHash,
}: any) {
  const allSelected = items.length > 0 && items.every((d: any) => selected.has(d.id));

  return (
    <div className="overflow-x-auto scroll-thin">
      <table className="data-table min-w-[1080px]">
        <thead>
          <tr>
            <th className="w-9">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onSelectAll}
                className="h-3.5 w-3.5 cursor-pointer accent-[var(--gold)]"
                aria-label="Tout sélectionner"
              />
            </th>
            <th>Document</th>
            <th>Type</th>
            <th>Collaborateur</th>
            <th className="hidden xl:table-cell">Agence</th>
            <th>Importé le</th>
            <th className="hidden lg:table-cell">Taille</th>
            <th className="hidden lg:table-cell">SHA-256</th>
            <th>Statut</th>
            <th className="text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((doc: any) => {
            const visual = fileVisual(doc.mimeType);
            const type = typeById.get(doc.documentTypeId);
            const emp = employeeById.get(doc.employeeId);
            const agency = agencyById.get(doc.agencyId);
            const isSelected = selected.has(doc.id);
            return (
              <tr key={doc.id} data-selected={isSelected}>
                <td>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggle(doc.id)}
                    className="h-3.5 w-3.5 cursor-pointer accent-[var(--gold)]"
                    aria-label={`Sélectionner ${doc.originalFileName}`}
                  />
                </td>
                <td>
                  <button
                    onClick={() => onPreview(doc)}
                    className="group flex items-center gap-2.5 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border hairline" style={{ background: "var(--surface-2)" }}>
                      <visual.icon className={`h-4 w-4 ${visual.tone}`} />
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-[240px] truncate text-[12px] font-medium text-[var(--ink)] group-hover:text-[var(--gold)]">
                        {doc.originalFileName}
                      </span>
                      <span className="faint block max-w-[240px] truncate text-[10px]">
                        {doc.description || "Sans description"}
                      </span>
                    </span>
                  </button>
                </td>
                <td>
                  <span className="chip">{type?.name ?? "Document"}</span>
                </td>
                <td>
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full border text-[9px] font-semibold hairline" style={{ background: "var(--surface-2)" }}>
                      {initials(emp?.fullName)}
                    </span>
                    <span className="min-w-0">
                      <span className="block max-w-[130px] truncate text-[11.5px] text-[var(--ink-soft)]">
                        {emp?.fullName ?? "Non associé"}
                      </span>
                      <span className="mono faint block text-[9.5px]">{emp?.matricule ?? "—"}</span>
                    </span>
                  </div>
                </td>
                <td className="hidden xl:table-cell">
                  <span className="text-[11px]">{agency?.name?.replace("AFG BANK ", "") ?? "—"}</span>
                </td>
                <td>
                  <span className="mono text-[10.5px] text-[var(--muted)]">{formatDate(doc.uploadDate)}</span>
                </td>
                <td className="hidden lg:table-cell">
                  <span className="mono text-[10.5px] text-[var(--muted)]">{formatBytes(Number(doc.fileSize) || 0)}</span>
                </td>
                <td className="hidden lg:table-cell">
                  <button
                    onClick={() => onCopyHash(String(doc.checksum ?? ""))}
                    className="mono flex items-center gap-1 text-[10px] text-[var(--muted)] hover:text-[var(--gold)]"
                    title="Copier l'empreinte complète"
                  >
                    {String(doc.checksum ?? "—").slice(0, 12)}…
                    <Icons.Copy className="h-3 w-3" />
                  </button>
                </td>
                <td>
                  <StatusBadge doc={doc} statusFilter={statusFilter} />
                  <span className="mono faint ml-1 text-[9px]">v{doc.version ?? 1}</span>
                </td>
                <td>
                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onDownload(doc)}
                      className="btn btn-soft btn-sm"
                      title="Télécharger le certificat d'accès"
                    >
                      <Icons.Download className="h-3.5 w-3.5" />
                      Télécharger
                    </button>
                    <button
                      onClick={() => onPreview(doc)}
                      className="btn-icon"
                      title="Prévisualiser"
                      aria-label={`Prévisualiser ${doc.originalFileName}`}
                    >
                      <Icons.Eye className="h-4 w-4" />
                    </button>
                    {statusFilter === "trash" ? (
                      <button
                        onClick={() => onRestore(doc)}
                        className="btn-icon gold"
                        title="Restaurer"
                        aria-label={`Restaurer ${doc.originalFileName}`}
                      >
                        <Icons.RotateCcw className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        onClick={() => onDelete(doc)}
                        className="btn-icon danger"
                        title="Supprimer"
                        aria-label={`Supprimer ${doc.originalFileName}`}
                      >
                        <Icons.Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────
   Grille
   ──────────────────────────────────────────────────────────────── */
function GridView({
  items,
  selected,
  typeById,
  employeeById,
  agencyById,
  onToggle,
  onPreview,
  onDownload,
  onDelete,
  onRestore,
}: any) {
  return (
    <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((doc: any, index: number) => {
        const visual = fileVisual(doc.mimeType);
        const type = typeById.get(doc.documentTypeId);
        const emp = employeeById.get(doc.employeeId);
        const agency = agencyById.get(doc.agencyId);
        const isSelected = selected.has(doc.id);
        return (
          <article
            key={doc.id}
            className="anim-rise group relative flex flex-col rounded-2xl border p-4 transition-all hover:-translate-y-0.5 hairline"
            style={{
              background: isSelected ? "rgba(201,168,76,0.07)" : "var(--surface-2)",
              animationDelay: `${index * 35}ms`,
            }}
          >
            <div className="flex items-start justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border hairline" style={{ background: "var(--bg-soft)" }}>
                <visual.icon className={`h-5 w-5 ${visual.tone}`} />
              </span>
              <input
                type="checkbox"
                checked={isSelected}
                onChange={() => onToggle(doc.id)}
                className="h-3.5 w-3.5 cursor-pointer accent-[var(--gold)]"
                aria-label={`Sélectionner ${doc.originalFileName}`}
              />
            </div>

            <button onClick={() => onPreview(doc)} className="mt-3 text-left">
              <h3 className="line-clamp-2 text-[12.5px] font-medium leading-snug text-[var(--ink)] group-hover:text-[var(--gold)]">
                {doc.originalFileName}
              </h3>
              <p className="faint mt-1 line-clamp-1 text-[10.5px]">{doc.description || "Sans description"}</p>
            </button>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="chip">{type?.name ?? "Document"}</span>
              <StatusBadge doc={doc} statusFilter={doc.isDeleted ? "trash" : "active"} />
              <span className="chip mono">v{doc.version ?? 1}</span>
            </div>

            <div className="mt-3 space-y-1 border-t pt-3 text-[10.5px] hairline">
              <p className="flex items-center justify-between">
                <span className="faint">Collaborateur</span>
                <span className="truncate pl-2 text-[var(--ink-soft)]">{emp?.fullName ?? "—"}</span>
              </p>
              <p className="flex items-center justify-between">
                <span className="faint">Agence</span>
                <span className="truncate pl-2 text-[var(--ink-soft)]">
                  {agency?.name?.replace("AFG BANK ", "") ?? "—"}
                </span>
              </p>
              <p className="flex items-center justify-between">
                <span className="faint">Importé le</span>
                <span className="mono text-[var(--ink-soft)]">{formatDate(doc.uploadDate)}</span>
              </p>
              <p className="flex items-center justify-between">
                <span className="faint">Taille</span>
                <span className="mono text-[var(--ink-soft)]">{formatBytes(Number(doc.fileSize) || 0)}</span>
              </p>
            </div>

            <div className="mt-3 flex items-center gap-1.5">
              <button className="btn btn-soft btn-sm flex-1" onClick={() => onDownload(doc)}>
                <Icons.Download className="h-3.5 w-3.5" />
                Télécharger
              </button>
              <button className="btn-icon" onClick={() => onPreview(doc)} aria-label="Prévisualiser">
                <Icons.Eye className="h-4 w-4" />
              </button>
              {doc.isDeleted ? (
                <button className="btn-icon gold" onClick={() => onRestore(doc)} aria-label="Restaurer">
                  <Icons.RotateCcw className="h-4 w-4" />
                </button>
              ) : (
                <button className="btn-icon danger" onClick={() => onDelete(doc)} aria-label="Supprimer">
                  <Icons.Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function StatusBadge({ doc, statusFilter }: { doc: any; statusFilter: string }) {
  if (doc.isDeleted || statusFilter === "trash") return <span className="chip chip-danger">Corbeille</span>;
  const days = daysUntil(doc.expiresAt);
  if (days !== null && days < 0) return <span className="chip chip-danger">Expiré</span>;
  if (days !== null && days <= 30) return <span className="chip chip-warn">Expire {days} j</span>;
  return <span className="chip chip-ok">Actif</span>;
}

/* ────────────────────────────────────────────────────────────────
   État vide
   ──────────────────────────────────────────────────────────────── */
function EmptyState({
  hasDocuments,
  onImport,
  onReset,
}: {
  hasDocuments: boolean;
  onImport: () => void;
  onReset: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <div className="relative mb-5">
        <div
          className="absolute inset-0 rounded-full blur-2xl"
          style={{ background: "radial-gradient(circle, rgba(201,168,76,0.28), transparent 70%)" }}
        />
        <div
          className="relative flex h-16 w-16 items-center justify-center rounded-2xl border"
          style={{ background: "var(--surface-2)", borderColor: "var(--gold-line)" }}
        >
          <Icons.Inbox className="h-7 w-7 text-[var(--gold)]" />
        </div>
      </div>
      <h3 className="font-display text-[22px] ink">
        {hasDocuments ? "Aucune pièce ne correspond" : "Le coffre-fort est prêt"}
      </h3>
      <p className="muted mt-2 max-w-sm text-[12px] leading-relaxed">
        {hasDocuments
          ? "Ajustez votre recherche ou réinitialisez les filtres pour retrouver vos archives."
          : "Versez votre première archive RH : elle sera scellée par empreinte SHA-256 et tracée dans le journal d'audit."}
      </p>
      <div className="mt-5 flex items-center gap-2">
        {hasDocuments && (
          <button className="btn btn-soft" onClick={onReset}>
            <Icons.RotateCcw className="h-3.5 w-3.5" />
            Réinitialiser
          </button>
        )}
        <button className="btn btn-gold" onClick={onImport}>
          <Icons.UploadCloud className="h-4 w-4" />
          Importer un document
        </button>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────
   Modale générique
   ──────────────────────────────────────────────────────────────── */
function Modal({
  children,
  onClose,
  width = "max-w-2xl",
}: {
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-4"
      style={{ background: "var(--scrim)", backdropFilter: "blur(8px)" }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={`anim-pop card w-full ${width} max-h-[92vh] overflow-y-auto scroll-thin p-5`}>
        {children}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────
   Import multi-fichiers
   ──────────────────────────────────────────────────────────────── */
function ImportModal({
  documentTypes,
  employees,
  currentUser,
  onClose,
  onUpload,
  onOpenDocument,
}: {
  documentTypes: any[];
  employees: any[];
  currentUser: any;
  onClose: () => void;
  onUpload: (payload: any) => Promise<any> | void;
  onOpenDocument?: (doc: any) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [documentTypeId, setDocumentTypeId] = useState(documentTypes[0]?.id ?? "");
  const [employeeId, setEmployeeId] = useState(currentUser?.id ?? "");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [imported, setImported] = useState<any[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const next = Array.from(incoming).filter((file) => file.size <= 50 * 1024 * 1024);
    if (next.length !== incoming.length) toast.error("Certains fichiers dépassent 50 Mo.");
    setFiles((prev) => [...prev, ...next.filter((f) => !prev.some((p) => p.name === f.name && p.size === f.size))]);
  };

  const submit = async () => {
    if (!files.length) {
      toast.error("Sélectionnez au moins un fichier.");
      return;
    }
    if (!documentTypeId) {
      toast.error("Choisissez un type de document.");
      return;
    }
    setSubmitting(true);
    try {
      const sealed: any[] = [];
      for (const file of files) {
        const form = new FormData();
        form.append("file", file);
        form.append("documentTypeId", documentTypeId);
        if (employeeId) form.append("employeeId", employeeId);
        form.append(
          "description",
          description || `Versement du ${new Date().toLocaleDateString("fr-FR")}`
        );
        const result: any = await onUpload(form);
        sealed.push(
          result?.data ?? {
            id: `local-${file.name}-${file.lastModified}`,
            originalFileName: file.name,
            fileSize: file.size,
            mimeType: file.type || "application/octet-stream",
            uploadDate: new Date().toISOString(),
          }
        );
      }
      setImported(sealed);
      toast.success(`${files.length} document(s) scellé(s) et indexé(s).`);
    } catch (error: any) {
      toast.error(error?.message ?? "Import impossible.");
    } finally {
      setSubmitting(false);
    }
  };

  // Confirmation après enregistrement : un bouton « Voir » à côté de chaque
  // pièce importée, et l'action principale conservée en bas de la modale.
  if (imported.length > 0) {
    return (
      <Modal onClose={onClose} width="max-w-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow">Versement enregistré</p>
            <h3 className="font-display mt-1 text-[22px] ink">Archives scellées</h3>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Fermer">
            <Icons.X className="h-4 w-4" />
          </button>
        </div>

        <div
          className="mt-4 flex items-center gap-3 rounded-2xl border p-4"
          style={{ background: "rgba(53,199,122,0.08)", borderColor: "rgba(53,199,122,0.3)" }}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[rgba(53,199,122,0.16)] text-[var(--ok)]">
            <Icons.CheckCircle2 className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[13px] font-semibold ink">
              {imported.length} document(s) scellé(s) et indexé(s)
            </p>
            <p className="faint mt-0.5 text-[10.5px]">
              Empreinte SHA-256 calculée · versement tracé dans le journal d'audit COBAC.
            </p>
          </div>
        </div>

        <ul className="mt-4 space-y-2">
          {imported.map((doc, index) => (
            <li
              key={`${doc.id}-${index}`}
              className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 hairline"
              style={{ background: "var(--surface-2)" }}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icons.FileText className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] ink">{doc.originalFileName}</span>
                  <span className="mono faint block text-[9.5px]">
                    {formatBytes(Number(doc.fileSize) || 0)}
                  </span>
                </span>
              </span>
              <button
                className="btn btn-soft btn-sm shrink-0"
                onClick={() => onOpenDocument?.(doc)}
                disabled={!onOpenDocument}
              >
                <Icons.Eye className="h-3.5 w-3.5" />
                Voir
              </button>
            </li>
          ))}
        </ul>

        <div
          className="sticky bottom-0 mt-5 flex justify-end gap-2 border-t pt-3 hairline"
          style={{ background: "var(--bg-soft)" }}
        >
          <button className="btn btn-soft" onClick={onClose}>
            Fermer
          </button>
          <button
            className="btn btn-gold"
            onClick={() => {
              setImported([]);
              setFiles([]);
              setDescription("");
            }}
          >
            <Icons.UploadCloud className="h-4 w-4" />
            Importer un autre
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} width="max-w-2xl">
      <div className="flex items-start justify-between">
        <div>
          <p className="eyebrow">Versement documentaire</p>
          <h3 className="font-display mt-1 text-[22px] ink">Importer des archives</h3>
        </div>
        <button className="btn-icon" onClick={onClose} aria-label="Fermer">
          <Icons.X className="h-4 w-4" />
        </button>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(event.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className="mt-4 cursor-pointer rounded-2xl border border-dashed p-7 text-center transition-colors"
        style={{
          borderColor: dragging ? "var(--gold)" : "var(--line-strong)",
          background: dragging ? "rgba(201,168,76,0.07)" : "var(--surface-2)",
        }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.png,.jpg,.jpeg,.txt"
          onChange={(event) => addFiles(event.target.files)}
        />
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border hairline" style={{ background: "var(--bg-soft)" }}>
          <Icons.UploadCloud className="h-5 w-5 text-[var(--gold)]" />
        </div>
        <p className="mt-3 text-[12.5px] font-medium ink">
          Glissez vos fichiers ici ou cliquez pour parcourir
        </p>
        <p className="faint mt-1 text-[10.5px]">
          PDF, Word, Excel, images · 50 Mo maximum par fichier · empreinte SHA-256 automatique
        </p>
      </div>

      {files.length > 0 && (
        <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto scroll-thin">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center justify-between rounded-xl border px-3 py-2 hairline"
              style={{ background: "var(--surface-2)" }}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icons.FileText className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                <span className="truncate text-[11.5px] ink">{file.name}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="mono faint text-[10px]">{formatBytes(file.size)}</span>
                <button
                  onClick={(event) => {
                    event.stopPropagation();
                    setFiles((prev) => prev.filter((_, i) => i !== index));
                  }}
                  className="btn-icon h-6 w-6"
                  aria-label={`Retirer ${file.name}`}
                >
                  <Icons.X className="h-3 w-3" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="eyebrow mb-1 block">Type de document *</span>
          <select
            value={documentTypeId}
            onChange={(event) => setDocumentTypeId(event.target.value)}
            className="select"
          >
            {documentTypes.map((type: any) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="eyebrow mb-1 block">Collaborateur</span>
          <select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)} className="select">
            <option value="">Non associé</option>
            {employees.map((employee: any) => (
              <option key={employee.id} value={employee.id}>
                {employee.fullName} · {employee.matricule}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-3 block">
        <span className="eyebrow mb-1 block">Description administrative</span>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={2}
          placeholder="Ex. Contrat CDI signé le 12/03, à conserver 10 ans…"
          className="input"
        />
      </label>

      <div className="mt-5 flex items-center justify-between gap-2">
        <p className="faint flex items-center gap-1.5 text-[10.5px]">
          <Icons.ShieldCheck className="h-3.5 w-3.5 text-[var(--gold)]" />
          Versement tracé dans le journal d'audit COBAC
        </p>
        <div className="flex gap-2">
          <button className="btn btn-soft" onClick={onClose}>
            Annuler
          </button>
          <button className="btn btn-gold" onClick={submit} disabled={submitting}>
            {submitting ? <Icons.Loader2 className="h-4 w-4 animate-spin" /> : <Icons.UploadCloud className="h-4 w-4" />}
            Sceller {files.length > 0 ? `(${files.length})` : ""}
          </button>
        </div>
      </div>
    </Modal>
  );
}
