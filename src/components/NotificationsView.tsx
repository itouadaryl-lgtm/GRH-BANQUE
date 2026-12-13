/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { getAuthHeaders } from "../services/api.client";

interface Notification {
  id: string;
  title: string;
  message: string;
  status: string;
  type?: string;
  createdAt: string;
}

export default function NotificationsView() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = async () => {
    try {
      const res = await fetch("/api/notifications", { headers: getAuthHeaders() });
      const json = await res.json();
      if (json.success) setNotifications(json.data);
    } catch {
      /* silencieux */
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const markRead = async (id: string) => {
    await fetch(`/api/notifications/${id}/read`, {
      method: "PUT",
      headers: getAuthHeaders(),
    });
    void load();
  };

  const remove = async (id: string) => {
    await fetch(`/api/notifications/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    void load();
  };

  return (
    <div className="space-y-6 animate-slide-up pb-12 text-xs font-semibold">
      <div className="pb-4 border-b border-slate-150">
        <p className="text-[#0052CC] text-xs font-mono uppercase tracking-widest mb-1 font-bold">Sécurité Système</p>
        <h1 className="text-3xl font-light tracking-tight text-slate-900">
          Alertes & Notifications <span className="text-slate-300">/</span>{" "}
          <span className="italic font-serif text-[#0052CC] font-bold">Alertes</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Flux des alertes liées à vos demandes, congés et accréditations.
        </p>
      </div>

      {isLoading ? (
        <p className="text-slate-400 font-mono">Chargement des alertes…</p>
      ) : notifications.length === 0 ? (
        <div className="bg-white border border-slate-100 p-8 rounded-3xl shadow-sm text-center text-slate-400">
          Aucune notification pour le moment.
        </div>
      ) : (
        <div className="space-y-4">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`bg-white border p-5 rounded-3xl shadow-sm flex items-start gap-4 ${
                n.status === "UNREAD" ? "border-[#0052CC]/30" : "border-slate-100"
              }`}
            >
              <div className="p-2.5 bg-[#0052CC]/10 text-[#0052CC] rounded-xl border border-[#0052CC]/15 shrink-0">
                <Icons.Bell className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h4 className="text-sm font-bold text-slate-800">{n.title}</h4>
                <span className="text-[9.5px] font-mono text-slate-400">
                  {new Date(n.createdAt).toLocaleString("fr-FR")}
                </span>
                <p className="text-slate-500 text-xs leading-relaxed mt-1.5 font-normal">{n.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {n.status === "UNREAD" && (
                  <button
                    onClick={() => void markRead(n.id)}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold"
                  >
                    Marquer lu
                  </button>
                )}
                <button
                  onClick={() => void remove(n.id)}
                  className="p-2 rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-500"
                  title="Supprimer"
                >
                  <Icons.Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
