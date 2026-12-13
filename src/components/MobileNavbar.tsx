/**
 * MobileNavbar.tsx — Tiroir de navigation mobile ARHI.
 */
import React from "react";
import * as Icons from "lucide-react";
import { permissionsService } from "../services/permissions.service";

interface MobileNavbarProps {
  isOpen: boolean;
  onClose: () => void;
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentUser: any;
  pendingRequestsCount: number;
  onLogout?: () => void;
}

export default function MobileNavbar({
  isOpen,
  onClose,
  currentTab,
  setCurrentTab,
  currentUser,
  pendingRequestsCount,
  onLogout,
}: MobileNavbarProps) {
  if (!isOpen) return null;

  const userRole = currentUser?.roleName || currentUser?.roleId || "CLIENT";
  const userPerms = currentUser?.permissions || [];

  const items = [
    { id: "dashboard", label: "Tableau de bord", icon: "LayoutDashboard" },
    { id: "chatbot", label: "Assistant ARHI", icon: "Sparkles", requiredPermission: "CHATBOT_ACCESS" },
    { id: "documents", label: "Documents", icon: "Files", requiredPermission: "DOCUMENT_READ" },
    { id: "folders", label: "Dossiers RH", icon: "FolderClosed", requiredPermission: "DOCUMENT_READ" },
    { id: "trash", label: "Corbeille", icon: "Trash2", requiredPermission: "DOCUMENT_DELETE" },
    { id: "employees", label: "Collaborateurs", icon: "Users", requiredPermission: "EMPLOYEE_READ" },
    { id: "professional-cards", label: "Cartes professionnelles", icon: "IdCard", requiredPermission: "CARD_GENERATE" },
    { id: "agencies", label: "Réseau d'agences", icon: "Building2", requiredPermission: "AGENCY_VIEW" },
    { id: "workflow", label: "Demandes d'accès", icon: "Route", requiredPermission: "CHATBOT_ACCESS", badge: pendingRequestsCount || undefined },
    { id: "activity-logs", label: "Journal d'audit", icon: "ScrollText", requiredPermission: "ROLE_ASSIGN" },
    { id: "roles", label: "Rôles", icon: "Shield", requiredPermission: "ROLE_ASSIGN" },
    { id: "parameters", label: "Paramètres", icon: "Settings2", requiredPermission: "ROLE_ASSIGN" },
  ];

  const filteredItems = items.filter((item) =>
    item.requiredPermission
      ? permissionsService.hasPermission(userRole, userPerms, item.requiredPermission)
      : true
  );

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0" style={{ background: "var(--scrim)" }} onClick={onClose} />

      <div
        className="anim-pop absolute inset-y-0 left-0 flex w-[282px] flex-col border-r hairline"
        style={{ background: "var(--bg-soft)" }}
      >
        <div className="flex items-center justify-between border-b px-4 py-4 hairline">
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg border"
              style={{ borderColor: "var(--gold-line)", background: "rgba(201,168,76,0.12)" }}
            >
              <span className="font-display text-[15px] leading-none text-[var(--gold)]">A</span>
            </span>
            <div>
              <p className="text-[11.5px] font-semibold tracking-[0.14em] ink">ARHI</p>
              <p className="faint text-[8.5px] tracking-[0.16em]">AFG BANK GABON</p>
            </div>
          </div>
          <button onClick={onClose} className="btn-icon" aria-label="Fermer le menu">
            <Icons.X className="h-4 w-4" />
          </button>
        </div>

        {currentUser && (
          <div className="border-b px-4 py-3 hairline">
            <p className="truncate text-[12px] font-medium ink">{currentUser.fullName}</p>
            <p className="mono faint text-[9px] tracking-wide">
              {userRole} · {currentUser.matricule ?? "—"}
            </p>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto scroll-thin px-2 py-2">
          {filteredItems.map((item) => {
            const Icon = (Icons as any)[item.icon] ?? Icons.Circle;
            const active = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setCurrentTab(item.id);
                  onClose();
                }}
                data-active={active}
                className="nav-item"
              >
                <Icon className="nav-icon h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && (
                  <span className="mono rounded-full bg-[var(--gold)] px-1.5 py-0.5 text-[9px] font-bold text-[#14100a]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {onLogout && (
          <div className="border-t p-3 hairline">
            <button
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="btn btn-soft w-full !text-[var(--danger)]"
            >
              <Icons.LogOut className="h-3.5 w-3.5" />
              Se déconnecter
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
