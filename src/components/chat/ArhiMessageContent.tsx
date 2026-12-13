/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${index}`} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${index}`}>{part}</React.Fragment>;
  });
}

/**
 * Rendu léger des réponses ARHI (titres, listes, tableaux, gras) sans dépendance externe.
 */
export default function ArhiMessageContent({ content }: { content: string }) {
  const lines = content.split("\n");
  const blocks: React.ReactNode[] = [];
  let tableRows: string[][] = [];

  const flushTable = () => {
    if (!tableRows.length) return;
    const rows = tableRows;
    tableRows = [];
    const [head, ...body] = rows;
    blocks.push(
      <div
        key={`table-${blocks.length}`}
        className="my-3 overflow-x-auto rounded-xl border border-slate-200"
      >
        <table className="w-full text-left text-[11px]">
          <thead className="bg-slate-50">
            <tr>
              {head.map((cell, index) => (
                <th
                  key={index}
                  className="px-2.5 py-1.5 font-mono text-[9px] font-bold uppercase tracking-wider text-slate-500"
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {body.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-2.5 py-1.5 text-slate-600">
                    {renderInline(cell, `c-${rowIndex}-${cellIndex}`)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  lines.forEach((rawLine, index) => {
    const line = rawLine.trimEnd();

    if (line.trim().startsWith("|")) {
      const cells = line
        .split("|")
        .map((cell) => cell.trim())
        .filter(Boolean);
      if (cells.length && !cells.every((cell) => /^-{2,}$/.test(cell))) {
        tableRows.push(cells);
      }
      return;
    }

    flushTable();

    if (!line.trim()) {
      blocks.push(<div key={`sp-${index}`} className="h-1.5" />);
      return;
    }

    if (line.startsWith("### ")) {
      blocks.push(
        <p
          key={`h-${index}`}
          className="mt-3 mb-1 flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-[#0052CC]"
        >
          <span className="w-1 h-1 rounded-full bg-[#0052CC]" />
          {line.replace("### ", "")}
        </p>
      );
      return;
    }

    if (/^[-•]\s+/.test(line.trim())) {
      blocks.push(
        <div key={`li-${index}`} className="flex gap-2 py-0.5 pl-0.5">
          <span className="mt-[7px] w-1 h-1 rounded-full bg-slate-300 shrink-0" />
          <p className="text-[12px] leading-relaxed text-slate-700">
            {renderInline(line.trim().replace(/^[-•]\s+/, ""), `li-${index}`)}
          </p>
        </div>
      );
      return;
    }

    if (/^\d+\.\s+/.test(line.trim())) {
      const [, order, rest] = line.trim().match(/^(\d+)\.\s+(.*)$/) ?? [];
      blocks.push(
        <div key={`ol-${index}`} className="flex gap-2 py-0.5 pl-0.5">
          <span className="text-[10px] font-mono font-bold text-slate-400 mt-0.5 shrink-0">
            {order}.
          </span>
          <p className="text-[12px] leading-relaxed text-slate-700">
            {renderInline(rest ?? "", `ol-${index}`)}
          </p>
        </div>
      );
      return;
    }

    blocks.push(
      <p key={`p-${index}`} className="text-[12.5px] leading-relaxed text-slate-700">
        {renderInline(line, `p-${index}`)}
      </p>
    );
  });

  flushTable();

  return <div className="space-y-0.5">{blocks}</div>;
}
