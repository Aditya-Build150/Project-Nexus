import { useState } from "react";
import { Code2, Layers3, Sparkles } from "lucide-react";
import { createProject, setActiveProject, type ProjectFile } from "./project-store";

type Props = { onOpen: () => void };
type BuildKind = "website" | "python" | "javascript";
const API_URL = import.meta.env.VITE_NEXUS_API_URL || "";

function validateGeneratedFiles(raw: unknown): ProjectFile[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100) {
    throw new Error("The generator must return between 1 and 100 files.");
  }
  const allowed = new Set(["JavaScript", "TypeScript", "Python", "HTML", "CSS"]);
  const seen = new Set<string>();
  let total = 0;
  return raw.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("The generator returned an invalid file entry.");
    const file = item as Record<string, unknown>;
    if (typeof file.name !== "string" || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}$/.test(file.name) || file.name.includes("..")) {
      throw new Error("The generator returned an unsafe or unsupported filename.");
    }
    const normalized = file.name.toLowerCase();
    if (seen.has(normalized)) throw new Error("The generator returned duplicate filenames.");
    seen.add(normalized);
    if (typeof file.language !== "string" || !allowed.has(file.language) || typeof file.content !== "string") {
      throw new Error("The generator returned an unsupported language or invalid source.");
    }
    total += file.content.length;
    if (total > 500_000) throw new Error("Generated source exceeds the 500,000 character project limit.");
    return { name: file.name, language: file.language as ProjectFile["language"], content: file.content };
  });
}

const templates: Record<string, ProjectFile[]> = {
  "Starter website": [
    { name: "index.html", language: "HTML", content: "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n<title>My Nexus Website</title>\n<link rel=\"stylesheet\" href=\"styles.css\">\n</head>\n<body>\n<main class=\"card\"><p class=\"eyebrow\">MY FIRST PROJECT</p><h1>Hello, world.</h1><p>Built with Nexus.</p><button id=\"action\">Click me</button><p id=\"message\"></p></main>\n<script src=\"app.js\"></script>\n</body>\n</html>\n" },
    { name: "styles.css", language: "CSS", content: "body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, sans-serif; background: #0b1524; color: #eaf6ff; }\n.card { padding: 2rem; border: 1px solid #3c6574; border-radius: 1rem; background: #12263a; }\n.eyebrow { color: #70e8f1; letter-spacing: .15em; font-size: .75rem; }\nbutton { padding: .7rem 1rem; border: 0; border-radius: .5rem; background: #70e8f1; cursor: pointer; }\n" },
    { name: "app.js", language: "JavaScript", content: "const button = document.querySelector(\"#action\");\nconst message = document.querySelector(\"#message\");\nbutton.addEventListener(\"click\", () => {\n  message.textContent = \"Your project is working!\";\n});\n" }
  ],
  "Python starter": [{ name: "main.py", language: "Python", content: "def main():\n    print(\"Hello from Nexus!\")\n\nif __name__ == \"__main__\":\n    main()\n" }],
  "JavaScript starter": [{ name: "main.js", language: "JavaScript", content: "function main() {\n  console.log(\"Hello from Nexus!\");\n}\n\nmain();\n" }]
};

export default function BuildPanel({ onOpen }: Props) {
  const [kind, setKind] = useState<BuildKind>("website");
  const [name, setName] = useState("My first project");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function openProject(projectName: string, files: ProjectFile[]) {
    const project = createProject(projectName.trim() || "Untitled project", files);
    setActiveProject(project.id);
    onOpen();
  }

  async function generate() {
    const description = prompt.trim();
    if (!description || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(API_URL + "/api/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: description, kind })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Nexus could not generate this project.");
      const generated = validateGeneratedFiles(data.files);
      openProject(name, generated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect to the Nexus API.");
    } finally {
      setBusy(false);
    }
  }

  function buildTemplate(templateName: string) {
    openProject(name, templates[templateName]);
  }

  return <div className="feature-page">
    <div className="feature-heading">
      <div className="code-kicker">NEXUS BUILD</div>
      <h1>Turn an idea into a project.</h1>
      <p>Describe what you want. Nexus can generate editable starter files, then you can review them in Nexus Code.</p>
    </div>
    <div className="builder-card">
      <div className="builder-icon"><Sparkles size={22}/></div>
      <label>Project name<input value={name} onChange={event => setName(event.target.value)} maxLength={48}/></label>
      <label>Project type<select value={kind} onChange={event => setKind(event.target.value as BuildKind)}>
        <option value="website">Website (HTML, CSS, JavaScript)</option>
        <option value="javascript">JavaScript</option>
        <option value="python">Python</option>
      </select></label>
      <label>What should Nexus build?<textarea value={prompt} onChange={event => setPrompt(event.target.value)} maxLength={4000} rows={5} placeholder="Example: Build a responsive study planner with a task list, subject filters and a weekly progress summary. Describe the features and how they should work."/></label>
      {error && <div className="apierror"><b>Generation failed</b><p>{error}</p></div>}
      <button className="primary-action" onClick={generate} disabled={!prompt.trim() || busy}>
        <Sparkles size={16}/>{busy ? "Generating project…" : "Generate project with AI"}
      </button>
      <div className="template-summary"><Code2 size={16}/><span>AI-generated files are saved locally and opened in Nexus Code. They are not executed.</span></div>
      <div className="builder-divider"></div>
      <p className="template-heading">Or start from a fixed template</p>
      <div className="template-buttons">
        <button onClick={() => buildTemplate("Starter website")}><Layers3 size={15}/> Website</button>
        <button onClick={() => buildTemplate("Python starter")}><Code2 size={15}/> Python</button>
        <button onClick={() => buildTemplate("JavaScript starter")}><Code2 size={15}/> JavaScript</button>
      </div>
      <small className="lesson-level">AI generation requires a configured server-side provider key. Fixed templates work without AI.</small>
    </div>
    <p className="feature-footnote">Generated code is not automatically run, hosted or published. Review it and use Nexus Code checks before relying on it.</p>
  </div>;
}
