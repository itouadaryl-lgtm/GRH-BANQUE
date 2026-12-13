/**
 * Markdown.tsx — rendu markdown léger pour les réponses d'ARHI
 * (titres, listes, tableaux, code, gras/italique, liens) sans dépendance externe.
 */
import React from "react";

function inline(text: string, keyBase: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-${i++}`;
    if (token.startsWith("**")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("[")) {
      const link = token.match(/\[([^\]]+)\]\(([^)]+)\)/);
      nodes.push(
        <a key={key} href={link?.[2]} target="_blank" rel="noreferrer">
          {link?.[1]}
        </a>
      );
    } else {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

export default function Markdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Code block
    if (trimmed.startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) body.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={`code-${i}`}>
          <code>{body.join("\n")}</code>
        </pre>
      );
      continue;
    }

    // Table
    if (trimmed.startsWith("|") && lines[i + 1]?.includes("---")) {
      const cells = (row: string) =>
        row
          .split("|")
          .slice(1, -1)
          .map((c) => c.trim());
      const head = cells(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(cells(lines[i++].trim()));
      blocks.push(
        <table key={`table-${i}`}>
          <thead>
            <tr>
              {head.map((h, hi) => (
                <th key={hi}>{inline(h, `th-${hi}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri}>
                {r.map((c, ci) => (
                  <td key={ci}>{inline(c, `td-${ri}-${ci}`)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
      continue;
    }

    if (trimmed.startsWith("### ")) {
      blocks.push(<h3 key={`h3-${i}`}>{inline(trimmed.slice(4), `h3-${i}`)}</h3>);
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push(<h2 key={`h2-${i}`}>{inline(trimmed.slice(3), `h2-${i}`)}</h2>);
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      blocks.push(<h1 key={`h1-${i}`}>{inline(trimmed.slice(2), `h1-${i}`)}</h1>);
      i++;
      continue;
    }
    if (trimmed === "---" || trimmed === "***") {
      blocks.push(<hr key={`hr-${i}`} />);
      i++;
      continue;
    }
    if (trimmed.startsWith("> ")) {
      blocks.push(<blockquote key={`q-${i}`}>{inline(trimmed.slice(2), `q-${i}`)}</blockquote>);
      i++;
      continue;
    }

    // Lists (consecutive items)
    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const items: string[] = [];
      while (
        i < lines.length &&
        (ordered ? /^\d+\.\s+/.test(lines[i].trim()) : /^[-*]\s+/.test(lines[i].trim()))
      ) {
        items.push(lines[i].trim().replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, ""));
        i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={`list-${i}`}>
          {items.map((item, ii) => (
            <li key={ii}>{inline(item, `li-${i}-${ii}`)}</li>
          ))}
        </List>
      );
      continue;
    }

    if (trimmed === "") {
      i++;
      continue;
    }

    // Paragraph (join consecutive text lines)
    const para: string[] = [trimmed];
    i++;
    while (i < lines.length && lines[i].trim() !== "" && !/^([-*]\s|\d+\.\s|#|\||```|>)/.test(lines[i].trim())) {
      para.push(lines[i].trim());
      i++;
    }
    blocks.push(<p key={`p-${i}`}>{inline(para.join(" "), `p-${i}`)}</p>);
  }

  return <div className="md">{blocks}</div>;
}
