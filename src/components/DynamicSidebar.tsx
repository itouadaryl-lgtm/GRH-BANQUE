/**
 * DynamicSidebar.tsx — Navigation principale ARHI (marque, modules, compte).
 * Le catalogue est filtré dynamiquement par les habilitations du rôle connecté.
 */
import React, { useState } from "react";
import * as Icons from "lucide-react";
import { permissionsService } from "../services/permissions.service";

interface DynamicSidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentUser: any;
  pendingRequestsCount: number;
  onLoginClick?: () => void;
  onLogout: () => void;
}

interface SidebarItem {
  id: string;
  label: string;
  icon: keyof typeof Icons | string;
  requiredPermission?: string;
  badge?: string;
  glow?: boolean;
}

interface SidebarSection {
  title: string;
  items: SidebarItem[];
}

export default function DynamicSidebar({
  currentTab,
  setCurrentTab,
  currentUser,
  pendingRequestsCount,
  onLogout,
}: DynamicSidebarProps) {
  const [search, setSearch] = useState("");
  const [accountOpen, setAccountOpen] = useState(false);

  const userRole = currentUser?.roleName || currentUser?.roleId || "CLIENT";
  const userPerms = currentUser?.permissions || [];

  const sections: SidebarSection[] = [
    {
      title: "Pilotage",
      items: [
        { id: "dashboard", label: "Tableau de bord", icon: "LayoutDashboard" },
        { id: "chatbot", label: "Assistant ARHI", icon: "Sparkles", requiredPermission: "CHATBOT_ACCESS", glow: true },
        { id: "notifications", label: "Alertes", icon: "Bell", requiredPermission: "DOCUMENT_READ", badge: pendingRequestsCount ? String(pendingRequestsCount) : undefined },
      ],
    },
    {
      title: "Coffre-fort",
      items: [
        { id: "documents", label: "Documents", icon: "Files", requiredPermission: "DOCUMENT_READ" },
        { id: "folders", label: "Dossiers RH", icon: "FolderClosed", requiredPermission: "DOCUMENT_READ" },
        { id: "document-types", label: "Gabarits & types", icon: "FileCode2", requiredPermission: "ROLE_ASSIGN" },
        { id: "trash", label: "Corbeille", icon: "Trash2", requiredPermission: "DOCUMENT_DELETE" },
      ],
    },
    {
      title: "Ressources humaines",
      items: [
        { id: "employees", label: "Collaborateurs", icon: "Users", requiredPermission: "EMPLOYEE_READ" },
        { id: "professional-cards", label: "Cartes professionnelles", icon: "IdCard", requiredPermission: "CARD_GENERATE" },
        { id: "agencies", label: "Réseau d'agences", icon: "Building2", requiredPermission: "AGENCY_VIEW" },
      ],
    },
    {
      title: "Gouvernance",
      items: [
        { id: "workflow", label: "Demandes d'accès", icon: "Route", requiredPermission: "CHATBOT_ACCESS" },
        { id: "activity-logs", label: "Journal d'audit", icon: "ScrollText", requiredPermission: "ROLE_ASSIGN" },
        { id: "roles", label: "Rôles", icon: "Shield", requiredPermission: "ROLE_ASSIGN" },
        { id: "permissions", label: "Matrice d'habilitations", icon: "LockKeyhole", requiredPermission: "ROLE_ASSIGN" },
        { id: "analytics", label: "Analytics", icon: "BarChart3", requiredPermission: "DOCUMENT_READ" },
      ],
    },
    {
      title: "Système",
      items: [{ id: "parameters", label: "Paramètres", icon: "Settings2", requiredPermission: "ROLE_ASSIGN" }],
    },
  ];

  const filteredSections = sections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => {
        const matches =
          !search ||
          item.label.toLowerCase().includes(search.toLowerCase()) ||
          item.id.includes(search.toLowerCase());
        if (!matches) return false;
        if (item.requiredPermission) {
          return permissionsService.hasPermission(userRole, userPerms, item.requiredPermission);
        }
        return true;
      }),
    }))
    .filter((section) => section.items.length > 0);

  return (
    <aside
      className="relative flex h-full w-[252px] shrink-0 flex-col border-r hairline"
      style={{ background: "var(--bg-soft)" }}
    >
      {/* Marque */}
      <div className="px-4 pb-3 pt-5">
        <button
          onClick={() => setCurrentTab("dashboard")}
          className="flex w-full items-center gap-2.5 text-left"
        >
          <span
            className="relative flex h-9 w-9 items-center justify-center rounded-xl border"
            style={{
              borderColor: "var(--gold-line)",
              background: "linear-gradient(160deg, rgba(201,168,76,0.22), rgba(201,168,76,0.04))",
            }}
          >
            <span className="font-display text-[17px] leading-none text-[var(--gold)]">A</span>
            <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
          </span>
          <span className="min-w-0">
            <span className="block text-[13px] font-semibold tracking-[0.14em] ink">ARHI</span>
            <span className="faint block text-[9px] tracking-[0.16em]">AFG BANK GABON</span>
          </span>
        </button>
      </div>

      {/* Recherche */}
      <div className="px-3 pb-2">
        <div className="relative">
          <Icons.Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--faint)]" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher un module"
            className="input !h-8 !pl-8 !text-[11.5px]"
            aria-label="Rechercher un module"
          />
        </div>
      </div>

      {/* Modules */}
      <nav className="min-h-0 flex-1 overflow-y-auto scroll-thin px-2 pb-2">
        {filteredSections.map((section) => (
          <div key={section.title} className="mb-3">
            <p className="eyebrow px-2.5 pb-1.5 pt-2">{section.title}</p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = (Icons as any)[item.icon] ?? Icons.Circle;
                const active = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => setCurrentTab(item.id)}
                    data-active={active}
                    className="nav-item"
                  >
                    <Icon
                      className={`nav-icon h-3.5 w-3.5 shrink-0 ${
                        item.glow && !active ? "text-[var(--gold)]" : ""
                      }`}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="mono rounded-full bg-[var(--gold)] px-1.5 py-0.5 text-[9px] font-bold text-[#14100a]">
                        {item.badge}
                      </span>
                    )}
                    {item.glow && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Compte */}
      <div className="relative border-t p-3 hairline">
        <button
          onClick={() => setAccountOpen((value) => !value)}
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)]"
        >
          {currentUser?.photoUrl ? (
            <img
              src={currentUser.photoUrl}
              alt=""
              className="h-8 w-8 rounded-lg border object-cover hairline"
            />
          ) : (
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border text-[10px] font-semibold hairline">
              {(currentUser?.fullName ?? "??").slice(0, 2).toUpperCase()}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[11.5px] font-medium ink">
              {currentUser?.fullName ?? "Invité"}
            </span>
            <span className="mono faint block truncate text-[9px] tracking-wide">
              {userRole} · {currentUser?.matricule ?? "—"}
            </span>
          </span>
          <Icons.ChevronUp
            className={`h-3.5 w-3.5 text-[var(--faint)] transition-transform ${
              accountOpen ? "" : "rotate-180"
            }`}
          />
        </button>

        {accountOpen && (
          <div className="anim-pop absolute bottom-full left-3 right-3 mb-1 overflow-hidden rounded-xl border hairline" style={{ background: "var(--bg-soft)", boxShadow: "var(--shadow)" }}>
            <div className="border-b px-3 py-2 hairline">
              <p className="truncate text-[11px] ink">{currentUser?.email}</p>
              <p className="faint text-[9.5px]">{currentUser?.position ?? "Collaborateur"}</p>
            </div>
            <button
              onClick={() => {
                setCurrentTab("parameters");
                setAccountOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-2 text-[11.5px] text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)]"
            >
              <Icons.Settings2 className="h-3.5 w-3.5" />
              Paramètres du compte
            </button>
            <button
              onClick={onLogout}
              className="flex w-full items-center gap-2 px-3 py-2 text-[11.5px] text-[var(--danger)] hover:bg-[rgba(226,87,76,0.08)]"
            >
              <Icons.LogOut className="h-3.5 w-3.5" />
              Se déconnecter
            </button>
          </div>
        )}

        <p className="faint mt-2 flex items-center gap-1 px-1 text-[8.5px] tracking-wide">
          <Icons.ShieldCheck className="h-2.5 w-2.5 text-[var(--gold)]" />
          ARHI v2026.1 · Conforme COBAC
        </p>
      </div>
    </aside>
  );
}
