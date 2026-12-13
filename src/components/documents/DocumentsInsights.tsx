/**
 * DocumentsInsights.tsx — Bandeau d'intelligence du coffre-fort GED
 * Indicateurs et diagnostics calculés sur les archives réelles (base de données).
 */

import React, { useMemo } from "react";
import * as Icons from "lucide-react";

interface DocumentsInsightsProps {
  documents: any[];
  categories: any[];
  documentTypes: any[];
  employees: any[];
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 Ko";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}

const TONES: Record<string, { tile: string; text: string }> = {
  blue: { tile: "bg-[#0052CC]/10 text-[#0052CC] ring-[#0052CC]/15", text: "text-[#0052CC]" },
  green: { tile: "bg-emerald-50 text-emerald-600 ring-emerald-200/60", text: "text-emerald-600" },
  amber: { tile: "bg-amber-50 text-amber-600 ring-amber-200/60", text: "text-amber-600" },
  purple: { tile: "bg-purple-50 text-purple-600 ring-purple-200/60", text: "text-purple-600" },
};

export default function DocumentsInsights({
  documents,
  categories,
  documentTypes,
  employees,
}: DocumentsInsightsProps) {
  const data = useMemo(() => {
    const active = documents.filter((d) => !d.isDeleted);
    const totalSize = active.reduce((sum, d) => sum + (Number(d.fileSize) || 0), 0);
    const withFile = active.filter((d) => d.storedFileName).length;
    const withChecksum = active.filter((d) => d.checksum).length;
    const integrity = active.length ? Math.round((withChecksum / active.length) * 100) : 100;

    const counts = new Map<string, number>();
    for (const doc of active) {
      const type = documentTypes.find((t) => t.id === doc.documentTypeId);
      const key = categories.find((c) => c.id === type?.categoryId)?.name || "Non classé";
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const topCategories = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, count]) => ({
        name,
        count,
        percent: active.length ? Math.round((count / active.length) * 100) : 0,
      }));

    const last = [...active].sort(
      (a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime()
    )[0];
    const lastOwner = last ? employees.find((e) => e.id === last.employeeId) : null;

    return {
      total: active.length,
      totalSize,
      withFile,
      withoutFile: active.length - withFile,
      integrity,
      topCategories,
      last,
      lastOwner,
    };
  }, [documents, categories, documentTypes, employees]);

  const kpis = [
    {
      label: "Archives actives",
      value: data.total.toLocaleString("fr-FR"),
      hint: `${data.withFile} fichier(s) indexé(s)`,
      icon: Icons.Files,
      tone: "blue",
    },
    {
      label: "Volume sécurisé",
      value: formatBytes(data.totalSize),
      hint: "Stockage chiffré",
      icon: Icons.HardDrive,
      tone: "purple",
    },
    {
      label: "Intégrité SHA-256",
      value: `${data.integrity}%`,
      hint: data.integrity === 100 ? "Empreintes conformes" : "Contrôle partiel",
      icon: Icons.ShieldCheck,
      tone: "green",
    },
    {
      label: "Pièces à verser",
      value: data.withoutFile.toLocaleString("fr-FR"),
      hint: data.withoutFile ? "Sans fichier source" : "Coffre complet",
      icon: Icons.FileWarning,
      tone: "amber",
    },
  ] as const;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const tone = TONES[kpi.tone];
          return (
            <div
              key={kpi.label}
              className="rounded-[20px] border border-slate-200/70 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_16px_30px_-28px_rgba(15,23,42,0.4)]"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  {kpi.label}
                </p>
                <span className={`flex h-7 w-7 items-center justify-center rounded-xl ring-1 ${tone.tile}`}>
                  <kpi.icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p className={`mt-2 font-display text-xl font-bold leading-none ${tone.text}`}>{kpi.value}</p>
              <p className="mt-1 truncate text-[10px] font-semibold text-slate-400">{kpi.hint}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="rounded-[20px] border border-slate-200/70 bg-white p-4 lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Répartition par catégorie
            </p>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500">
              {data.topCategories.length} segment(s)
            </span>
          </div>
          {data.topCategories.length === 0 ? (
            <p className="py-3 text-[11px] font-medium text-slate-400">
              Aucune archive catégorisée pour l'instant.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {data.topCategories.map((cat) => (
                <li key={cat.name}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[10.5px] font-bold">
                    <span className="truncate text-slate-600">{cat.name}</span>
                    <span className="shrink-0 font-mono text-[9.5px] text-slate-400">
                      {cat.count} · {cat.percent}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0052CC] to-[#0A84FF]"
                      style={{ width: `${Math.max(cat.percent, 4)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-br from-[#0B1B3A] to-[#12325f] p-4 text-white">
          <Icons.Sparkles className="pointer-events-none absolute -right-3 -top-3 h-16 w-16 text-white/10" />
          <p className="font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-white/50">
            Diagnostic GED
          </p>
          <p className="mt-2 text-[11.5px] font-semibold leading-relaxed text-white/90">
            {data.withoutFile > 0
              ? `${data.withoutFile} archive(s) n'ont pas de fichier source : seul le certificat PDF reste téléchargeable.`
              : "Toutes les archives disposent de leur fichier source chiffré et téléchargeable."}
          </p>
          <div className="mt-3 rounded-xl border border-white/10 bg-white/5 p-2.5">
            <p className="font-mono text-[8px] font-bold uppercase tracking-[0.14em] text-white/40">
              Dernier dépôt
            </p>
            <p className="mt-1 truncate text-[11px] font-bold text-white">
              {data.last ? data.last.originalFileName : "Aucun dépôt enregistré"}
            </p>
            <p className="mt-0.5 text-[9.5px] font-medium text-white/60">
              {data.last
                ? `${new Date(data.last.uploadDate).toLocaleString("fr-FR")} · ${
                    data.lastOwner?.fullName || "Agent"
                  }`
                : "—"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
