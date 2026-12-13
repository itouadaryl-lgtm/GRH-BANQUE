/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { apiGet } from "../../services/api.client";
import ComplianceModal from "./ComplianceModal";

interface IdentityAgent {
  id: string;
  fullName: string;
  matricule: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  status: string;
  roleName: string;
  photoUrl: string | null;
  issues: string[];
  score: number;
}

interface IdentityGroup {
  id: string;
  code: string;
  name: string;
  city: string;
  agents: IdentityAgent[];
  compliant: number;
  flagged: number;
}

interface IdentityAudit {
  generatedAt: string;
  groups: IdentityGroup[];
  totals: { agents: number; compliant: number; flagged: number };
}

interface IdentityAuditModalProps {
  open: boolean;
  onClose: () => void;
}

function scoreTone(score: number) {
  if (score === 100) return "text-emerald-600";
  if (score >= 60) return "text-amber-600";
  return "text-red-600";
}

export default function IdentityAuditModal({ open, onClose }: IdentityAuditModalProps) {
  const [audit, setAudit] = useState<IdentityAudit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [anomaliesOnly, setAnomaliesOnly] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiGet<IdentityAudit>("/api/compliance/identity-audit")
      .then((data) => {
        if (!cancelled) setAudit(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Audit indisponible.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  return (
    <ComplianceModal
      open={open}
      onClose={onClose}
      eyebrow="Sécurité & habilitations"
      title="Vérification d'identités de l'agence"
      subtitle="Contrôle de complétude des dossiers agents sur les données réelles."
      icon={<Icons.UserCheck2 className="w-5 h-5" />}
      actions={
        <button
          onClick={() => setAnomaliesOnly((value) => !value)}
          className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
            anomaliesOnly
              ? "bg-white text-[#0052CC] border-white"
              : "bg-white/10 text-white border-white/20 hover:bg-white/20"
          }`}
        >
          <Icons.ShieldAlert className="w-3.5 h-3.5" />
          Anomalies uniquement
        </button>
      }
    >
      <div className="p-4 sm:p-6 space-y-5">
        {loading && (
          <div className="bg-white border border-slate-100 rounded-3xl p-8 flex flex-col items-center gap-3 shadow-sm">
            <Icons.Loader2 className="w-6 h-6 text-[#0052CC] animate-spin" />
            <p className="text-xs font-semibold text-slate-500">Vérification des identités agents…</p>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-700">
            {error}
          </div>
        )}

        {audit && !loading && (
          <>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Agents audités", value: audit.totals.agents, tone: "text-slate-800" },
                { label: "Conformes", value: audit.totals.compliant, tone: "text-emerald-600" },
                { label: "Anomalies", value: audit.totals.flagged, tone: "text-red-600" },
              ].map((item) => (
                <div key={item.label} className="bg-white border border-slate-100 rounded-2xl p-4 shadow-sm">
                  <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400">
                    {item.label}
                  </span>
                  <p className={`text-xl font-extrabold mt-1 ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>

            {audit.groups.map((group) => {
              const agents = anomaliesOnly
                ? group.agents.filter((agent) => agent.issues.length > 0)
                : group.agents;
              return (
                <div
                  key={group.id}
                  className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-sm"
                >
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-slate-800 truncate">{group.name}</h4>
                      <p className="text-[9px] font-mono text-slate-400 uppercase tracking-wider">
                        {group.code} · {group.city}
                      </p>
                    </div>
                    <span
                      className={`text-[9px] font-mono font-bold px-2 py-1 rounded-full border shrink-0 ${
                        group.flagged
                          ? "bg-amber-50 text-amber-700 border-amber-200"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                      }`}
                    >
                      {group.compliant}/{group.agents.length} conformes
                    </span>
                  </div>

                  {agents.length ? (
                    <ul className="divide-y divide-slate-50">
                      {agents.map((agent) => (
                        <li key={agent.id} className="px-5 py-3 flex items-start gap-3">
                          {agent.photoUrl ? (
                            <img
                              src={agent.photoUrl}
                              alt={agent.fullName}
                              className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold text-slate-500 shrink-0">
                              {agent.fullName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-[11px] font-bold text-slate-800">
                                {agent.fullName || "Agent sans nom"}
                              </span>
                              <span className="text-[8.5px] font-mono text-slate-400">
                                {agent.matricule}
                              </span>
                              <span className="text-[8px] font-mono font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                                {agent.roleName}
                              </span>
                              <span
                                className={`text-[8.5px] font-mono font-bold ${scoreTone(agent.score)}`}
                              >
                                {agent.score}%
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                              {agent.position} · {agent.department}
                            </p>
                            {agent.issues.length ? (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {agent.issues.map((issue) => (
                                  <span
                                    key={issue}
                                    className="text-[8.5px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-100"
                                  >
                                    {issue}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-emerald-600 mt-1.5">
                                <Icons.CheckCircle2 className="w-3 h-3" />
                                Identité complète et vérifiée
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="px-5 py-6 text-center text-[11px] font-semibold text-slate-400">
                      Aucun agent à afficher pour cette agence.
                    </p>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>
    </ComplianceModal>
  );
}
