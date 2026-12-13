/**
 * SuperAdminDashboard.tsx — Tableau de bord premium du Cabinet DG.
 * Supervision nationale du coffre-fort : indicateurs réels, activité
 * d'archivage, raccourcis d'habilitation (COBAC, archivage à froid,
 * vérification d'identités, purge du cache) et flux récents.
 */
import React, { useMemo, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { downloadManifest, formatBytes } from "../utils/certificate";
import { generateCobacReport } from "../utils/cobacReport";
import { apiMutate } from "../services/api.client";

interface DashboardProps {
  currentUser: any;
  employees: any[];
  documents: any[];
  agencies: any[];
  activityLogs?: any[];
  onNavigate?: (tab: string) => void;
}

const MONTH_LABELS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Juin", "Juil", "Août", "Sep", "Oct", "Nov", "Déc"];

function initials(name?: string) {
  if (!name) return "··";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function formatDay(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

export default function SuperAdminDashboard({
  currentUser,
  employees,
  documents,
  agencies,
  activityLogs = [],
  onNavigate,
}: DashboardProps) {
  const [coldOpen, setColdOpen] = useState(false);
  const [identityOpen, setIdentityOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const activeDocs = useMemo(() => documents.filter((doc) => !doc.isDeleted), [documents]);

  const volume = useMemo(
    () => activeDocs.reduce((sum, doc) => sum + (Number(doc.fileSize) || 0), 0),
    [activeDocs]
  );

  const expiring = useMemo(() => {
    const now = Date.now();
    return activeDocs.filter((doc) => {
      if (!doc.expiresAt) return false;
      const days = (new Date(doc.expiresAt).getTime() - now) / 86_400_000;
      return days >= 0 && days <= 30;
    });
  }, [activeDocs]);

  const series = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }).map((_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const total = activeDocs.filter((doc) => {
        const uploaded = new Date(doc.uploadDate ?? 0);
        return uploaded.getFullYear() === date.getFullYear() && uploaded.getMonth() === date.getMonth();
      }).length;
      return { month: MONTH_LABELS[date.getMonth()], versements: total };
    });
  }, [activeDocs]);

  const agencyName = (id?: string) => agencies.find((agency) => agency.id === id)?.name ?? "Non rattaché";

  const recentDocs = useMemo(
    () =>
      [...activeDocs]
        .sort((a, b) => new Date(b.uploadDate ?? 0).getTime() - new Date(a.uploadDate ?? 0).getTime())
        .slice(0, 5),
    [activeDocs]
  );

  const recentLogs = useMemo(
    () =>
      [...activityLogs]
        .sort((a: any, b: any) => new Date(b.timestamp ?? 0).getTime() - new Date(a.timestamp ?? 0).getTime())
        .slice(0, 5),
    [activityLogs]
  );

  const coldCandidates = useMemo(() => {
    const threshold = Date.now() - 365 * 86_400_000;
    return activeDocs
      .filter((doc) => new Date(doc.uploadDate ?? 0).getTime() < threshold)
      .sort((a, b) => new Date(a.uploadDate ?? 0).getTime() - new Date(b.uploadDate ?? 0).getTime());
  }, [activeDocs]);

  const identityAudit = useMemo(
    () =>
      agencies.map((agency) => {
        const staff = employees.filter((employee) => employee.agencyId === agency.id);
        const flagged = staff.filter((employee) => {
          const status = String(employee.status ?? "").toLowerCase();
          const active = status === "active" || status === "actif";
          return !employee.photoUrl || !active || !employee.matricule;
        });
        return { agency, staff, flagged };
      }),
    [agencies, employees]
  );

  const flaggedTotal = identityAudit.reduce((sum, row) => sum + row.flagged.length, 0);

  const handleCobacReport = () => {
    setBusy("cobac");
    try {
      generateCobacReport({ documents, employees, agencies, user: currentUser });
      toast.success("Rapport de conformité COBAC généré et téléchargé.");
    } catch (error: any) {
      toast.error(error?.message ?? "Génération du rapport impossible.");
    } finally {
      setBusy(null);
    }
  };

  const handleColdArchive = () => {
    if (!coldCandidates.length) {
      toast.info("Aucune pièce n'a atteint la rétention froide (12 mois).");
      return;
    }
    downloadManifest(
      coldCandidates.map((doc) => ({
        ...doc,
        agencyName: agencyName(doc.agencyId),
        employeeName: employees.find((employee) => employee.id === doc.employeeId)?.fullName,
      })),
      { userName: currentUser?.fullName, userRole: currentUser?.roleName }
    );
    toast.success(`Bordereau d'archivage à froid généré (${coldCandidates.length} pièces).`);
    setColdOpen(false);
  };

  const handlePurgeCache = async () => {
    setBusy("cache");
    try {
      const result = await apiMutate<{ purged: number }>("/api/admin/purge-cache", "POST");
      if (!result.success) throw new Error(result.message || "Purge impossible.");
      toast.success(result.message || "Cache de connexions purgé.");
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || "Purge impossible.");
    } finally {
      setBusy(null);
    }
  };

  const shortcuts = [
    {
      id: "cobac",
      icon: Icons.FileSpreadsheet,
      tone: "var(--gold)",
      label: "Rapport Conformité COBAC",
      hint: "PDF officiel consolidé",
      onClick: handleCobacReport,
      busy: busy === "cobac",
    },
    {
      id: "cold",
      icon: Icons.PackageOpen,
      tone: "#8b7bff",
      label: "Archivage à froid global",
      hint: `${coldCandidates.length} pièce(s) éligible(s)`,
      onClick: () => setColdOpen(true),
      busy: false,
    },
    {
      id: "identity",
      icon: Icons.UserCheck2,
      tone: "var(--ok)",
      label: "Vérification d'Identités",
      hint: flaggedTotal ? `${flaggedTotal} profil(s) à revoir` : "Réseau conforme",
      onClick: () => setIdentityOpen(true),
      busy: false,
    },
  ];

  return (
    <div className="pb-16">
      {/* En-tête */}
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <span className="h-1 w-1 rounded-full bg-[var(--gold)]" />
            Pilotage · Cabinet DG
          </p>
          <h1 className="font-display mt-2 text-[34px] leading-none tracking-tight ink">
            Tableau de bord
          </h1>
          <p className="muted mt-2 max-w-xl text-[12.5px] leading-relaxed">
            Supervision nationale des archives RH d'AFG Bank Gabon : volumes, échéances et
            habilitations réglementaires en un regard.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip chip-ok">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
            Système opérationnel
          </span>
          <span className="chip mono">
            {new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}
          </span>
        </div>
      </header>

      {/* Indicateurs */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Effectif national", value: employees.length, hint: "collaborateurs suivis", icon: Icons.Users },
          { label: "Documents scellés", value: activeDocs.length, hint: "pièces indexées", icon: Icons.Files },
          { label: "Réseau d'agences", value: agencies.length, hint: "agences connectées", icon: Icons.Building2 },
          { label: "Volume chiffré", value: formatBytes(volume), hint: "stockage scellé", icon: Icons.HardDrive },
        ].map((kpi, index) => (
          <div key={kpi.label} className="card anim-rise p-4" style={{ animationDelay: `${index * 45}ms` }}>
            <div className="flex items-start justify-between">
              <p className="eyebrow">{kpi.label}</p>
              <kpi.icon className="h-3.5 w-3.5 text-[var(--faint)]" />
            </div>
            <p className="mono mt-3 text-[22px] font-medium leading-none ink">{kpi.value}</p>
            <p className="faint mt-1.5 text-[10.5px]">{kpi.hint}</p>
          </div>
        ))}
      </div>

      {/* Activité + raccourcis */}
      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Activité d'archivage</p>
              <h2 className="font-display mt-1 text-[20px] ink">Versements des 6 derniers mois</h2>
            </div>
            <span className="chip chip-gold mono">{activeDocs.length} pièces</span>
          </div>
          <div className="mt-4 h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="arhiUploads" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c9a84c" stopOpacity={0.42} />
                    <stop offset="100%" stopColor="#c9a84c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={10} stroke="#969eb2" />
                <YAxis tickLine={false} axisLine={false} fontSize={10} stroke="#969eb2" allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    background: "var(--bg-soft)",
                    border: "1px solid var(--line)",
                    borderRadius: 12,
                    fontSize: 11,
                    color: "var(--ink)",
                  }}
                  labelStyle={{ color: "var(--ink)" }}
                  itemStyle={{ color: "var(--gold-soft)" }}
                />
                <Area
                  type="monotone"
                  dataKey="versements"
                  name="Versements"
                  stroke="#c9a84c"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#arhiUploads)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              { label: "Échéances < 30 j", value: expiring.length, icon: Icons.TimerReset },
              { label: "Rétention froide", value: coldCandidates.length, icon: Icons.Snowflake },
              { label: "Profils à revoir", value: flaggedTotal, icon: Icons.ShieldAlert },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border p-2.5 hairline" style={{ background: "var(--surface-2)" }}>
                <p className="faint flex items-center gap-1.5 text-[10px]">
                  <item.icon className="h-3 w-3" />
                  {item.label}
                </p>
                <p className="mono mt-1 text-[15px] ink">{item.value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="card flex flex-col p-5">
          <p className="eyebrow">Habilitations nationales</p>
          <h2 className="font-display mt-1 text-[20px] ink">Raccourcis</h2>
          <p className="faint mt-1 text-[10.5px] leading-relaxed">
            Actions prioritaires directes réservées au Cabinet DG.
          </p>

          <div className="mt-4 space-y-2">
            {shortcuts.map((shortcut) => (
              <button
                key={shortcut.id}
                onClick={shortcut.onClick}
                disabled={shortcut.busy}
                className="flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors hairline hover:bg-[var(--surface-2)] disabled:opacity-50"
                style={{ background: "var(--surface-2)" }}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  {shortcut.busy ? (
                    <Icons.Loader2 className="h-4 w-4 animate-spin" style={{ color: shortcut.tone }} />
                  ) : (
                    <shortcut.icon className="h-4 w-4 shrink-0" style={{ color: shortcut.tone }} />
                  )}
                  <span className="min-w-0">
                    <span className="block truncate text-[11.5px] font-semibold ink">{shortcut.label}</span>
                    <span className="faint block truncate text-[10px]">{shortcut.hint}</span>
                  </span>
                </span>
                <Icons.ChevronRight className="h-4 w-4 shrink-0 text-[var(--faint)]" />
              </button>
            ))}
          </div>

          <div
            className="mt-auto rounded-2xl border p-3"
            style={{ borderColor: "var(--gold-line)", background: "rgba(201,168,76,0.07)" }}
          >
            <p className="eyebrow gold">Conseil sécurité</p>
            <p className="muted mt-1 text-[10.5px] leading-relaxed">
              Veuillez purger le cache de connexions LDAP à l'agence des mines chaque fin de semaine.
            </p>
            <button className="btn btn-gold btn-sm mt-2.5 w-full" onClick={handlePurgeCache} disabled={busy === "cache"}>
              {busy === "cache" ? (
                <Icons.Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Icons.RefreshCw className="h-3.5 w-3.5" />
              )}
              Purger le cache maintenant
            </button>
          </div>
        </div>
      </div>

      {/* Flux récents */}
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Coffre-fort</p>
              <h2 className="font-display mt-1 text-[20px] ink">Derniers versements</h2>
            </div>
            <button className="btn btn-soft btn-sm" onClick={() => onNavigate?.("documents")}>
              Tout voir
              <Icons.ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 space-y-1.5">
            {recentDocs.length === 0 && <p className="muted py-6 text-center text-[11.5px]">Aucun versement enregistré.</p>}
            {recentDocs.map((doc) => (
              <button
                key={doc.id}
                onClick={() => onNavigate?.("documents")}
                className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--surface-2)]"
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border hairline"
                  style={{ background: "var(--surface-2)" }}
                >
                  <Icons.FileText className="h-3.5 w-3.5 text-[var(--gold)]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11.5px] font-medium ink">{doc.originalFileName}</span>
                  <span className="faint block truncate text-[10px]">
                    {agencyName(doc.agencyId)} · {formatDay(doc.uploadDate)}
                  </span>
                </span>
                <span className="mono faint shrink-0 text-[10px]">{formatBytes(Number(doc.fileSize) || 0)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Gouvernance</p>
              <h2 className="font-display mt-1 text-[20px] ink">Journal d'audit récent</h2>
            </div>
            <button className="btn btn-soft btn-sm" onClick={() => onNavigate?.("activity-logs")}>
              Ouvrir
              <Icons.ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="mt-3 space-y-1.5">
            {recentLogs.length === 0 && <p className="muted py-6 text-center text-[11.5px]">Aucune activité récente.</p>}
            {recentLogs.map((log: any) => (
              <div key={log.id} className="flex items-center gap-2.5 rounded-xl px-2 py-2">
                <span
                  className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold hairline"
                  style={{ background: "var(--surface-2)" }}
                >
                  {initials(log.userFullName)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11.5px] font-medium ink">{log.userFullName}</span>
                  <span className="faint block truncate text-[10px]">{log.entityLabel}</span>
                </span>
                <span className="mono faint shrink-0 text-[10px]">{formatDay(log.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Accès rapides */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { id: "documents", label: "Coffre-fort", icon: Icons.Files },
          { id: "employees", label: "Collaborateurs", icon: Icons.Users },
          { id: "workflow", label: "Demandes d'accès", icon: Icons.Route },
          { id: "chatbot", label: "Assistant ARHI", icon: Icons.Sparkles },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate?.(item.id)}
            className="card hoverable flex items-center gap-2 px-3 py-3 text-left"
          >
            <item.icon className="h-4 w-4 text-[var(--gold)]" />
            <span className="text-[11.5px] font-semibold ink">{item.label}</span>
          </button>
        ))}
      </div>

      {/* Archivage à froid */}
      {coldOpen && (
        <Overlay onClose={() => setColdOpen(false)}>
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Rétention longue durée</p>
              <h3 className="font-display mt-1 text-[22px] ink">Archivage à froid global</h3>
            </div>
            <button className="btn-icon" onClick={() => setColdOpen(false)} aria-label="Fermer">
              <Icons.X className="h-4 w-4" />
            </button>
          </div>

          <p className="muted mt-2 text-[12px] leading-relaxed">
            Les pièces versées depuis plus de 12 mois peuvent basculer vers le stockage froid. Un
            bordereau signé reprend leur empreinte SHA-256 avant transfert.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl border p-3 hairline" style={{ background: "var(--surface-2)" }}>
              <p className="faint text-[10px]">Pièces éligibles</p>
              <p className="mono mt-1 text-[18px] ink">{coldCandidates.length}</p>
            </div>
            <div className="rounded-xl border p-3 hairline" style={{ background: "var(--surface-2)" }}>
              <p className="faint text-[10px]">Volume concerné</p>
              <p className="mono mt-1 text-[18px] ink">
                {formatBytes(coldCandidates.reduce((sum, doc) => sum + (Number(doc.fileSize) || 0), 0))}
              </p>
            </div>
          </div>

          <ul className="mt-3 max-h-52 space-y-1.5 overflow-y-auto scroll-thin">
            {coldCandidates.length === 0 && (
              <li className="muted rounded-xl border p-4 text-center text-[11.5px] hairline">
                Aucune pièce n'a encore atteint la rétention froide de 12 mois.
              </li>
            )}
            {coldCandidates.slice(0, 12).map((doc) => (
              <li
                key={doc.id}
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 hairline"
                style={{ background: "var(--surface-2)" }}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icons.FileArchive className="h-3.5 w-3.5 shrink-0 text-[var(--gold)]" />
                  <span className="truncate text-[11.5px] ink">{doc.originalFileName}</span>
                </span>
                <span className="mono faint shrink-0 text-[10px]">{formatDay(doc.uploadDate)}</span>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex justify-end gap-2 border-t pt-3 hairline">
            <button className="btn btn-soft" onClick={() => setColdOpen(false)}>
              Annuler
            </button>
            <button className="btn btn-gold" onClick={handleColdArchive} disabled={!coldCandidates.length}>
              <Icons.Download className="h-3.5 w-3.5" />
              Générer le bordereau
            </button>
          </div>
        </Overlay>
      )}

      {/* Vérification d'identités */}
      {identityOpen && (
        <Overlay onClose={() => setIdentityOpen(false)} width="max-w-2xl">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Contrôle d'accréditation</p>
              <h3 className="font-display mt-1 text-[22px] ink">Vérification d'identités</h3>
            </div>
            <button className="btn-icon" onClick={() => setIdentityOpen(false)} aria-label="Fermer">
              <Icons.X className="h-4 w-4" />
            </button>
          </div>

          <p className="muted mt-2 text-[12px] leading-relaxed">
            Contrôle des dossiers collaborateurs par agence : photo 4x4, matricule et statut de
            compte. {flaggedTotal} profil(s) nécessitent une revue.
          </p>

          <div className="mt-4 space-y-2">
            {identityAudit.map(({ agency, staff, flagged }) => (
              <div key={agency.id} className="rounded-xl border p-3 hairline" style={{ background: "var(--surface-2)" }}>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-[11.5px] font-semibold ink">{agency.name}</p>
                  <span className={`chip ${flagged.length ? "chip-warn" : "chip-ok"}`}>
                    {flagged.length ? `${flagged.length} à revoir` : "Conforme"}
                  </span>
                </div>
                <p className="faint mt-1 text-[10px]">{staff.length} collaborateur(s) rattaché(s)</p>
                {flagged.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {flagged.slice(0, 4).map((employee) => {
                      const status = String(employee.status ?? "").toLowerCase();
                      const active = status === "active" || status === "actif";
                      return (
                        <li key={employee.id} className="flex items-center justify-between gap-2 text-[10.5px]">
                          <span className="truncate ink">{employee.fullName}</span>
                          <span className="faint shrink-0">
                            {!employee.photoUrl
                              ? "Photo manquante"
                              : !active
                              ? `Compte ${status || "inactif"}`
                              : "Matricule absent"}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="mt-5 flex justify-end border-t pt-3 hairline">
            <button className="btn btn-soft" onClick={() => setIdentityOpen(false)}>
              Fermer
            </button>
          </div>
        </Overlay>
      )}
    </div>
  );
}

function Overlay({
  children,
  onClose,
  width = "max-w-xl",
}: {
  children: React.ReactNode;
  onClose: () => void;
  width?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-4"
      style={{ background: "var(--scrim)", backdropFilter: "blur(8px)" }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={`anim-pop card w-full ${width} max-h-[90vh] overflow-y-auto scroll-thin p-5`}>{children}</div>
    </div>
  );
}
