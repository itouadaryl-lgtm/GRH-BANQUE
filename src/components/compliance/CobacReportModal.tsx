/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { apiGet } from "../../services/api.client";
import ComplianceModal from "./ComplianceModal";

type CheckStatus = "PASS" | "WARN" | "FAIL";

interface CobacCheck {
  code: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

interface CobacAgency {
  id: string;
  code: string;
  name: string;
  city: string;
  isActive: boolean;
  employees: number;
  documents: number;
  coldArchived: number;
  indexedEmployees: number;
  score: number;
}

interface CobacReport {
  generatedAt: string;
  generatedBy: string;
  scopeLabel: string;
  globalScore: number;
  indicators: {
    documents: { total: number; cold: number; trash: number; withChecksum: number };
    employees: { total: number; active: number; indexed: number };
    agencies: { total: number; active: number };
    retentionDays: number;
  };
  checks: CobacCheck[];
  agencies: CobacAgency[];
}

const STATUS_STYLE: Record<CheckStatus, { label: string; pill: string; dot: string }> = {
  PASS: { label: "Conforme", pill: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  WARN: { label: "À surveiller", pill: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  FAIL: { label: "Non conforme", pill: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-500" },
};

function scoreColor(score: number): string {
  if (score >= 80) return "#00C853";
  if (score >= 50) return "#F59E0B";
  return "#EF4444";
}

interface CobacReportModalProps {
  open: boolean;
  onClose: () => void;
}

export default function CobacReportModal({ open, onClose }: CobacReportModalProps) {
  const [report, setReport] = useState<CobacReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await apiGet<CobacReport>("/api/compliance/cobac-report"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Rapport indisponible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  const downloadPdf = () => {
    if (!report) return;
    try {
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const generated = new Date(report.generatedAt).toLocaleString("fr-FR");

      doc.setFillColor(11, 30, 63);
      doc.rect(0, 0, 210, 34, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.text("AFG BANK GABON — Rapport de conformité COBAC", 14, 15);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.text(`Périmètre : ${report.scopeLabel}`, 14, 22);
      doc.text(`Émis le ${generated} par ${report.generatedBy}`, 14, 27);

      doc.setTextColor(15, 23, 42);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(26);
      doc.text(`${report.globalScore}%`, 14, 48);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text("Score global de conformité", 14, 54);
      doc.text(
        `Documents actifs : ${report.indicators.documents.total} — Archivés à froid : ${report.indicators.documents.cold} — Corbeille : ${report.indicators.documents.trash}`,
        60,
        48
      );
      doc.text(
        `Collaborateurs actifs : ${report.indicators.employees.active} — Agences : ${report.indicators.agencies.active} — Rétention : ${report.indicators.retentionDays} jours`,
        60,
        53
      );

      autoTable(doc, {
        startY: 62,
        head: [["Contrôle", "Statut", "Constat"]],
        body: report.checks.map((check) => [
          check.label,
          STATUS_STYLE[check.status].label,
          check.detail,
        ]),
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [0, 82, 204], textColor: 255, fontStyle: "bold" },
        columnStyles: { 0: { cellWidth: 48 }, 1: { cellWidth: 26 } },
        theme: "grid",
      });

      autoTable(doc, {
        startY: (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
          ?.finalY
          ? (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8
          : 120,
        head: [["Code", "Agence", "Ville", "Agents", "Pièces", "Archivé froid", "Score"]],
        body: report.agencies.map((agency) => [
          agency.code,
          agency.name,
          agency.city,
          String(agency.employees),
          String(agency.documents),
          String(agency.coldArchived),
          `${agency.score}%`,
        ]),
        styles: { fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [11, 30, 63], textColor: 255, fontStyle: "bold" },
        theme: "grid",
      });

      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        "Document confidentiel — AFG Bank Gabon S.A. | Conformité COBAC/BEAC | Généré par la console Cabinet DG.",
        14,
        288
      );
      doc.save(`Rapport-Conformite-COBAC-${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success("Rapport de conformité COBAC téléchargé.");
    } catch {
      toast.error("Impossible de générer le rapport PDF.");
    }
  };

  return (
    <ComplianceModal
      open={open}
      onClose={onClose}
      eyebrow="Conformité réglementaire"
      title="Rapport de conformité COBAC"
      subtitle="Contrôles calculés en temps réel sur les données du périmètre."
      icon={<Icons.FileSpreadsheet className="w-5 h-5" />}
      actions={
        <>
          <button
            onClick={downloadPdf}
            disabled={!report || loading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white text-[#0052CC] text-[11px] font-bold hover:bg-blue-50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Icons.Download className="w-3.5 h-3.5" />
            Télécharger le PDF
          </button>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-[11px] font-bold hover:bg-white/20 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Icons.RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
        </>
      }
    >
      {loading && !report && (
        <div className="p-10 flex flex-col items-center gap-3 text-slate-500">
          <Icons.Loader2 className="w-7 h-7 text-[#0052CC] animate-spin" />
          <p className="text-xs font-semibold">Consolidation des contrôles COBAC…</p>
        </div>
      )}

      {error && !loading && (
        <div className="p-6">
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700">
            {error}
          </div>
        </div>
      )}

      {report && (
        <div className="p-4 sm:p-6 space-y-5">
          <div className="bg-white border border-slate-100 rounded-3xl p-5 flex flex-col sm:flex-row items-center gap-5 shadow-sm">
            <div
              className="relative w-24 h-24 rounded-full shrink-0 flex items-center justify-center"
              style={{
                background: `conic-gradient(${scoreColor(report.globalScore)} ${report.globalScore}%, #E2E8F0 ${report.globalScore}% 100%)`,
              }}
            >
              <div className="absolute inset-[9px] bg-white rounded-full flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold text-slate-800 leading-none">
                  {report.globalScore}%
                </span>
                <span className="text-[8px] font-mono uppercase tracking-wider text-slate-400 mt-1">
                  Score
                </span>
              </div>
            </div>
            <div className="min-w-0 text-center sm:text-left">
              <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-[#0052CC]">
                {report.scopeLabel}
              </span>
              <h3 className="text-sm font-bold text-slate-800 mt-1">
                {report.checks.filter((c) => c.status === "PASS").length} contrôles conformes sur{" "}
                {report.checks.length}
              </h3>
              <p className="text-[11px] text-slate-500 mt-1">
                Généré le {new Date(report.generatedAt).toLocaleString("fr-FR")} par{" "}
                {report.generatedBy}.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Pièces actives", value: report.indicators.documents.total, icon: Icons.Files },
              { label: "Archivées à froid", value: report.indicators.documents.cold, icon: Icons.PackageOpen },
              { label: "Collaborateurs actifs", value: report.indicators.employees.active, icon: Icons.Users },
              { label: "Agences actives", value: report.indicators.agencies.active, icon: Icons.Building2 },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400">
                    {item.label}
                  </span>
                  <item.icon className="w-4 h-4 text-[#0052CC]" />
                </div>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{item.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h4 className="text-xs font-bold text-slate-800">Contrôles réglementaires</h4>
            </div>
            <ul className="divide-y divide-slate-50">
              {report.checks.map((check) => {
                const style = STATUS_STYLE[check.status];
                return (
                  <li key={check.code} className="px-5 py-3.5 flex items-start gap-3">
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${style.dot}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-slate-800">{check.label}</span>
                        <span className={`text-[8.5px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${style.pill}`}>
                          {style.label}
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 mt-1 leading-relaxed">{check.detail}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 border-b border-slate-100">
              <h4 className="text-xs font-bold text-slate-800">Détail par agence</h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[10.5px]">
                <thead className="bg-slate-50 text-slate-400 font-mono uppercase text-[8.5px] tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Agence</th>
                    <th className="px-3 py-2.5 text-center">Agents</th>
                    <th className="px-3 py-2.5 text-center">Pièces</th>
                    <th className="px-3 py-2.5 text-center">Froid</th>
                    <th className="px-4 py-2.5 text-right">Indexation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {report.agencies.map((agency) => (
                    <tr key={agency.id} className="text-slate-600">
                      <td className="px-4 py-2.5">
                        <span className="font-bold text-slate-800 block truncate max-w-[190px]">
                          {agency.name}
                        </span>
                        <span className="text-[9px] font-mono text-slate-400">
                          {agency.code} · {agency.city}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-center font-semibold">{agency.employees}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{agency.documents}</td>
                      <td className="px-3 py-2.5 text-center font-semibold">{agency.coldArchived}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className="font-bold"
                          style={{ color: scoreColor(agency.score) }}
                        >
                          {agency.score}%
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!report.agencies.length && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-400 font-semibold">
                        Aucune agence dans le périmètre.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </ComplianceModal>
  );
}
