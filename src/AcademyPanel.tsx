import { useEffect, useState, type FormEvent } from "react";
import { Bot, CheckCircle2, ChevronRight, Code2, Send } from "lucide-react";
import { createProject, setActiveProject, type ProjectFile } from "./project-store";

type Props = { onOpen: () => void };
type Pace = "Beginner" | "Guided" | "Challenge";
type AcademyProgress = { level: Pace; step: number; completed: number[] };

const STORAGE_KEY = "nexus-academy-progress-v1";
const lessons = [
  { title: "Understand the project", goal: "A web page is usually built from structure, styling and behaviour.", task: "Identify what HTML, CSS and JavaScript each control.", check: "HTML describes content, CSS controls appearance, and JavaScript adds behaviour.", hint: "Think of HTML as the page skeleton, CSS as its presentation, and JavaScript as its behaviour." },
  { title: "Build the structure", goal: "HTML elements give a page its structure and meaning.", task: "Create a heading, a paragraph and a button in index.html.", check: "Use semantic elements where possible and give the page a clear title.", hint: "Start with a main element, then add a heading, paragraph and button inside it." },
  { title: "Style the page", goal: "CSS rules select elements and apply visual properties.", task: "Change the page background, spacing, font and button style.", check: "Keep contrast readable and use a consistent spacing system.", hint: "Use a selector such as body or button, followed by declarations inside braces." },
  { title: "Add interaction", goal: "JavaScript can respond to user events.", task: "Add a click event listener that updates a message on the page.", check: "Select the button, listen for click, then update a text element.", hint: "Use querySelector to find both elements, then addEventListener with the click event." },
  { title: "Review your work", goal: "A working project should be checked, not just assumed correct.", task: "Read diagnostics, test the interaction in a browser preview you control, and improve one thing.", check: "Static diagnostics help find issues but do not prove the whole app works.", hint: "Check syntax first, then verify the expected behaviour in a real browser." }
];

const lessonFiles: ProjectFile[] = [
  { name: "index.html", language: "HTML", content: "<!doctype html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><title>Academy practice</title><link rel=\"stylesheet\" href=\"styles.css\"></head>\n<body><main><h1>My learning project</h1><p id=\"message\">I am learning to build.</p><button id=\"action\">Try it</button></main><script src=\"app.js\"></script></body>\n</html>\n" },
  { name: "styles.css", language: "CSS", content: "body { font-family: system-ui, sans-serif; margin: 2rem; background: #101d2d; color: #edf7ff; }\nbutton { padding: .7rem 1rem; cursor: pointer; }\n" },
  { name: "app.js", language: "JavaScript", content: "document.querySelector(\"#action\").addEventListener(\"click\", () => {\n  document.querySelector(\"#message\").textContent = \"I added my first interaction!\";\n});\n" }
];

function readProgress(): AcademyProgress {
  const fallback: AcademyProgress = { level: "Guided", step: 0, completed: [] };
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!value || typeof value !== "object") return fallback;
    const level: Pace = ["Beginner", "Guided", "Challenge"].includes(value.level) ? value.level : "Guided";
    const step = Number.isInteger(value.step) ? Math.min(lessons.length - 1, Math.max(0, value.step)) : 0;
    const rawCompleted: unknown = (value as Record<string, unknown>).completed;
    const completed: number[] = [];
    if (Array.isArray(rawCompleted)) {
      for (const item of rawCompleted as unknown[]) {
        if (typeof item === "number" && Number.isInteger(item) && item >= 0 && item < lessons.length) {
          completed.push(item);
        }
      }
    }
    return { level, step, completed: [...new Set<number>(completed)] };
  } catch {
    return fallback;
  }
}

export default function AcademyPanel({ onOpen }: Props) {
  const [progress, setProgress] = useState<AcademyProgress>(readProgress);
  const [tutorInput, setTutorInput] = useState("");
  const [tutorBusy, setTutorBusy] = useState(false);
  const [tutorError, setTutorError] = useState("");
  const [tutorMessages, setTutorMessages] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const { level, step, completed } = progress;
  const lesson = lessons[step];

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Academy remains usable if browser storage is unavailable or full.
    }
  }, [progress]);

  function startProject() {
    const project = createProject("Academy - My first website", lessonFiles);
    setActiveProject(project.id);
    onOpen();
  }

  async function askTutor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = tutorInput.trim();
    if (!question || tutorBusy) return;
    const context = "You are Nexus Academy, a patient programming tutor. Teach step by step, ask guiding questions when useful, explain errors clearly, and do not claim code was executed unless a runtime result is provided. Current lesson: " + lesson.title + ". Goal: " + lesson.goal + ". Task: " + lesson.task + ".";
    const next = [...tutorMessages, { role: "user" as const, content: question }];
    setTutorMessages(next);
    setTutorInput("");
    setTutorBusy(true);
    setTutorError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: context }, ...next], timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata" })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error(data.error?.message || "The Academy tutor could not respond.");
      }
      setTutorMessages(current => [...current, { role: "assistant", content: data.reply }]);
    } catch (error) {
      setTutorError(error instanceof Error ? error.message : "Could not reach the Academy tutor.");
    } finally {
      setTutorBusy(false);
    }
  }

  function markDone() {
    setProgress(current => ({
      ...current,
      completed: current.completed.includes(step) ? current.completed : [...current.completed, step],
      step: step < lessons.length - 1 ? step + 1 : step
    }));
  }

  return <div className="feature-page">
    <div className="feature-heading">
      <div className="code-kicker">NEXUS ACADEMY</div>
      <h1>Learn by building.</h1>
      <p>Short lessons with a practical task at every step. Your progress is saved in this browser.</p>
    </div>
    <div className="academy-layout">
      <aside className="lesson-list">
        <label>Learning pace
          <select value={level} onChange={event => setProgress(current => ({ ...current, level: event.target.value as Pace }))}>
            <option>Beginner</option><option>Guided</option><option>Challenge</option>
          </select>
        </label>
        {lessons.map((item, index) => <button key={item.title} className={step === index ? "lesson-link active" : "lesson-link"} onClick={() => setProgress(current => ({ ...current, step: index }))}>
          <span>{completed.includes(index) ? <CheckCircle2 size={15}/> : index + 1}</span>{item.title}
        </button>)}
      </aside>
      <article className="lesson-card">
        <div className="lesson-progress">LESSON {step + 1} OF {lessons.length} · {completed.length} COMPLETED</div>
        <h2>{lesson.title}</h2>
        <p>{lesson.goal}</p>
        <div className="lesson-task"><b>Your task</b><p>{lesson.task}</p></div>
        {level !== "Challenge" && <div className="lesson-task"><b>{level === "Beginner" ? "Step-by-step hint" : "Hint"}</b><p>{lesson.hint}</p></div>}
        {level !== "Challenge" && <div className="lesson-task"><b>What to remember</b><p>{lesson.check}</p></div>}
        {level === "Challenge" && <small className="lesson-level">Challenge mode: try the task without hints, then use the checks in Nexus Code to review your work.</small>}
        <section className="academy-tutor">
          <div className="academy-tutor-heading"><Bot size={17}/><div><b>Ask the AI tutor</b><small>Questions are answered using this lesson as context.</small></div></div>
          {tutorMessages.length > 0 && <div className="academy-tutor-thread">{tutorMessages.map((message,index)=><div className={message.role === "assistant" ? "academy-tutor-message assistant" : "academy-tutor-message user"} key={index}><b>{message.role === "assistant" ? "Nexus" : "You"}</b><p>{message.content}</p></div>)}</div>}
          {tutorError && <p className="apierror">{tutorError}</p>}
          <form onSubmit={askTutor}><input value={tutorInput} onChange={event => setTutorInput(event.target.value)} maxLength={1200} placeholder="Ask about this lesson…" aria-label="Ask the Academy tutor" /><button type="submit" disabled={!tutorInput.trim() || tutorBusy}><Send size={14}/>{tutorBusy ? "Thinking…" : "Ask"}</button></form>
        </section>
        <div className="lesson-controls">
          <button onClick={() => setProgress(current => ({ ...current, step: Math.max(0, current.step - 1) }))} disabled={step === 0}>Previous</button>
          <button className="primary-action" onClick={markDone}>{completed.includes(step) ? (step === lessons.length - 1 ? "Completed" : "Continue") : "Mark complete"} <ChevronRight size={15}/></button>
        </div>
        <button className="academy-code" onClick={startProject}><Code2 size={15}/> Create the lesson project in Code</button>
        <small className="lesson-level">Selected pace: {level}. Lesson progress is stored locally on this device. AI tutoring requires the configured server-side provider.</small>
      </article>
    </div>
  </div>;
}
