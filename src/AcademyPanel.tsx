import { useState } from "react";
import { BookOpen, CheckCircle2, ChevronRight, Code2 } from "lucide-react";
import { createProject, setActiveProject, type ProjectFile } from "./project-store";
type Props = { onOpen: () => void };
const lessons = [
  { title: "Understand the project", goal: "A web page is usually built from structure, styling and behaviour.", task: "Identify what HTML, CSS and JavaScript each control.", check: "HTML describes content, CSS controls appearance, and JavaScript adds behaviour." },
  { title: "Build the structure", goal: "HTML elements give a page its structure and meaning.", task: "Create a heading, a paragraph and a button in index.html.", check: "Use semantic elements where possible and give the page a clear title." },
  { title: "Style the page", goal: "CSS rules select elements and apply visual properties.", task: "Change the page background, spacing, font and button style.", check: "Keep contrast readable and use a consistent spacing system." },
  { title: "Add interaction", goal: "JavaScript can respond to user events.", task: "Add a click event listener that updates a message on the page.", check: "Select the button, listen for click, then update a text element." },
  { title: "Review your work", goal: "A working project should be checked, not just assumed correct.", task: "Read diagnostics, test the interaction in a browser preview you control, and improve one thing.", check: "Static diagnostics help find issues but do not prove the whole app works." }
];
const lessonFiles: ProjectFile[] = [
  { name: "index.html", language: "HTML", content: "<!doctype html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><title>Academy practice</title><link rel=\"stylesheet\" href=\"styles.css\"></head>\n<body><main><h1>My learning project</h1><p id=\"message\">I am learning to build.</p><button id=\"action\">Try it</button></main><script src=\"app.js\"></script></body>\n</html>\n" },
  { name: "styles.css", language: "CSS", content: "body { font-family: system-ui, sans-serif; margin: 2rem; background: #101d2d; color: #edf7ff; }\nbutton { padding: .7rem 1rem; cursor: pointer; }\n" },
  { name: "app.js", language: "JavaScript", content: "document.querySelector(\"#action\").addEventListener(\"click\", () => {\n  document.querySelector(\"#message\").textContent = \"I added my first interaction!\";\n});\n" }
];
export default function AcademyPanel({ onOpen }: Props) {
  const [level, setLevel] = useState("Guided"); const [step, setStep] = useState(0); const [completed, setCompleted] = useState<number[]>([]); const lesson = lessons[step];
  function startProject() { const project = createProject("Academy - My first website", lessonFiles); setActiveProject(project.id); onOpen(); }
  function markDone() { setCompleted(current => current.includes(step) ? current : [...current, step]); if (step < lessons.length - 1) setStep(step + 1); }
  return <div className="feature-page"><div className="feature-heading"><div className="code-kicker">NEXUS ACADEMY</div><h1>Learn by building.</h1><p>Short lessons with a practical task at every step.</p></div>
    <div className="academy-layout"><aside className="lesson-list"><label>Learning pace<select value={level} onChange={event => setLevel(event.target.value)}><option>Beginner</option><option>Guided</option><option>Challenge</option></select></label>{lessons.map((item, index) => <button key={item.title} className={step === index ? "lesson-link active" : "lesson-link"} onClick={() => setStep(index)}><span>{completed.includes(index) ? <CheckCircle2 size={15}/> : index + 1}</span>{item.title}</button>)}</aside>
      <article className="lesson-card"><div className="lesson-progress">LESSON {step + 1} OF {lessons.length} · {completed.length} COMPLETED</div><h2>{lesson.title}</h2><p>{lesson.goal}</p><div className="lesson-task"><b>Your task</b><p>{lesson.task}</p></div><div className="lesson-task"><b>What to remember</b><p>{lesson.check}</p></div><div className="lesson-controls"><button onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>Previous</button><button className="primary-action" onClick={markDone}>{completed.includes(step) ? "Completed" : "Mark complete"} <ChevronRight size={15}/></button></div><button className="academy-code" onClick={startProject}><Code2 size={15}/> Create the lesson project in Code</button><small className="lesson-level">Selected pace: {level}. Lessons are local learning material; live AI tutoring is not connected yet.</small></article></div></div>;
}
