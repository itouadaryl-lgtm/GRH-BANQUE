/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import React from "react";
import * as Icons from "lucide-react";

type IconComponent = React.ComponentType<{ className?: string }>;

export type RecordTone = "blue" | "green" | "amber" | "rose" | "purple" | "slate";
export type ActionTone = "primary" | "neutral" | "success" | "danger";

export interface RecordBadge {
  label: React.ReactNode;
  tone?: RecordTone;
}

export interface RecordMetaItem {
  icon?: IconComponent;
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}

export interface RecordAction {
  key: string;
  label: string;
  icon: IconComponent;
  onClick: () => void;
  tone?: ActionTone;
  disabled?: boolean;
  title?: string;
}

export interface RecordCardProps {
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: IconComponent;
  accent?: RecordTone;
  badges?: RecordBadge[];
  avatarUrl?: string;
  meta?: RecordMetaItem[];
  actions?: RecordAction[];
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  footer?: React.ReactNode;
}

const ACCENTS: Record<RecordTone, { strip: string; tile: string; hover: string }> = {
  blue: {
    strip: "from-[#0052CC] via-[#0A84FF] to-[#00C853]",
    tile: "bg-[#0052CC]/10 text-[#0052CC] ring-[#0052CC]/15",
    hover: "hover:border-[#0052CC]/35",
  },
  green: {
    strip: "from-[#00C853] via-[#34D399] to-[#0052CC]",
    tile: "bg-emerald-50 text-emerald-600 ring-emerald-200/60",
    hover: "hover:border-emerald-300/70",
  },
  amber: {
    strip: "from-amber-400 via-orange-400 to-[#0052CC]",
    tile: "bg-amber-50 text-amber-600 ring-amber-200/60",
    hover: "hover:border-amber-300/70",
  },
  rose: {
    strip: "from-[#FF3B30] via-rose-400 to-amber-400",
    tile: "bg-red-50 text-[#FF3B30] ring-red-200/60",
    hover: "hover:border-red-300/70",
  },
  purple: {
    strip: "from-purple-500 via-indigo-500 to-[#0052CC]",
    tile: "bg-purple-50 text-purple-600 ring-purple-200/60",
    hover: "hover:border-purple-300/70",
  },
  slate: {
    strip: "from-slate-400 via-slate-300 to-slate-500",
    tile: "bg-slate-100 text-slate-600 ring-slate-200/70",
    hover: "hover:border-slate-300",
  },
};

const BADGES: Record<RecordTone, string> = {
  blue: "bg-[#0052CC]/8 text-[#0052CC] border-[#0052CC]/15",
  green: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
  amber: "bg-amber-50 text-amber-700 border-amber-200/70",
  rose: "bg-red-50 text-red-600 border-red-200/70",
  purple: "bg-purple-50 text-purple-700 border-purple-200/70",
  slate: "bg-slate-50 text-slate-600 border-slate-200/80",
};

const ACTIONS: Record<ActionTone, string> = {
  primary: "bg-[#0052CC] text-white hover:bg-[#0066FF] shadow-sm shadow-[#0052CC]/25",
  neutral: "bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50",
  success: "bg-emerald-50 text-emerald-700 border border-emerald-200/70 hover:bg-emerald-100",
  danger: "bg-red-50 text-red-600 border border-red-200/70 hover:bg-red-100",
};

export default function RecordCard({
  eyebrow,
  title,
  subtitle,
  icon: Icon,
  accent = "blue",
  badges = [],
  avatarUrl,
  meta = [],
  actions = [],
  selectable = false,
  selected = false,
  onToggleSelect,
  footer,
}: RecordCardProps) {
  const tone = ACCENTS[accent];

  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-[24px] border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_38px_-30px_rgba(15,23,42,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-30px_rgba(15,23,42,0.55)] ${
        selected ? "border-[#0052CC]/45 ring-2 ring-[#0052CC]/10" : `border-slate-200/70 ${tone.hover}`
      }`}
    >
      <div className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${tone.strip}`} />

      <div className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start gap-3.5">
          {selectable && (
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              aria-label="Sélectionner cet enregistrement"
              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-[#0052CC] focus:ring-[#0052CC] cursor-pointer"
            />
          )}

          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt=""
              className="h-11 w-11 shrink-0 rounded-2xl border border-slate-200/70 bg-slate-50 object-cover shadow-sm"
            />
          ) : (
            Icon && (
              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ring-1 ${tone.tile}`}
              >
                <Icon className="h-5 w-5" />
              </div>
            )
          )}

          <div className="min-w-0 flex-1">
            {eyebrow && (
              <p className="truncate font-mono text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
                {eyebrow}
              </p>
            )}
            <h3 className="mt-0.5 break-words font-display text-[15px] font-bold leading-snug text-slate-900">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-relaxed text-slate-500">
                {subtitle}
              </p>
            )}
          </div>

          {badges.length > 0 && (
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              {badges.map((badge, index) => (
                <span
                  key={index}
                  className={`whitespace-nowrap rounded-lg border px-2 py-1 text-[9px] font-bold ${
                    BADGES[badge.tone ?? "slate"]
                  }`}
                >
                  {badge.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {meta.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
            {meta.map((item, index) => (
              <div key={index} className="min-w-0">
                <dt className="flex items-center gap-1 truncate font-mono text-[8.5px] font-bold uppercase tracking-[0.14em] text-slate-400">
                  {item.icon && <item.icon className="h-3 w-3 shrink-0" />}
                  {item.label}
                </dt>
                <dd
                  className={`mt-0.5 truncate text-[11px] font-bold text-slate-700 ${
                    item.mono ? "font-mono text-[10.5px]" : ""
                  }`}
                  title={typeof item.value === "string" ? item.value : undefined}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {footer}
      </div>

      {actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/40 px-4 py-3">
          {actions.map((action) => (
            <button
              key={action.key}
              type="button"
              onClick={action.onClick}
              disabled={action.disabled}
              title={action.title ?? action.label}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                ACTIONS[action.tone ?? "neutral"]
              }`}
            >
              <action.icon className="h-3.5 w-3.5" />
              {action.label}
            </button>
          ))}
        </div>
      )}
    </article>
  );
}

export function RecordGrid({
  children,
  isEmpty,
  emptyIcon: EmptyIcon = Icons.Inbox,
  emptyTitle,
  emptyHint,
}: {
  children: React.ReactNode;
  isEmpty: boolean;
  emptyIcon?: IconComponent;
  emptyTitle: string;
  emptyHint?: string;
}) {
  if (isEmpty) {
    return (
      <div className="rounded-[24px] border border-dashed border-slate-200 bg-white/70 px-6 py-16 text-center">
        <EmptyIcon className="mx-auto mb-3 h-10 w-10 text-slate-300" />
        <p className="text-sm font-bold text-slate-600">{emptyTitle}</p>
        {emptyHint && <p className="mt-1 text-[11px] font-medium text-slate-400">{emptyHint}</p>}
      </div>
    );
  }

  return <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}
