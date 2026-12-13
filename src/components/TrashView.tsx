/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React from "react";
import * as Icons from "lucide-react";
import RecordCard, { RecordGrid } from "./RecordCard";

interface TrashViewProps {
  deletedDocs: any[];
  employees: any[];
  onRestore: (id: string) => void;
  onPermanentDelete: (id: string) => void;
  onEmptyTrash: () => void;
}

export default function TrashView({ deletedDocs, employees, onRestore, onPermanentDelete, onEmptyTrash }: TrashViewProps) {
  return (
    <div className="space-y-6 animate-slide-up pb-12 font-sans text-xs font-semibold">
      
      {/* Title block */}
      <div className="pb-4 border-b border-slate-150 flex justify-between items-end">
        <div>
          <p className="text-[#0052CC] text-xs font-mono uppercase tracking-widest mb-1 font-bold">Espace de Sécurité</p>
          <h1 className="text-3xl font-light tracking-tight text-slate-900">Corbeille de Rétention <span className="text-slate-300">/</span> <span className="italic font-serif text-[#0052CC] font-bold">Trash</span></h1>
        </div>
        {deletedDocs.length > 0 && (
          <button
            onClick={onEmptyTrash}
            className="flex items-center gap-1.5 px-5 py-3 bg-red-50 hover:bg-[#FF3B30] text-[#FF3B30] hover:text-white text-xs font-bold rounded-full border border-red-200/55 transition-all cursor-pointer"
          >
            <Icons.Trash2 className="w-3.5 h-3.5" />
            Vider la corbeille
          </button>
        )}
      </div>

      {/* Rétention Policy Alert */}
      <div className="bg-amber-50 text-amber-800 border border-amber-200/60 rounded-3xl p-5 flex gap-4 text-xs leading-relaxed font-semibold">
        <Icons.AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <span className="font-extrabold block text-amber-900 mb-1">Politique de Rétention Active</span>
          La politique nationale de conformité pour les archives d'AFG BANK impose un délai de rétention de **30 jours**. Tout fichier logé dans la corbeille sera automatiquement purgé du serveur d'archivage physique au-delà de cette durée.
        </div>
      </div>

      {/* Corbeille — cartes premium */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-black text-slate-800">{deletedDocs.length} documents en cours de rétention</span>
        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-400">Purge planifiée à minuit</span>
      </div>

      <RecordGrid
        isEmpty={deletedDocs.length === 0}
        emptyIcon={Icons.Briefcase}
        emptyTitle="Aucun document en rétention. La corbeille est propre."
        emptyHint="Les archives supprimées apparaîtront ici pendant 30 jours."
      >
        {deletedDocs.map((doc) => {
          const deletedAt = doc.deletedAt ? new Date(doc.deletedAt) : null;
          const daysLeft = deletedAt
            ? Math.max(0, 30 - Math.floor((Date.now() - deletedAt.getTime()) / 86_400_000))
            : 30;
          const deletedBy =
            employees.find((e) => e.id === doc.deletedByUserId)?.fullName || "Administrateur";

          return (
            <RecordCard
              key={doc.id}
              eyebrow="Archive en rétention"
              title={doc.originalFileName}
              subtitle={doc.description || "Aucune note d'archivage"}
              icon={Icons.FileText}
              accent="rose"
              badges={[{ label: `${daysLeft} j restants`, tone: daysLeft <= 7 ? "rose" : "amber" }]}
              meta={[
                { icon: Icons.UserRound, label: "Supprimé par", value: deletedBy },
                {
                  icon: Icons.CalendarDays,
                  label: "Date de suppression",
                  value: deletedAt
                    ? `${deletedAt.toLocaleDateString("fr-FR")} ${deletedAt.toTimeString().substr(0, 5)}`
                    : "—",
                  mono: true,
                },
                { icon: Icons.Hash, label: "ID Archive", value: doc.id, mono: true },
                { icon: Icons.Clock, label: "Rétention", value: "30 jours", mono: true },
              ]}
              actions={[
                {
                  key: "restore",
                  label: "Restaurer",
                  icon: Icons.RotateCcw,
                  onClick: () => onRestore(doc.id),
                  tone: "success",
                },
                {
                  key: "purge",
                  label: "Définitif",
                  icon: Icons.Trash2,
                  onClick: () => {
                    if (
                      confirm(
                        `Action irréversible : voulez-vous supprimer définitivement "${doc.originalFileName}" des disques d'archivage d'AFG BANK ?`
                      )
                    ) {
                      onPermanentDelete(doc.id);
                    }
                  },
                  tone: "danger",
                },
              ]}
            />
          );
        })}
      </RecordGrid>
    </div>
  );
}
