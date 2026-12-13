/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiMutate } from "../../services/api.client";
import ComplianceModal from "./ComplianceModal";

interface ColdArchivePreview {
  years: number;
  totalActive: number;
  eligibleCount: number;
  coldCount: number;
  lastArchivedAt: string | null;
  eligible: {
    id: string;
    fileName: string;
    uploadDate: string | null;
    ageYears: number | null;
  }[];
}

interface ColdArchiveModalProps {
  open: boolean;
  onClose: () => void;
  onArchived?: () => void;
}

const YEAR_OPTIONS = [3, 5, 10];

export default function ColdArchiveModal({ open, onClose, onArchived }: ColdArchiveModalProps) {
  const [years, setYears] = useState(5);
  const [preview, setPreview] = useState<ColdArchivePreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ archivedCount: number; years: number } | null>(null);

  const load = useCallback(async (targetYears: number) => {
    setLoading(true);
    setError(null);
    try {
      setPreview(
        await apiGet<ColdArchivePreview>(`/api/compliance/cold-archive/preview?years=${targetYears}`)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Aperçu indisponible.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setResult(null);
      setConfirming(false);
      void load(years);
    }
  }, [open, years, load]);

  const runArchive = async () => {
    if (!preview?.eligibleCount) return;
    setConfirming(false);
    setRunning(true);
    setError(null);
    try {
      const response = await apiMutate<{ archivedCount: number; years: number }>(
        "/api/compliance/cold-archive",
        "POST",
        { years }
      );
      if (!response.success || !response.data) {
        throw new Error(response.message || "Archivage impossible.");
      }
      setResult(response.data);
      toast.success(response.message || "Archivage à froid terminé.");
      await load(years);
      onArchived?.();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Archivage impossible.";
      setError(message);
      toast.error(message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <ComplianceModal
      open={open}
      onClose={onClose}
      eyebrow="Cycle de vie documentaire"
      title="Archivage à froid global"
      subtitle="Bascule en stockage froid les pièces inactives dépassant la durée réglementaire."
      icon={<Icons.PackageOpen className="w-5 h-5" />}
      actions={
        <button
          onClick={() => setConfirming(true)}
          disabled={!preview?.eligibleCount || running || loading}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white text-violet-700 text-[11px] font-bold hover:bg-violet-50 disabled:opacity-50 transition-colors cursor-pointer"
        >
          {running ? (
            <Icons.Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Icons.Snowflake className="w-3.5 h-3.5" />
          )}
          Lancer l'archivage
        </button>
      }
    >
      <div className="p-4 sm:p-6 space-y-5">
        <div className="bg-white border border-slate-100 rounded-3xl p-5 shadow-sm space-y-3">
          <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
            Seuil d'ancienneté
          </p>
          <div className="flex flex-wrap gap-2">
            {YEAR_OPTIONS.map((option) => (
              <button
                key={option}
                onClick={() => setYears(option)}
                className={`px-4 py-2 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                  years === option
                    ? "bg-violet-600 text-white border-violet-600 shadow-sm"
                    : "bg-white text-slate-600 border-slate-200 hover:border-violet-300"
                }`}
              >
                Plus de {option} ans
              </button>
            ))}
          </div>
          <p className="text-[10.5px] text-slate-500 leading-relaxed">
            Seules les pièces actives, non supprimées et jamais archivées à froid sont concernées.
            L'opération est journalisée dans le registre d'audit.
          </p>
        </div>

        {confirming && preview?.eligibleCount ? (
          <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-violet-800">
                Confirmer l'archivage à froid de {preview.eligibleCount} pièce(s) ?
              </p>
              <p className="text-[10.5px] text-violet-700 mt-0.5 leading-snug">
                Seuil : plus de {years} ans. Les pièces restent consultables mais basculent en
                stockage froid et l'opération est journalisée.
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => setConfirming(false)}
                className="px-3 py-2 rounded-xl bg-white border border-violet-200 text-violet-700 text-[11px] font-bold hover:bg-violet-100 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={() => void runArchive()}
                className="px-3 py-2 rounded-xl bg-violet-600 text-white text-[11px] font-bold hover:bg-violet-700 transition-colors cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        ) : null}

        {loading && (
          <div className="bg-white border border-slate-100 rounded-3xl p-8 flex flex-col items-center gap-3 shadow-sm">
            <Icons.Loader2 className="w-6 h-6 text-violet-500 animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Analyse des pièces éligibles…</p>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
            <Icons.CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-emerald-800">
                {result.archivedCount} pièce(s) archivée(s) à froid
              </p>
              <p className="text-[10.5px] text-emerald-700 mt-0.5">
                Seuil appliqué : plus de {result.years} ans. L'action figure dans le journal
                d'activités.
              </p>
            </div>
          </div>
        )}

        {preview && !loading && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: "Pièces actives", value: preview.totalActive, tone: "text-slate-800" },
                { label: "Éligibles", value: preview.eligibleCount, tone: "text-violet-600" },
                { label: "Déjà à froid", value: preview.coldCount, tone: "text-sky-600" },
              ].map((item) => (
                <div key={item.label} className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm">
                  <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400">
                    {item.label}
                  </span>
                  <p className={`text-xl font-extrabold mt-1 ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800">Pièces éligibles</h4>
                {preview.lastArchivedAt && (
                  <span className="text-[9px] font-mono text-slate-400">
                    Dernier archivage : {new Date(preview.lastArchivedAt).toLocaleDateString("fr-FR")}
                  </span>
                )}
              </div>
              {preview.eligible.length ? (
                <ul className="divide-y divide-slate-50">
                  {preview.eligible.map((doc) => (
                    <li key={doc.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex items-center gap-2.5">
                        <Icons.FileText className="w-4 h-4 text-slate-300 shrink-0" />
                        <span className="text-[11px] font-semibold text-slate-700 truncate">
                          {doc.fileName}
                        </span>
                      </div>
                      <span className="text-[9px] font-mono text-slate-400 shrink-0">
                        {doc.ageYears != null ? `${doc.ageYears} ans` : "—"}
                        {doc.uploadDate
                          ? ` · ${new Date(doc.uploadDate).toLocaleDateString("fr-FR")}`
                          : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-5 py-8 text-center">
                  <Icons.PackageCheck className="w-8 h-8 text-slate-200 mx-auto" />
                  <p className="text-[11px] font-semibold text-slate-500 mt-2">
                    Aucune pièce de plus de {years} ans à archiver.
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Toutes les pièces du périmètre sont sous le seuil réglementaire.
                  </p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </ComplianceModal>
  );
}
