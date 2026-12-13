/**
 * DocumentFilters.tsx — Barre de recherche et filtres multiniveaux du coffre-fort GED
 */

import React, { useEffect, useState } from "react";
import * as Icons from "lucide-react";

export type DocumentSort = "recent" | "oldest" | "name" | "size";

interface DocumentFiltersProps {
  searchTerm: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  selectedType: string;
  onTypeChange: (value: string) => void;
  selectedEmployee: string;
  onEmployeeChange: (value: string) => void;
  sortBy: DocumentSort;
  onSortChange: (value: DocumentSort) => void;
  categories: any[];
  documentTypes: any[];
  employees: any[];
  resultCount: number;
  onReset: () => void;
}

export default function DocumentFilters({
  searchTerm,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  selectedType,
  onTypeChange,
  selectedEmployee,
  onEmployeeChange,
  sortBy,
  onSortChange,
  categories,
  documentTypes,
  employees,
  resultCount,
  onReset,
}: DocumentFiltersProps) {
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    if (!selectedEmployee) {
      setEmployeeSearch("");
      return;
    }
    const emp = employees.find((e) => e.id === selectedEmployee);
    if (emp) setEmployeeSearch(emp.fullName);
  }, [selectedEmployee, employees]);

  const matches = [...employees]
    .sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)))
    .filter(
      (emp) =>
        String(emp.fullName).toLowerCase().includes(employeeSearch.toLowerCase()) ||
        String(emp.matricule || "").toLowerCase().includes(employeeSearch.toLowerCase())
    );

  const selectClass =
    "w-full appearance-none rounded-xl border border-slate-200/70 bg-slate-50 px-3 py-2.5 text-[11px] font-bold text-slate-700 focus:border-[#0052CC] focus:bg-white focus:outline-none";

  return (
    <section className="rounded-[24px] border border-slate-200/70 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_36px_-32px_rgba(15,23,42,0.45)]">
      <div className="flex flex-col gap-3">
        {/* Recherche plein texte */}
        <div className="relative">
          <Icons.Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Rechercher une pièce, une justification, un titulaire..."
            className="w-full rounded-xl border border-slate-200/70 bg-slate-50 py-3 pl-10 pr-9 text-[11.5px] font-semibold text-slate-700 placeholder:text-slate-400 focus:border-[#0052CC] focus:bg-white focus:outline-none"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-slate-400 hover:text-slate-700"
              aria-label="Effacer la recherche"
            >
              <Icons.X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {/* Catégorie */}
          <div>
            <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Catégorie
            </label>
            <select
              value={selectedCategory}
              onChange={(e) => {
                onCategoryChange(e.target.value);
                onTypeChange("");
              }}
              className={selectClass}
            >
              <option value="">Toutes les catégories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Type */}
          <div>
            <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Type de pièce
            </label>
            <select
              value={selectedType}
              onChange={(e) => onTypeChange(e.target.value)}
              className={selectClass}
            >
              <option value="">Tous les types</option>
              {documentTypes
                .filter((dt) => !selectedCategory || dt.categoryId === selectedCategory)
                .map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.name}
                  </option>
                ))}
            </select>
          </div>

          {/* Titulaire */}
          <div className="relative">
            <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Titulaire
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="Nom ou matricule"
                value={employeeSearch}
                onChange={(e) => {
                  setEmployeeSearch(e.target.value);
                  setShowSuggestions(true);
                  if (!e.target.value) onEmployeeChange("");
                }}
                onFocus={() => setShowSuggestions(true)}
                className="w-full rounded-xl border border-slate-200/70 bg-slate-50 py-2.5 pl-3 pr-8 text-[11px] font-bold text-slate-700 placeholder:font-medium placeholder:text-slate-400 focus:border-[#0052CC] focus:bg-white focus:outline-none"
              />
              {selectedEmployee && (
                <button
                  type="button"
                  onClick={() => {
                    onEmployeeChange("");
                    setEmployeeSearch("");
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
                  aria-label="Retirer le filtre titulaire"
                >
                  <Icons.X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {showSuggestions && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowSuggestions(false)} />
                <div className="absolute left-0 right-0 z-20 mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      onEmployeeChange("");
                      setEmployeeSearch("");
                      setShowSuggestions(false);
                    }}
                    className="w-full px-4 py-2 text-left text-[11px] font-bold text-[#0052CC] hover:bg-slate-50"
                  >
                    -- Tous les titulaires --
                  </button>
                  {matches.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onEmployeeChange(u.id);
                        setEmployeeSearch(u.fullName);
                        setShowSuggestions(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span className="truncate">{u.fullName}</span>
                      <span className="shrink-0 font-mono text-[9px] font-bold text-[#0052CC]">
                        {u.matricule}
                      </span>
                    </button>
                  ))}
                  {matches.length === 0 && (
                    <p className="px-4 py-3 text-center font-mono text-[9px] text-slate-400">
                      Aucun collaborateur trouvé
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Tri */}
          <div>
            <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Trier par
            </label>
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as DocumentSort)}
              className={selectClass}
            >
              <option value="recent">Dépôt le plus récent</option>
              <option value="oldest">Dépôt le plus ancien</option>
              <option value="name">Nom du fichier</option>
              <option value="size">Taille décroissante</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/60 bg-slate-50 px-3 py-2">
          <span className="font-mono text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">
            {resultCount} pièce(s) tracée(s)
          </span>
          <button
            type="button"
            onClick={onReset}
            className="cursor-pointer text-[10px] font-bold text-[#0052CC] underline underline-offset-4 hover:text-[#0066FF]"
          >
            Réinitialiser
          </button>
        </div>
      </div>
    </section>
  );
}
