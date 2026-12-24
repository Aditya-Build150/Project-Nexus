import React from "react";

function safeHref(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function inline(text: string, keyPrefix: string): React.ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|\x60[^\x60]+\x60|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s<>]+)/g;
  const output: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > cursor) output.push(text.slice(cursor, match.index));
    const token = match[0];
    const key = keyPrefix + "-" + match.index;
    if (token.startsWith("**") || token.startsWith("__")) output.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    else if (token.startsWith("*") || token.startsWith("_")) output.push(<em key={key}>{token.slice(1, -1)}</em>);
    else if (token.startsWith("`")) output.push(<code className="md-inline-code" key={key}>{token.slice(1, -1)}</code>);
    else {
      const md = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const label = md ? md[1] : token;
      const href = safeHref(md ? md[2] : token);
      output.push(href ? <a key={key} href={href} target="_blank" rel="noopener noreferrer">{label}</a> : token);
    }
    cursor = match.index + token.length;
  }
  if (cursor < text.length) output.push(text.slice(cursor));
  return output;
}

export default function MarkdownMessage({ content }: { content: string }) {
  const normalized = content.replace(/\]\(\[(https?:\/\/[^)\]]+)\]\)/g, "]($1)");
  const lines = normalized.replace(/\r\n?/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    if (/^\s*```/.test(line)) {
      const language = line.trim().slice(3).trim();
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
      if (i < lines.length) i++;
      blocks.push(<pre className="md-code-block" key={"code-" + i}><code data-language={language || undefined}>{code.join("\n")}</code></pre>);
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      blocks.push(React.createElement("h" + level, { className: "md-heading", key: "h-" + i }, inline(heading[2].replace(/\s+#+\s*$/, ""), "h" + i)));
      i++; continue;
    }
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      blocks.push(<hr className="md-rule" key={"hr-" + i++} />);
      continue;
    }
    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push(<blockquote className="md-quote" key={"q-" + i}>{inline(quote.join(" "), "q" + i)}</blockquote>);
      continue;
    }
    const listMatch = line.match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);
    if (listMatch) {
      const ordered = Boolean(listMatch[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const item = lines[i].match(/^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/);
        if (!item || Boolean(item[2]) !== ordered) break;
        items.push(item[3]); i++;
      }
      const Tag = ordered ? "ol" : "ul";
      blocks.push(<Tag className="md-list" key={"list-" + i}>{items.map((item, n) => <li key={n}>{inline(item, "li" + i + "-" + n)}</li>)}</Tag>);
      continue;
    }
    const paragraph = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !/^\s*(#{1,4}\s|>|[-+*]\s|\d+\.\s|```|---+\s*$)/.test(lines[i])) {
      paragraph.push(lines[i].trim()); i++;
    }
    blocks.push(<p className="md-paragraph" key={"p-" + i}>{paragraph.map((part, n) => <React.Fragment key={n}>{n > 0 && <br />}{inline(part, "p" + i + "-" + n)}</React.Fragment>)}</p>);
  }
  return <div className="markdown-message">{blocks}</div>;
}
