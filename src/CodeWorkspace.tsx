import { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileCode2, Play, ShieldCheck } from "lucide-react";

type Language = "JavaScript" | "TypeScript" | "Python" | "HTML" | "CSS";
type Finding = { line: number; message: string; kind: "warning" | "info" };

const starters: Record<Language, string> = {
  JavaScript: 'function greet(name) {\n  console.log("Hello, " + name);\n}\n\ngreet("Nexus");\n',
  TypeScript: 'type User = { name: string };\n\nfunction greet(user: User): string {\n  return `Hello, ${user.name}`;\n}\n\nconsole.log(greet({ name: "Nexus" }));\n',
  Python: 'def greet(name):\n    print(f"Hello, {name}")\n\ngreet("Nexus")\n',
  HTML: '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="UTF-8" />\n    <title>Nexus project</title>\n  </head>\n  <body>\n    <h1>Hello, Nexus</h1>\n  </body>\n</html>\n',
  CSS: 'body {\n  font-family: sans-serif;\n  margin: 0;\n}\n'
};

function inspectText(source: string): Finding[] {
  const findings: Finding[] = [];
  if (!source.trim()) return [{ line: 1, message: "The file is empty. Add some code to begin.", kind: "info" }];
  source.split("\n").forEach((line, index) => {
    if (line.endsWith(" ") || line.endsWith("\t")) findings.push({ line: index + 1, message: "Trailing whitespace at the end of this line.", kind: "warning" });
    if (line.includes("TODO") || line.includes("FIXME")) findings.push({ line: index + 1, message: "This line contains a TODO/FIXME marker.", kind: "info" });
  });
  return findings;
}

export default function CodeWorkspace() {
  const [language, setLanguage] = useState<Language>("JavaScript");
  const [source, setSource] = useState(starters.JavaScript);
  const [showChecks, setShowChecks] = useState(true);
  const findings = useMemo(() => inspectText(source), [source]);
  const lines = source.split("\n").length;

  function changeLanguage(next: Language) {
    setLanguage(next);
    setSource(starters[next]);
    setShowChecks(true);
  }

  return (
    <div className="code-workspace">
      <div className="code-heading">
        <div><div className="code-kicker">NEXUS CODE · EARLY PREVIEW</div><h1>Build with clarity.</h1><p>Edit code and get lightweight feedback as you work.</p></div>
        <div className="code-safe"><ShieldCheck size={15} /> Local text checks only</div>
      </div>
      <div className="editor-toolbar">
        <div className="file-tab"><FileCode2 size={15} /> main.{language === "JavaScript" ? "js" : language === "TypeScript" ? "ts" : language === "Python" ? "py" : language.toLowerCase()}</div>
        <label className="language-picker">Language
          <select value={language} onChange={event => changeLanguage(event.target.value as Language)}>
            {Object.keys(starters).map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="editor-panel">
        <div className="line-numbers" aria-hidden="true">{Array.from({ length: lines }, (_, index) => <span key={index}>{index + 1}</span>)}</div>
        <textarea aria-label="Code editor" spellCheck={false} value={source} onChange={event => setSource(event.target.value)} />
      </div>
      <div className="editor-footer"><span>{lines} lines · {source.length} characters</span><button onClick={() => setShowChecks(value => !value)}><Play size={14} /> {showChecks ? "Hide checks" : "Show checks"}</button></div>
      {showChecks && <section className="diagnostics">
        <div className="diagnostics-title"><div><CheckCircle2 size={16} /> Quick checks</div><span>{findings.length} finding{findings.length === 1 ? "" : "s"}</span></div>
        {findings.length === 0 ? <div className="clean-state"><CheckCircle2 size={17} /> No basic text issues found.</div> : findings.map((finding, index) => (
          <div className="finding" key={index}><AlertCircle size={15} /><b>Line {finding.line}</b><span>{finding.message}</span><small>{finding.kind}</small></div>
        ))}
        <p className="diagnostics-note">These checks only inspect text patterns. They do not compile, execute, or prove that your code is correct. Language-aware syntax and test tooling will be added in a later milestone.</p>
      </section>}
    </div>
  );
}
