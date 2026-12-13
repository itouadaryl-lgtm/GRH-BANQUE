/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";

interface AnalyticsViewProps {
  documents: any[];
  employees: any[];
  accessRequests: any[];
}

const MAX_STORAGE_MB = 10 * 1024;

export default function AnalyticsView({ documents, employees, accessRequests }: AnalyticsViewProps) {
  const activeDocuments = documents.filter((doc) => !doc.isDeleted);

  const usedMb =
    activeDocuments.reduce((total, doc) => total + (Number(doc.fileSize) || 0), 0) / (1024 * 1024);

  const pendingAccessRequests = accessRequests.filter(
    (request) => String(request.status).toUpperCase() === "PENDING"
  ).length;

  const activeEmployees = employees.filter(
    (employee) => String(employee.status).toUpperCase() === "ACTIVE"
  ).length;

  // Croissance mensuelle réelle sur les 6 derniers mois.
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    return {
      key: `${date.getFullYear()}-${date.getMonth()}`,
      label: date.toLocaleDateString("fr-FR", { month: "short" }),
      count: 0,
    };
  });
  for (const doc of activeDocuments) {
    const created = new Date(String(doc.uploadDate ?? doc.createdAt ?? ""));
    if (Number.isNaN(created.getTime())) continue;
    const bucket = months.find(
      (month) => month.key === `${created.getFullYear()}-${created.getMonth()}`
    );
    if (bucket) bucket.count += 1;
  }
  const peak = Math.max(1, ...months.map((month) => month.count));

  const cards = [
    {
      label: "Documents indexés",
      value: String(activeDocuments.length),
      hint: "Pièces actives conservées dans la GED d'AFG Bank.",
      color: "text-slate-800",
    },
    {
      label: "Espace chiffré consommé",
      value: `${usedMb.toFixed(1)} MB`,
      hint: `Sur un quota de ${MAX_STORAGE_MB / 1024} GB sécurisés.`,
      color: "text-[#0A84FF]",
    },
    {
      label: "Demandes d'accès en attente",
      value: String(pendingAccessRequests),
      hint: `${activeEmployees} collaborateur(s) actif(s) sur la plateforme.`,
      color: "text-[#00C853]",
    },
  ];

  return (
    <div className="space-y-6 animate-slide-up pb-12 text-xs font-semibold">
      <div className="pb-4 border-b border-slate-150">
        <p className="text-[#0052CC] text-xs font-mono uppercase tracking-widest mb-1 font-bold">
          Cabinet de Pilotage
        </p>
        <h1 className="text-3xl font-light tracking-tight text-slate-900">
          Statistiques & Diagnostics <span className="text-slate-300">/</span>{" "}
          <span className="italic font-serif text-[#0052CC] font-bold">Analytics</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Analyse volumétrique réelle des archives et du réseau d'AFG Bank Gabon.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {cards.map((card) => (
          <div key={card.label} className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
            <span className="text-[10px] text-slate-400 font-mono uppercase tracking-wider block font-bold mb-1">
              {card.label}
            </span>
            <h3 className={`text-2xl font-bold font-sans ${card.color}`}>{card.value}</h3>
            <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">{card.hint}</p>
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-100 rounded-3xl p-6 shadow-sm">
        <h4 className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold mb-4">
          Croissance mensuelle d'archivage
        </h4>
        <div className="h-44 flex items-end gap-3 pt-6 border-b border-slate-100">
          {months.map((month, index) => (
            <div key={month.key} className="flex-1 flex flex-col items-center justify-end h-full">
              <span className="text-[10px] font-mono font-bold text-slate-500 mb-1">
                {month.count}
              </span>
              <div
                className={`w-full rounded-t-lg transition-colors ${
                  index === months.length - 1 ? "bg-[#0052CC]" : "bg-slate-150 hover:bg-[#0052CC]"
                }`}
                style={{ height: `${Math.max(4, (month.count / peak) * 100)}%` }}
                title={`${month.count} document(s)`}
              />
              <span className="text-[10px] font-mono mt-2 text-slate-400 font-bold">
                {month.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
