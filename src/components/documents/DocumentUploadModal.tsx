/**
 * DocumentUploadModal.tsx — Versement d'une pièce dans le coffre-fort GED
 * Envoie le fichier réel (multipart) avec ses métadonnées d'archivage.
 */

import React, { useEffect, useState } from "react";
import * as Icons from "lucide-react";
import { toast } from "sonner";

const MAX_SIZE = 50 * 1024 * 1024;

interface DocumentUploadModalProps {
  open: boolean;
  submitting: boolean;
  documentTypes: any[];
  employees: any[];
  currentUser: any;
  onClose: () => void;
  onSubmit: (form: FormData) => Promise<void>;
}

export default function DocumentUploadModal({
  open,
  submitting,
  documentTypes,
  employees,
  currentUser,
  onClose,
  onSubmit,
}: DocumentUploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [docType, setDocType] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [description, setDescription] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setDocType("");
      setEmployeeId("");
      setDescription("");
      setEmployeeSearch("");
      setShowSuggestions(false);
    }
  }, [open]);

  if (!open) return null;

  const acceptFile = (picked: File | null | undefined) => {
    if (!picked) return;
    if (picked.size > MAX_SIZE) {
      toast.error("Fichier trop volumineux : 50 Mo maximum par pièce.");
      return;
    }
    setFile(picked);
  };

  const matches = [...employees]
    .sort((a, b) => String(a.fullName).localeCompare(String(b.fullName)))
    .filter(
      (emp) =>
        String(emp.fullName).toLowerCase().includes(employeeSearch.toLowerCase()) ||
        String(emp.matricule || "").toLowerCase().includes(employeeSearch.toLowerCase())
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !docType || submitting) return;

    const form = new FormData();
    form.append("file", file);
    form.append("originalFileName", file.name);
    form.append("documentTypeId", docType);
    form.append("employeeId", employeeId || currentUser?.id || "");
    form.append("description", description);
    await onSubmit(form);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-md">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-white/10 bg-white shadow-2xl animate-slide-up">
        <div className="relative overflow-hidden bg-gradient-to-br from-[#0B1B3A] via-[#0052CC] to-[#0A84FF] px-5 py-5 text-white">
          <Icons.ShieldCheck className="pointer-events-none absolute -right-4 -top-4 h-20 w-20 text-white/10" />
          <div className="relative flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-[8.5px] font-bold uppercase tracking-[0.18em] text-white/60">
                Coffre-fort numérique
              </p>
              <h3 className="mt-1 font-display text-base font-bold leading-tight">
                Verser une pièce d'archive
              </h3>
              <p className="mt-1 text-[10.5px] font-medium text-white/70">
                Le fichier est chiffré, haché en SHA-256 et rattaché au dossier du collaborateur.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full bg-white/10 p-1.5 text-white/80 hover:bg-white/20 hover:text-white"
              aria-label="Fermer"
            >
              <Icons.X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              acceptFile(e.dataTransfer.files?.[0]);
            }}
            className="relative cursor-pointer rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-5 text-center transition-all hover:border-[#0052CC] hover:bg-[#0052CC]/5"
          >
            {file ? (
              <div className="flex items-center gap-3 text-left">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0052CC]/10 text-[#0052CC]">
                  <Icons.FileCheck2 className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-bold text-slate-800">{file.name}</p>
                  <p className="font-mono text-[9.5px] font-semibold text-slate-500">
                    {(file.size / 1024).toFixed(0)} Ko ·{" "}
                    {(file.type || "application/octet-stream").toUpperCase()}
                  </p>
                </div>
                <Icons.Repeat className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </div>
            ) : (
              <>
                <Icons.UploadCloud className="mx-auto mb-2 h-7 w-7 text-slate-400" />
                <p className="text-[11.5px] font-bold text-slate-700">
                  Glissez-déposez le fichier du salarié
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-400">
                  PDF, PNG, JPG — 50 Mo maximum
                </p>
              </>
            )}
            <input
              type="file"
              onChange={(e) => acceptFile(e.target.files?.[0])}
              className="absolute inset-0 cursor-pointer opacity-0"
              aria-label="Sélectionner un fichier"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Gabarit documentaire *
              </label>
              <select
                required
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="w-full appearance-none rounded-xl border border-slate-200/70 bg-slate-50 px-3 py-2.5 text-[11px] font-bold text-slate-700 focus:border-[#0052CC] focus:bg-white focus:outline-none"
              >
                <option value="">-- Choisir un type --</option>
                {documentTypes.map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative">
              <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
                Salarié concerné *
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Nom ou matricule"
                  value={employeeSearch}
                  onChange={(e) => {
                    setEmployeeSearch(e.target.value);
                    setShowSuggestions(true);
                  }}
                  onFocus={() => setShowSuggestions(true)}
                  className="w-full rounded-xl border border-slate-200/70 bg-slate-50 py-2.5 pl-3 pr-8 text-[11px] font-bold text-slate-700 placeholder:font-medium placeholder:text-slate-400 focus:border-[#0052CC] focus:bg-white focus:outline-none"
                />
                {employeeId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmployeeId("");
                      setEmployeeSearch("");
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
                    aria-label="Retirer le salarié"
                  >
                    <Icons.X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {showSuggestions && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowSuggestions(false)} />
                  <div className="absolute left-0 right-0 z-20 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                    {matches.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setEmployeeId(u.id);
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
          </div>

          <div>
            <label className="mb-1 block font-mono text-[8.5px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Justification administrative
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes d'archivage (ex. avenant signé par la Direction Générale)..."
              rows={2}
              className="w-full resize-none rounded-xl border border-slate-200/70 bg-slate-50 p-3 text-[11px] font-semibold text-slate-700 placeholder:font-medium placeholder:text-slate-400 focus:border-[#0052CC] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#0052CC]/10 bg-[#0052CC]/5 p-3 text-[10px] font-semibold leading-relaxed text-[#0052CC]">
            <Icons.Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              Audit de versement : un condensat SHA-256 du fichier est calculé et journalisé dans la
              piste d'audit de la banque.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="cursor-pointer rounded-full border border-slate-200 px-4 py-2 text-[11px] font-bold text-slate-500 hover:bg-slate-50 disabled:opacity-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={!file || !docType || submitting}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#0052CC] px-5 py-2 text-[11px] font-bold text-white shadow-sm shadow-[#0052CC]/25 transition-all hover:bg-[#0066FF] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {submitting ? (
                <>
                  <Icons.Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Versement...
                </>
              ) : (
                <>
                  <Icons.ShieldCheck className="h-3.5 w-3.5" />
                  Déposer & Indexer
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
