/**
 * DynamicNavbar.tsx — Barre supérieure ARHI : recherche globale, supervision,
 * thème, notifications et identité connectée.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import * as Icons from "lucide-react";
import { permissionsService } from "../services/permissions.service";

interface DynamicNavbarProps {
  currentUser: any;
  onChangeUser?: (userId: string) => void;
  availableUsers?: any[];
  voirToutActive?: boolean;
  onToggleVoirTout?: (active: boolean) => Promise<void>;
  onLoginClick?: () => void;
  onLogout: () => void;
  activeTab: string;
  onHamburgerClick: () => void;
  employees?: any[];
  folders?: any[];
  documents?: any[];
  onInstantSelectResult?: (type: string, id: string) => void;
}

const PAGE_TITLES: Record<string, { label: string; section: string }> = {
  dashboard: { label: "Tableau de bord", section: "Pilotage" },
  documents: { label: "Documents", section: "Coffre-fort" },
  folders: { label: "Dossiers RH", section: "Coffre-fort" },
  "document-types": { label: "Gabarits & types", section: "Coffre-fort" },
  trash: { label: "Corbeille", section: "Coffre-fort" },
  employees: { label: "Collaborateurs", section: "Ressources humaines" },
  "professional-cards": { label: "Cartes professionnelles", section: "Ressources humaines" },
  agencies: { label: "Réseau d'agences", section: "Ressources humaines" },
  workflow: { label: "Demandes d'accès", section: "Gouvernance" },
  "activity-logs": { label: "Journal d'audit", section: "Gouvernance" },
  roles: { label: "Rôles", section: "Gouvernance" },
  permissions: { label: "Matrice d'habilitations", section: "Gouvernance" },
  analytics: { label: "Analytics", section: "Gouvernance" },
  history: { label: "Historique", section: "Gouvernance" },
  chatbot: { label: "Assistant ARHI", section: "Pilotage" },
  notifications: { label: "Alertes", section: "Pilotage" },
  parameters: { label: "Paramètres", section: "Système" },
  administration: { label: "Administration", section: "Système" },
};

export default function DynamicNavbar({
  currentUser,
  voirToutActive = false,
  onToggleVoirTout,
  onLogout,
  activeTab,
  onHamburgerClick,
  employees = [],
  folders = [],
  documents = [],
  onInstantSelectResult,
}: DynamicNavbarProps) {
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(
    () => (localStorage.getItem("arhi-theme") as "dark" | "light") || "dark"
  );
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("arhi-theme", theme);
  }, [theme]);

  useEffect(() => {
    const handler = (event: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const userRole = currentUser?.roleName || currentUser?.roleId || "CLIENT";
  const userPerms = currentUser?.permissions || [];
  const canSupervise =
    userRole === "SUPER_ADMIN" || permissionsService.hasPermission(userRole, userPerms, "AGENCY_MANAGE");

  const page = PAGE_TITLES[activeTab] ?? { label: "ARHI", section: "Pilotage" };

  const results = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term.length < 2) return { documents: [], employees: [], folders: [] };
    return {
      documents: documents
        .filter((doc: any) => String(doc.originalFileName ?? "").toLowerCase().includes(term))
        .slice(0, 5),
      employees: employees
        .filter(
          (employee: any) =>
            String(employee.fullName ?? "").toLowerCase().includes(term) ||
            String(employee.matricule ?? "").toLowerCase().includes(term)
        )
        .slice(0, 4),
      folders: folders
        .filter((folder: any) => String(folder.name ?? "").toLowerCase().includes(term))
        .slice(0, 3),
    };
  }, [search, documents, employees, folders]);

  const hasResults =
    results.documents.length + results.employees.length + results.folders.length > 0;

  const notifications = [
    {
      id: 1,
      title: "Contrat de travail indexé",
      desc: "Versement DRH · Siège Libreville",
      roles: ["SUPER_ADMIN", "DRH", "RH_MANAGER", "ADMIN"],
    },
    {
      id: 2,
      title: "Demande d'accès inter-agences",
      desc: "Une pièce attend votre arbitrage",
      roles: ["SUPER_ADMIN", "DRH", "RH_MANAGER", "ADMIN"],
    },
    {
      id: 3,
      title: "Échéance documentaire à 30 jours",
      desc: "Renouvellement recommandé",
      roles: ["SUPER_ADMIN", "DRH", "AUDITOR", "COMPTABLE"],
    },
    {
      id: 4,
      title: "Votre badge professionnel est actif",
      desc: "Accréditation gabonaise validée",
      roles: ["EMPLOYEE", "RETIRED", "CLIENT", "AGENT_ADMIN"],
    },
  ].filter((item) => item.roles.includes(userRole) || userRole === "SUPER_ADMIN");

  return (
    <header
      className="sticky top-0 z-30 flex h-[60px] shrink-0 items-center gap-3 border-b px-3 hairline lg:px-5"
      style={{ background: "color-mix(in srgb, var(--bg) 86%, transparent)", backdropFilter: "blur(16px)" }}
    >
      <button className="btn-icon lg:hidden" onClick={onHamburgerClick} aria-label="Ouvrir le menu">
        <Icons.Menu className="h-4 w-4" />
      </button>

      <div className="hidden min-w-0 items-center gap-2 md:flex">
        <span className="eyebrow">{page.section}</span>
        <Icons.ChevronRight className="h-3 w-3 text-[var(--faint)]" />
        <span className="truncate text-[12.5px] font-medium ink">{page.label}</span>
      </div>

      {/* Recherche globale */}
      <div ref={searchWrapRef} className="relative ml-auto hidden w-full max-w-[380px] sm:block">
        <Icons.Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--faint)]" />
        <input
          value={search}
          onFocus={() => setSearchOpen(true)}
          onChange={(event) => {
            setSearch(event.target.value);
            setSearchOpen(true);
          }}
          placeholder="Rechercher documents, collaborateurs, dossiers…"
          className="input !h-9 !pl-9 !text-[11.5px]"
          aria-label="Recherche globale"
        />
        {searchOpen && search.trim().length >= 2 && (
          <div
            className="anim-pop absolute left-0 right-0 top-11 max-h-[60vh] overflow-y-auto scroll-thin rounded-xl border p-1.5 hairline"
            style={{ background: "var(--bg-soft)", boxShadow: "var(--shadow)" }}
          >
            {!hasResults && (
              <p className="faint px-2.5 py-3 text-[11px]">Aucun résultat pour «&nbsp;{search}&nbsp;».</p>
            )}
            {results.documents.length > 0 && (
              <div className="mb-1">
                <p className="eyebrow px-2.5 py-1">Documents</p>
                {results.documents.map((doc: any) => (
                  <button
                    key={doc.id}
                    onClick={() => {
                      onInstantSelectResult?.("document", doc.id);
                      setSearch("");
                      setSearchOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <Icons.FileText className="h-3.5 w-3.5 text-[var(--gold)]" />
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-[var(--ink-soft)]">
                      {doc.originalFileName}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {results.employees.length > 0 && (
              <div className="mb-1">
                <p className="eyebrow px-2.5 py-1">Collaborateurs</p>
                {results.employees.map((employee: any) => (
                  <button
                    key={employee.id}
                    onClick={() => {
                      onInstantSelectResult?.("employee", employee.id);
                      setSearch("");
                      setSearchOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <Icons.User className="h-3.5 w-3.5 text-[var(--blue)]" />
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-[var(--ink-soft)]">
                      {employee.fullName}
                    </span>
                    <span className="mono faint text-[9px]">{employee.matricule}</span>
                  </button>
                ))}
              </div>
            )}
            {results.folders.length > 0 && (
              <div>
                <p className="eyebrow px-2.5 py-1">Dossiers</p>
                {results.folders.map((folder: any) => (
                  <button
                    key={folder.id}
                    onClick={() => {
                      onInstantSelectResult?.("folder", folder.id);
                      setSearch("");
                      setSearchOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--surface-2)]"
                  >
                    <Icons.FolderClosed className="h-3.5 w-3.5 text-[var(--gold)]" />
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-[var(--ink-soft)]">
                      {folder.name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Supervision */}
      {canSupervise && onToggleVoirTout && (
        <button
          onClick={() => void onToggleVoirTout(!voirToutActive)}
          className={`btn btn-sm hidden sm:inline-flex ${voirToutActive ? "btn-gold" : "btn-soft"}`}
          title="Mode supervision inter-agences"
        >
          <Icons.Eye className="h-3.5 w-3.5" />
          {voirToutActive ? "Supervision active" : "Supervision"}
        </button>
      )}

      <button
        onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="btn-icon ml-auto sm:ml-0"
        aria-label="Changer de thème"
        title={theme === "dark" ? "Passer en clair" : "Passer en sombre"}
      >
        {theme === "dark" ? <Icons.Sun className="h-4 w-4" /> : <Icons.Moon className="h-4 w-4" />}
      </button>

      {/* Notifications */}
      <div className="relative">
        <button
          onClick={() => setNotificationsOpen((value) => !value)}
          className="btn-icon relative"
          aria-label="Notifications"
        >
          <Icons.Bell className="h-4 w-4" />
          {notifications.length > 0 && (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
          )}
        </button>
        {notificationsOpen && (
          <div
            className="anim-pop absolute right-0 top-11 w-[280px] overflow-hidden rounded-xl border hairline"
            style={{ background: "var(--bg-soft)", boxShadow: "var(--shadow)" }}
          >
            <div className="flex items-center justify-between border-b px-3 py-2 hairline">
              <p className="text-[11.5px] font-medium ink">Notifications</p>
              <button className="btn-icon h-6 w-6" onClick={() => setNotificationsOpen(false)} aria-label="Fermer">
                <Icons.X className="h-3 w-3" />
              </button>
            </div>
            <ul>
              {notifications.map((notification) => (
                <li key={notification.id} className="flex gap-2 border-b px-3 py-2 last:border-0 hairline">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--gold)]" />
                  <div>
                    <p className="text-[11px] font-medium ink">{notification.title}</p>
                    <p className="faint text-[9.5px]">{notification.desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Identité */}
      <div ref={accountRef} className="relative">
        <button
          onClick={() => setAccountOpen((value) => !value)}
          className="flex items-center gap-2 rounded-full border py-0.5 pl-0.5 pr-2 transition-colors hover:bg-[var(--surface-2)] hairline"
        >
          {currentUser?.photoUrl ? (
            <img src={currentUser.photoUrl} alt="" className="h-7 w-7 rounded-full border object-cover hairline" />
          ) : (
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--surface-3)] text-[10px] font-semibold">
              {(currentUser?.fullName ?? "??").slice(0, 2).toUpperCase()}
            </span>
          )}
          <Icons.ChevronDown className="h-3 w-3 text-[var(--faint)]" />
        </button>
        {accountOpen && (
          <div
            className="anim-pop absolute right-0 top-11 w-[220px] overflow-hidden rounded-xl border hairline"
            style={{ background: "var(--bg-soft)", boxShadow: "var(--shadow)" }}
          >
            <div className="border-b px-3 py-2 hairline">
              <p className="truncate text-[11.5px] font-medium ink">{currentUser?.fullName}</p>
              <p className="faint truncate text-[9.5px]">{currentUser?.email}</p>
            </div>
            <div className="px-3 py-2">
              <p className="mono faint text-[9px] tracking-wide">
                {userRole} · {currentUser?.matricule ?? "—"}
              </p>
            </div>
            <button
              onClick={onLogout}
              className="flex w-full items-center gap-2 border-t px-3 py-2 text-[11.5px] text-[var(--danger)] hairline hover:bg-[rgba(226,87,76,0.08)]"
            >
              <Icons.LogOut className="h-3.5 w-3.5" />
              Se déconnecter
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
