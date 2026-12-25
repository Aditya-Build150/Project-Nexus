import { useEffect, useMemo, useRef, useState } from "react";
import { getActiveProjectId, loadProjects, saveProject } from "./project-store";
import { AlertCircle, CheckCircle2, Download, Eye, FileCode2, Plus, RefreshCw, Save, ShieldCheck, Trash2, Sparkles } from "lucide-react";

type Language = "JavaScript" | "TypeScript" | "Python" | "HTML" | "CSS";
type FileEntry = { name: string; language: Language; content: string };
type Finding = { line: number; message: string; kind: "warning" | "info" };
type CompilerDiagnostic = { code: number; category: "error" | "warning"; message: string; line: number; column: number };
type AnalysisResult = { ok: boolean; diagnostics?: CompilerDiagnostic[]; errorCount?: number; warningCount?: number; infoCount?: number; error?: string; checkedBy?: string; executed?: boolean };
type ProjectResult = { ok: boolean; error?: string; executed?: boolean; checkedFiles?: number; skippedFiles?: number; diagnostics?: (CompilerDiagnostic & { fileName: string })[]; errorCount?: number; warningCount?: number; infoCount?: number; summary?: string };

const STORAGE_KEY = "nexus-code-project-v1";
const API_URL = import.meta.env.VITE_NEXUS_API_URL || "";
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

function readSavedFiles(): FileEntry[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (Array.isArray(parsed) && parsed.length && parsed.every(file =>
      file && typeof file.name === "string" && typeof file.content === "string" &&
      ["JavaScript", "TypeScript", "Python", "HTML", "CSS"].includes(file.language))) return parsed;
  } catch { /* Ignore invalid or unavailable local data. */ }
  return [{ name: "main.js", language: "JavaScript", content: starters.JavaScript }];
}

export default function CodeWorkspace() {
  const [projectId] = useState(() => getActiveProjectId());
  const initialProject = loadProjects().find(project => project.id === projectId);
  const [files, setFiles] = useState<FileEntry[]>(() => initialProject?.files || readSavedFiles());
  const [activeName, setActiveName] = useState(files[0].name);
  const [showChecks, setShowChecks] = useState(true);
  const [saved, setSaved] = useState(true);
  const [compilerResult, setCompilerResult] = useState<AnalysisResult | null>(null);
  const [analysisState, setAnalysisState] = useState<"idle" | "checking" | "done" | "error">("idle");
  const [analysisMessage, setAnalysisMessage] = useState("");
  const [projectResult, setProjectResult] = useState<ProjectResult | null>(null);
  const [projectCheckState, setProjectCheckState] = useState<"idle" | "checking" | "done" | "error">("idle");
  const [aiHelp, setAiHelp] = useState("");
  const [aiHelpError, setAiHelpError] = useState("");
  const [suggestedCode, setSuggestedCode] = useState("");
  const [aiHelpBusy, setAiHelpBusy] = useState(false);
  const activeFile = files.find(file => file.name === activeName) || files[0];
  const source = activeFile.content;
  const language = activeFile.language;
  const findings = useMemo(() => inspectText(source), [source]);
  const lines = source.split("\n").length;
  const [showPreview, setShowPreview] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [runtimeToken, setRuntimeToken] = useState(() => crypto.randomUUID());
  const [runtimeOutput, setRuntimeOutput] = useState<string[]>([]);
  const [runtimeTests, setRuntimeTests] = useState("nexusTest(\"adds numbers\", () => nexusAssert(2 + 3 === 5, \"2 + 3 should equal 5\"));");
  const [runtimeState, setRuntimeState] = useState<"idle" | "running" | "complete">("idle");
  const previewFrame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    function receiveRuntimeMessage(event: MessageEvent) {
      if (event.source !== previewFrame.current?.contentWindow || !event.data || event.data.token !== runtimeToken) return;
      if (event.data.type === "nexus-console") setRuntimeOutput(current => [...current, String(event.data.message).slice(0, 1200)].slice(-100));
      if (event.data.type === "nexus-test-result") setRuntimeOutput(current => [...current, String(event.data.message).slice(0, 1200)].slice(-100));
      if (event.data.type === "nexus-finished") { setRuntimeOutput(current => [...current, String(event.data.message || "Runtime finished.")]); setRuntimeState("complete"); }
    }
    window.addEventListener("message", receiveRuntimeMessage);
    return () => window.removeEventListener("message", receiveRuntimeMessage);
  }, [runtimeToken]);

  function runInSandbox() {
    if (!files.some(file => file.language === "HTML" || file.language === "JavaScript")) return;
    setRuntimeOutput([]);
    setRuntimeState("running");
    setRuntimeToken(crypto.randomUUID());
    setShowPreview(true);
    setPreviewVersion(value => value + 1);
  }
  const previewDocument = useMemo(() => {
    const htmlFile = files.find(file => file.name.toLowerCase() === "index.html") ||
      files.find(file => file.language === "HTML");
    if (!htmlFile && !files.some(file => file.language === "JavaScript")) return "";
    const styles = files.filter(file => file.language === "CSS")
      .map(file => file.content.replace(new RegExp("<", "g"), "\\3C "))
      .join("\n");
    const scripts = files.filter(file => file.language === "JavaScript")
      .map(file => file.content.replace(new RegExp("</script", "gi"), "<" + "\\" + "/script"))
      .join("\n;\n");
    const policy = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; font-src data:; media-src data:; object-src \'none\'; frame-src \'none\'; form-action \'none\'; base-uri \'none\'">';
    const bridge = `<script>(() => {
      const token = ${JSON.stringify(runtimeToken)};
      const send = (type, message) => parent.postMessage({ token, type, message }, "*");
      console.log = (...args) => send("nexus-console", args.map(value => { try { return typeof value === "string" ? value : JSON.stringify(value); } catch { return String(value); } }).join(" "));
      console.error = (...args) => send("nexus-console", "ERROR: " + args.map(String).join(" "));
      addEventListener("error", event => send("nexus-console", "Runtime error: " + event.message));
      addEventListener("unhandledrejection", event => send("nexus-console", "Unhandled rejection: " + String(event.reason)));
      window.__nexusTests = [];
      window.nexusTest = (name, run) => window.__nexusTests.push({ name: String(name || "Unnamed test"), run });
      window.nexusAssert = (condition, message) => { if (!condition) throw new Error(message || "Assertion failed"); };
      addEventListener("load", async () => {
        let passed = 0;
        for (const test of window.__nexusTests) {
          try {
            await test.run();
            passed += 1;
            send("nexus-test-result", "PASS · " + test.name);
          } catch (error) {
            send("nexus-test-result", "FAIL · " + test.name + " — " + String(error?.message || error));
          }
        }
        send("nexus-finished", window.__nexusTests.length
          ? "Runtime checks: " + passed + "/" + window.__nexusTests.length + " passed."
          : "Runtime finished. No assertions were registered.");
      });
    })();</script>`;
    const additions = policy + (styles ? "<style>" + styles + "</style>" : "") + bridge;
    let documentHtml = htmlFile?.content || '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Nexus JavaScript runner</title></head><body><main><h1>Nexus runtime</h1><pre id="nexus-output"></pre></main></body></html>';
    if (/<head(?:\s[^>]*)?>/i.test(documentHtml)) {
      documentHtml = documentHtml.replace(/<head(?:\s[^>]*)?>/i, match => match + additions);
    } else if (/<html(?:\s[^>]*)?>/i.test(documentHtml)) {
      documentHtml = documentHtml.replace(/<html(?:\s[^>]*)?>/i, match => match + "<head>" + additions + "</head>");
    } else {
      documentHtml = "<!doctype html><html><head>" + additions + "</head><body>" + documentHtml + "</body></html>";
    }
    if (scripts || runtimeTests.trim()) {
      const safeRuntimeTests = runtimeTests.replace(/<\/script/gi, "<\\/script");
      const testTag = safeRuntimeTests.trim() ? "<script>" + safeRuntimeTests + "</script>" : "";
      const scriptTag = (scripts ? "<script>" + scripts + "</script>" : "") + testTag;
      if (/<\/body>/i.test(documentHtml)) {
        documentHtml = documentHtml.replace(/<\/body>/i, scriptTag + "</body>");
      } else if (/<\/html>/i.test(documentHtml)) {
        documentHtml = documentHtml.replace(/<\/html>/i, "<body>" + scriptTag + "</body></html>");
      } else {
        documentHtml += scriptTag;
      }
    }
    return documentHtml;
  }, [files, runtimeToken, runtimeTests]);


  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(files));
      const existing = loadProjects().find(project => project.id === projectId);
      saveProject({ id: projectId || "nexus-default-project", name: existing?.name || "My project", files, updatedAt: new Date().toISOString() });
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }, [files, projectId]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setAnalysisState("checking");
      setAnalysisMessage("");
      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: source, language: ({ JavaScript: "javascript", TypeScript: "typescript", Python: "python", HTML: "html", CSS: "css" } as const)[language], fileName: activeFile.name }),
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
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [activeFile.name, language, source]);

  async function runProjectChecks() {
    setProjectCheckState("checking");
    setProjectResult(null);
    try {
      const response = await fetch("/api/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files })
      });
      const data = await response.json() as ProjectResult;
      if (!response.ok || !data.ok) throw new Error(data.error || "Project checks could not be completed.");
      setProjectResult(data);
      setProjectCheckState("done");
    } catch (error) {
      setProjectCheckState("error");
      setProjectResult({ ok: false, error: error instanceof Error ? error.message : "Could not reach the project checker." });
    }
  }

  async function askCodeAssistant(mode: "explain" | "fix") {
    if (aiHelpBusy) return;
    setAiHelpBusy(true);
    setAiHelp("");
    setAiHelpError("");
    setSuggestedCode("");
    const diagnosticText = compilerResult?.diagnostics?.map(item => `Line ${item.line}:${item.column} [${item.category}] ${item.message}`).join("\n") || findings.map(item => `Line ${item.line}: ${item.message}`).join("\n") || "No diagnostics available.";
    const instruction = mode === "explain"
      ? "Explain this file to a beginner. Describe its purpose, important parts, and how the flow works. Do not rewrite it."
       : "Review this file and its diagnostics. Return a short explanation followed by exactly one complete corrected replacement for this entire file in a fenced code block using the appropriate language tag. Preserve intended behavior and avoid unrelated changes. Do not claim you ran the code.";
    try {
      const response = await fetch(API_URL + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: instruction + "\n\nFile: " + activeFile.name + "\nLanguage: " + language + "\nDiagnostics:\n" + diagnosticText + "\n\nSource code:\n" + source.slice(0, 20000) }] })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.reply !== "string" || !data.reply.trim()) throw new Error(data.error?.message || "The code assistant could not respond.");
      setAiHelp(data.reply);
      if (mode === "fix") {
        const match = data.reply.match(/```(?:javascript|js|typescript|ts|python|html|css)?\s*\n([\s\S]*?)```/i);
        if (match?.[1]?.trim()) setSuggestedCode(match[1].replace(/\n$/, ""));
      }
    } catch (error) {
      setAiHelpError(error instanceof Error ? error.message : "Could not reach the code assistant.");
    } finally {
      setAiHelpBusy(false);
    }
  }

  async function applySuggestedFix() {
    if (!suggestedCode || aiHelpBusy) return;
    const replacement = suggestedCode;
    const updatedFiles = files.map(file => file.name === activeName ? { ...file, content: replacement } : file);
    updateSource(replacement);
    setSuggestedCode("");
    setAiHelp("Suggested replacement applied. Running file diagnostics and full-project checks…");
    setProjectResult(null);
    setProjectCheckState("checking");
    try {
      const languageName = ({ JavaScript: "javascript", TypeScript: "typescript", Python: "python", HTML: "html", CSS: "css" } as const)[language];
      const analysisResponse = await fetch(API_URL + "/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: replacement, language: languageName, fileName: activeFile.name }),
        signal: AbortSignal.timeout(30000)
      });
      const analysisData = await analysisResponse.json().catch(() => ({})) as AnalysisResult;
      if (!analysisResponse.ok || !analysisData.ok) throw new Error(analysisData.error || "The replacement was applied, but file diagnostics could not be completed.");
      setCompilerResult(analysisData);
      setAnalysisState("done");
      const projectResponse = await fetch(API_URL + "/api/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: updatedFiles }),
        signal: AbortSignal.timeout(30000)
      });
      const projectData = await projectResponse.json().catch(() => ({})) as ProjectResult;
      if (!projectResponse.ok || !projectData.ok) throw new Error(projectData.error || "File diagnostics passed, but full-project checks could not be completed.");
      setProjectResult(projectData);
      setProjectCheckState("done");
      const fileStatus = (analysisData.errorCount || 0) === 0 ? "File diagnostics: no errors detected." : "File diagnostics: " + analysisData.errorCount + " error(s) detected.";
      const projectStatus = (projectData.errorCount || 0) === 0 ? "Full-project checks: no errors detected." : "Full-project checks: " + projectData.errorCount + " error(s) detected.";
      setAiHelp("Suggested replacement applied. Verification finished. " + fileStatus + " " + projectStatus + " Review the diagnostics; passing checks do not prove the program is bug-free.");
    } catch (error) {
      setProjectCheckState("error");
      setProjectResult({ ok: false, error: error instanceof Error ? error.message : "Verification could not be completed." });
      setAiHelp("Suggested replacement was applied, but verification did not finish successfully. Review the error below and run project checks again if needed.");
    }
  }

  function updateSource(next: string) {
    setFiles(current => current.map(file => file.name === activeName ? { ...file, content: next } : file));
    setSaved(false);
  }

  function addFile() {
    const raw = window.prompt("New file name (example: app.js or styles.css)");
    if (!raw) return;
    const name = raw.trim();
    if (!/^[\w.-]+$/.test(name) || !name.includes(".")) {
      window.alert("Use a simple file name with an extension, such as app.js.");
      return;
    }
    if (files.some(file => file.name === name)) {
      window.alert("A file with that name already exists.");
      return;
    }
    const ext = name.split(".").pop()?.toLowerCase();
    const languageByExtension: Record<string, Language> = { js: "JavaScript", jsx: "JavaScript", ts: "TypeScript", tsx: "TypeScript", py: "Python", html: "HTML", css: "CSS" };
    const nextLanguage = ext ? languageByExtension[ext] : undefined;
    if (!nextLanguage) {
      window.alert("Supported extensions: js, jsx, ts, tsx, py, html, css.");
      return;
    }
    setFiles(current => [...current, { name, language: nextLanguage, content: starters[nextLanguage] }]);
    setActiveName(name);
  }

  function removeFile() {
    if (files.length === 1) {
      window.alert("A project must contain at least one file.");
      return;
    }
    if (!window.confirm(`Delete ${activeName} from this project?`)) return;
    const remaining = files.filter(file => file.name !== activeName);
    setFiles(remaining);
    setActiveName(remaining[0].name);
  }

  function downloadFile() {
    const blob = new Blob([source], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = activeName;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function downloadProject() {
    const bundle = files.map(file => `===== ${file.name} =====\n${file.content}`).join("\n\n");
    const blob = new Blob([bundle], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nexus-project-source.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="code-workspace">
      <div className="code-heading">
        <div><div className="code-kicker">NEXUS CODE · EARLY PREVIEW</div><h1>Build with clarity.</h1><p>Edit a multi-file project and get feedback as you work.</p></div>
        <div className="code-safe"><ShieldCheck size={15} /> Static checks · isolated browser preview</div>
      </div>
      <div className="project-toolbar">
        <div className="project-name"><b>My project</b><small>{files.length} files · {saved ? "Saved on this device" : "Saving…"}</small></div>
        <div className="project-actions">
          <button onClick={addFile}><Plus size={14} /> New file</button>
          <button onClick={runInSandbox} disabled={!files.some(file => file.language === "HTML" || file.language === "JavaScript")}><Eye size={14} /> Run in sandbox</button>
          <button onClick={() => setShowPreview(value => !value)} disabled={!previewDocument}><Eye size={14} /> {showPreview ? "Hide preview" : "Preview"}</button>
          <button onClick={runProjectChecks} disabled={projectCheckState === "checking"}><ShieldCheck size={14} /> {projectCheckState === "checking" ? "Checking…" : "Run project checks"}</button>
          <button onClick={downloadProject}><Download size={14} /> Export project</button>
        </div>
      </div>
      {showPreview && <section className="preview-panel">
        <div className="preview-heading"><div><Eye size={15} /> Browser preview <small>Isolated iframe · network access blocked</small></div><button onClick={() => setPreviewVersion(value => value + 1)}><RefreshCw size={13} /> Refresh</button></div>
        {previewDocument ? <iframe ref={previewFrame} key={previewVersion} title="Nexus isolated project runtime" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={previewDocument} /> : <p className="preview-empty">Add an HTML or JavaScript file to run this project.</p>}
        <section className="runtime-tests">
          <label htmlFor="nexus-runtime-tests">JavaScript runtime assertions</label>
          <textarea id="nexus-runtime-tests" spellCheck={false} value={runtimeTests} onChange={event => setRuntimeTests(event.target.value)} />
          <small>Use nexusTest("test name", () =&gt; nexusAssert(condition, "failure message")). Tests run inside the same restricted iframe as your project.</small>
        </section>
        <div className="runtime-output"><div><b>Runtime output</b><small>{runtimeState === "running" ? "Running in isolated browser frame…" : runtimeState === "complete" ? "Run completed" : "Not run yet"}</small></div>{runtimeOutput.length ? runtimeOutput.map((line,index)=><pre key={index}>{line}</pre>) : <p>Console messages, runtime errors and assertion results will appear here. Python execution is not enabled in this browser runner.</p>}</div>
        <p className="preview-note">JavaScript and HTML execute in a sandboxed iframe with an opaque origin and restrictive Content Security Policy. Network requests are blocked. This is a browser-side safety boundary, not a guarantee against every browser vulnerability. Python execution is not yet available.</p>
      </section>}
      <div className="editor-toolbar">
        <div className="file-tabs">
          {files.map(file => <button key={file.name} className={file.name === activeName ? "file-tab active" : "file-tab"} onClick={() => setActiveName(file.name)}><FileCode2 size={14} />{file.name}</button>)}
        </div>
        <div className="file-actions"><span className="save-state"><Save size={13} /> {saved ? "Saved" : "Saving"}</span><button aria-label="Download current file" title="Download current file" onClick={downloadFile}><Download size={14} /></button><button aria-label="Delete current file" title="Delete current file" onClick={removeFile}><Trash2 size={14} /></button></div>
      </div>
      <div className="editor-panel">
        <div className="line-numbers" aria-hidden="true">{Array.from({ length: lines }, (_, index) => <span key={index}>{index + 1}</span>)}</div>
        <textarea aria-label="Code editor" spellCheck={false} value={source} onChange={event => updateSource(event.target.value)} />
      </div>
      <div className="editor-footer"><span>{lines} lines · {source.length} characters · {language}</span><div><button onClick={() => askCodeAssistant("explain")} disabled={aiHelpBusy}><Sparkles size={13}/> Explain with AI</button><button onClick={() => askCodeAssistant("fix")} disabled={aiHelpBusy}><Sparkles size={13}/> Suggest fixes</button><button onClick={() => setShowChecks(value => !value)}>{showChecks ? "Hide checks" : "Show checks"}</button></div></div>
      {(aiHelpBusy || aiHelp || aiHelpError) && <section className="diagnostics ai-code-help"><div className="diagnostics-title"><div><Sparkles size={16}/> Nexus Code assistant</div><span>{aiHelpBusy ? "Thinking…" : "Review suggestions before editing"}</span></div>{aiHelpError && <div className="analysis-message error">{aiHelpError}</div>}{aiHelp && <pre>{aiHelp}</pre>}{suggestedCode && <div className="analysis-message"><b>Complete replacement detected.</b> Review it before applying; this replaces the entire active file.</div>}{suggestedCode && <button type="button" onClick={applySuggestedFix} disabled={projectCheckState === "checking"}>Apply and verify</button>}</section>}
      {showChecks && <section className="diagnostics">
        <div className="diagnostics-title"><div><CheckCircle2 size={16} /> Code diagnostics</div><span>{analysisState === "checking" ? "Checking…" : compilerResult ? (compilerResult.errorCount || 0) + " errors · " + (compilerResult.warningCount || 0) + " warnings" : findings.length + " quick findings"}</span></div>
        {analysisState === "error" && <div className="analysis-message error"><AlertCircle size={15} /> {analysisMessage}</div>}
        {analysisState === "checking" && <div className="analysis-message">Analyzing your code…</div>}
        {compilerResult && compilerResult.diagnostics?.map((item, index) => <div className="finding compiler-finding" key={item.code + "-" + item.line + "-" + index}><AlertCircle size={15} /><b>Line {item.line}:{item.column}</b><span>{item.message}</span><small>{item.category} · {compilerResult.checkedBy || "static analysis"}</small></div>)}
        {compilerResult && compilerResult.diagnostics?.length === 0 && <div className="clean-state"><CheckCircle2 size={17} /> No syntax or type errors detected by this check.</div>}
        {analysisState === "done" && !compilerResult && <div className="analysis-message">{analysisMessage || "No result returned."}</div>}
        <p className="diagnostics-note">JavaScript and TypeScript receive compiler diagnostics; Python, HTML and CSS receive rule-based static checks. Static checks do not execute code or prove a program correct.</p>
      </section>}
      {projectResult && <section className="diagnostics project-check-results">
        <div className="diagnostics-title"><div><ShieldCheck size={16} /> Full project check</div><span>{projectCheckState === "done" ? `${projectResult.errorCount || 0} errors · ${projectResult.warningCount || 0} warnings` : "Check failed"}</span></div>
        {projectResult.error && <div className="analysis-message error"><AlertCircle size={15} /> {projectResult.error}</div>}
        {projectResult.summary && <div className={projectResult.errorCount ? "analysis-message error" : "analysis-message"}>{projectResult.summary} Checked {projectResult.checkedFiles} supported files; {projectResult.skippedFiles} other files skipped. No source code was executed.</div>}
        {projectResult.diagnostics?.map((item, index) => <div className="finding compiler-finding" key={item.fileName + item.code + item.line + index}><AlertCircle size={15} /><b>{item.fileName}:{item.line}:{item.column}</b><span>{item.message}</span><small>{item.category}</small></div>)}
        {projectCheckState === "done" && projectResult.diagnostics?.length === 0 && <div className="clean-state"><CheckCircle2 size={17} /> No issues detected by the available static checks.</div>}
      </section>}
    </div>
  );
}
