import { useState } from "react";
import { Code2, Layers3, Rocket } from "lucide-react";
import { createProject, setActiveProject, type ProjectFile } from "./project-store";
type Props = { onOpen: () => void };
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
  const [kind, setKind] = useState("Starter website"); const [name, setName] = useState("My first project");
  function build() { const project = createProject(name.trim() || "Untitled project", templates[kind]); setActiveProject(project.id); onOpen(); }
  return <div className="feature-page"><div className="feature-heading"><div className="code-kicker">NEXUS BUILD</div><h1>Start with a foundation.</h1><p>Choose a starter, create its files, then continue editing in Nexus Code.</p></div>
    <div className="builder-card"><div className="builder-icon"><Layers3 size={22}/></div><label>Project name<input value={name} onChange={event => setName(event.target.value)} maxLength={48}/></label><label>Starter template<select value={kind} onChange={event => setKind(event.target.value)}><option>Starter website</option><option>Python starter</option><option>JavaScript starter</option></select></label><div className="template-summary"><Code2 size={16}/><span>{templates[kind].length} starter file{templates[kind].length === 1 ? "" : "s"} · Editable in Nexus Code</span></div><button className="primary-action" onClick={build}><Rocket size={16}/> Create project and open Code</button></div>
    <p className="feature-footnote">This creates starter source files; it does not run, host or publish the application.</p></div>;
}
