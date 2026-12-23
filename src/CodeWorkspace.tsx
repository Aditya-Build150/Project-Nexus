import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, FileCode2, Play, ShieldCheck } from "lucide-react";

type Language = "JavaScript" | "TypeScript" | "Python" | "HTML" | "CSS";
type Finding = { line: number; message: string; kind: "warning" | "info" };
type CompilerDiagnostic = { code: number; category: "error" | "warning"; message: string; line: number; column: number };
type AnalysisResult = { ok: boolean; diagnostics?: CompilerDiagnostic[]; errorCount?: number; warningCount?: number; error?: string; checkedBy?: string; executed?: boolean };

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
  const [compilerResult, setCompilerResult] = useState<AnalysisResult | null>(null);
  const [analysisState, setAnalysisState] = useState<"idle" | "checking" | "done" | "error">("idle");
  const [analysisMessage, setAnalysisMessage] = useState("");
  const lines = source.split("\n").length;

  useEffect(() => {
    if (language !== "JavaScript" && language !== "TypeScript") {
      setCompilerResult(null);
      setAnalysisState("idle");
      setAnalysisMessage("Compiler diagnostics currently support JavaScript and TypeScript.");
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAnalysisState("checking");
      setAnalysisMessage("");
      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: source,
            language: language === "JavaScript" ? "javascript" : "typescript",
            fileName: language === "JavaScript" ? "main.js" : "main.ts"
          }),
          signal: controller.signal
        });
        const data = await response.json() as AnalysisResult;
        if (!response.ok || !data.ok) throw new Error(data.error || "The analyzer could not check this file.");
        setCompilerResult(data);
        setAnalysisState("done");
      } catch (error) {
        if (controller.signal.aborted) return;
        setAnalysisState("error");
        setAnalysisMessage(error instanceof Error ? error.message : "Could not reach the code analyzer.");
      }
    }, 650);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [language, source]);

  function changeLanguage(next: Language) {
    setLanguage(next);
    setSource(starters[next]);
    setShowChecks(true);
  }

  return (
    <div className="code-workspace">
      <div className="code-heading">
        <div><div className="code-kicker">NEXUS CODE · EARLY PREVIEW</div><h1>Build with clarity.</h1><p>Edit code and get lightweight feedback as you work.</p></div>
        <div className="code-safe"><ShieldCheck size={15} /> Static analysis · code is not executed</div>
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
        <div className="diagnostics-title"><div><CheckCircle2 size={16} /> Code diagnostics</div><span>{analysisState === "checking" ? "Checking…" : compilerResult ? (compilerResult.errorCount || 0) + " errors · " + (compilerResult.warningCount || 0) + " warnings" : findings.length + " quick findings"}</span></div>
        {analysisState === "error" && <div className="analysis-message error"><AlertCircle size={15} /> {analysisMessage}</div>}
        {analysisState === "checking" && <div className="analysis-message">Analyzing your code…</div>}
        {compilerResult && compilerResult.diagnostics?.map((item, index) => (
          <div className="finding compiler-finding" key={item.code + "-" + item.line + "-" + index}>
            <AlertCircle size={15} /><b>Line {item.line}:{item.column}</b><span>{item.message}</span><small>{item.category} · TS{item.code}</small>
          </div>
        ))}
        {compilerResult && compilerResult.diagnostics?.length === 0 && <div className="clean-state"><CheckCircle2 size={17} /> No syntax or type errors detected by this check.</div>}
        {(language === "Python" || language === "HTML" || language === "CSS") && <>
          {findings.length === 0 ? <div className="clean-state"><CheckCircle2 size={17} /> No basic text issues found.</div> : findings.map((finding, index) => (
            <div className="finding" key={index}><AlertCircle size={15} /><b>Line {finding.line}</b><span>{finding.message}</span><small>{finding.kind}</small></div>
          ))}
          <div className="analysis-message">{analysisMessage}</div>
        </>}
        <p className="diagnostics-note">JavaScript syntax and TypeScript syntax/type checks run automatically after a short pause while you type. These are static checks only: they do not execute your code, run project tests, or prove that a program is correct.</p>
      </section>}
    </div>
  );
}
