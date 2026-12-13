/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { createPortal } from "react-dom";
import * as Icons from "lucide-react";

interface ComplianceModalProps {
  open: boolean;
  onClose: () => void;
  eyebrow: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

/** Coque commune des fenêtres d'actions de conformité du Cabinet DG. */
export default function ComplianceModal({
  open,
  onClose,
  eyebrow,
  title,
  subtitle,
  icon,
  actions,
  children,
}: ComplianceModalProps) {
  if (!open) return null;

  // Portal : évite que les animations (transform) des parents capturent le positionnement fixe.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-6">
      <div className="w-full sm:max-w-3xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-white/40 flex flex-col overflow-hidden animate-slide-up">
        <div className="relative shrink-0 bg-gradient-to-r from-[#0B1E3F] to-[#0052CC] px-5 sm:px-6 py-5 text-white">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.14),transparent_60%)] pointer-events-none" />
          <div className="relative flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
                {icon}
              </div>
              <div className="min-w-0">
                <p className="text-[9px] font-mono font-bold uppercase tracking-[0.18em] text-white/60">
                  {eyebrow}
                </p>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight leading-tight break-words">
                  {title}
                </h2>
                {subtitle && (
                  <p className="text-[11px] text-white/70 mt-0.5 leading-snug">{subtitle}</p>
                )}
              </div>
            </div>
            <button
              onClick={onClose}
              className="shrink-0 p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Fermer"
            >
              <Icons.X className="w-5 h-5" />
            </button>
          </div>
          {actions && <div className="relative mt-4 flex flex-wrap gap-2">{actions}</div>}
        </div>
        <div className="flex-1 overflow-y-auto bg-[#F8FAFC]">{children}</div>
      </div>
    </div>,
    document.body
  );
}
