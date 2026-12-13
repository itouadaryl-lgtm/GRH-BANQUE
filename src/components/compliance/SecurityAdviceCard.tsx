/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";
import { apiGet, apiMutate } from "../../services/api.client";

interface SecurityStatus {
  lastLdapPurgeAt: string | null;
}

/** Conseil sécurité du Cabinet DG — purge du cache LDAP journalisée. */
export default function SecurityAdviceCard() {
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [purging, setPurging] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    apiGet<SecurityStatus>("/api/compliance/security-status")
      .then(setStatus)
      .catch(() => undefined);
  }, []);

  const purgeCache = async () => {
    setConfirming(false);
    setPurging(true);
    try {
      const response = await apiMutate<{ purgedAt: string; agencyName: string }>(
        "/api/compliance/ldap-purge",
        "POST"
      );
      if (!response.success || !response.data) {
        throw new Error(response.message || "Purge impossible.");
      }
      setStatus({ lastLdapPurgeAt: response.data.purgedAt });
      toast.success(`Cache LDAP purgé — ${response.data.agencyName}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Purge impossible.");
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="bg-[#0052CC]/5 p-3.5 rounded-2xl border border-[#0052CC]/10 mt-4">
      <div className="flex items-start gap-2">
        <Icons.ShieldCheck className="w-3.5 h-3.5 text-[#0052CC] shrink-0 mt-0.5" />
        <div className="min-w-0">
          <span className="text-[8.5px] font-mono font-bold text-[#0052CC] uppercase tracking-wider block">
            CONSEIL SÉCURITÉ
          </span>
          <p className="text-[10px] text-slate-550 leading-relaxed mt-0.5 font-semibold">
            Veuillez purger le cache de connexions LDAP à l'agence des mines chaque fin de
            semaine.
          </p>
          <p className="text-[9px] font-mono text-slate-400 mt-1.5">
            {status?.lastLdapPurgeAt
              ? `Dernière purge : ${new Date(status.lastLdapPurgeAt).toLocaleString("fr-FR")}`
              : "Aucune purge enregistrée"}
          </p>
          {confirming ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[9px] font-semibold text-slate-500">Confirmer la purge ?</span>
              <button
                onClick={() => setConfirming(false)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 text-[9.5px] font-bold hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={() => void purgeCache()}
                disabled={purging}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0052CC] text-white text-[9.5px] font-bold hover:bg-[#0A84FF] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {purging ? (
                  <Icons.Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Icons.Eraser className="w-3 h-3" />
                )}
                Confirmer
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirming(true)}
              disabled={purging}
              className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#0052CC]/20 text-[#0052CC] text-[9.5px] font-bold hover:bg-[#0052CC] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
            >
              {purging ? (
                <Icons.Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Icons.Eraser className="w-3 h-3" />
              )}
              Purger le cache LDAP
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
