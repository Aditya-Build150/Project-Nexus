import { useEffect, useState, type FormEvent } from "react";
import { Bot, CheckCircle2, ChevronRight, Code2, Send } from "lucide-react";
import { createProject, setActiveProject, type ProjectFile } from "./project-store";

type Props = { onOpen: () => void };
type Pace = "Beginner" | "Guided" | "Challenge";
type AcademyProgress = { level: Pace; step: number; completed: number[]; quizPassed: number[] };

const STORAGE_KEY = "nexus-academy-progress-v1";
const lessons = [
  { title: "Understand the project", goal: "A web page combines structure, styling and behaviour.", task: "Identify what HTML, CSS and JavaScript each control.", check: "HTML describes content, CSS controls appearance, and JavaScript adds behaviour.", hint: "Think of HTML as the page skeleton, CSS as its presentation, and JavaScript as its behaviour.", quiz: { question: "Which technology controls the visual appearance of a web page?", options: ["HTML", "CSS", "JavaScript"], answer: 1, explanation: "CSS controls colours, spacing, typography and layout." } },
  { title: "Build the structure", goal: "HTML elements give a page its structure and meaning.", task: "Create a heading, a paragraph and a button in index.html.", check: "Use semantic elements where possible and give the page a clear title.", hint: "Start with a main element, then add a heading, paragraph and button inside it.", quiz: { question: "Which HTML element represents the main top-level heading?", options: ["<p>", "<h1>", "<button>"], answer: 1, explanation: "The h1 element represents the page's primary heading." } },
  { title: "Style the page", goal: "CSS rules select elements and apply visual properties.", task: "Change the page background, spacing, font and button style.", check: "Keep contrast readable and use a consistent spacing system.", hint: "Use a selector such as body or button, followed by declarations inside braces.", quiz: { question: "In CSS, what does padding change?", options: ["Space inside an element's border", "The HTML page title", "The order of JavaScript files"], answer: 0, explanation: "Padding creates space between an element's content and its border." } },
  { title: "Add interaction", goal: "JavaScript can respond to user events.", task: "Add a click event listener that updates a message on the page.", check: "Select the button, listen for click, then update a text element.", hint: "Use querySelector to find both elements, then addEventListener with the click event.", quiz: { question: "Which method registers a click handler on a button?", options: ["addEventListener", "querySelectorAll", "JSON.stringify"], answer: 0, explanation: "addEventListener attaches a function to an event such as click." } },
  { title: "Review and test", goal: "A working project should be checked, not just assumed correct.", task: "Read diagnostics, run your project and check the expected interaction.", check: "Static diagnostics help find issues but do not prove the whole app works.", hint: "Check syntax first, then verify expected behaviour in a browser.", quiz: { question: "What does a static code check tell you?", options: ["It proves the app has no bugs", "It can detect certain code issues without running the program", "It guarantees the app is secure"], answer: 1, explanation: "Static analysis finds selected patterns and errors, but it cannot prove total correctness." } },
  { title: "JavaScript variables", goal: "Variables give names to values that a program uses.", task: "Create const and let variables, then display their values in the console.", check: "Use const when you do not reassign a binding and let when reassignment is needed.", hint: "Try const projectName = 'Nexus' and let score = 0.", quiz: { question: "Which declaration is intended for a value that will not be reassigned?", options: ["const", "let", "while"], answer: 0, explanation: "const prevents reassignment of the variable binding." } },
  { title: "Functions and parameters", goal: "Functions package reusable instructions and can accept inputs.", task: "Write a function that accepts two numbers and returns their sum.", check: "A return statement sends a value back to the caller.", hint: "Try function add(a, b) { return a + b; }.", quiz: { question: "What does return do inside a function?", options: ["Repeats the function", "Sends a value back to the caller", "Creates a CSS rule"], answer: 1, explanation: "return ends the function and provides its result to the caller." } },
  { title: "Arrays and loops", goal: "Arrays store ordered collections, and loops repeat work.", task: "Create an array of three tasks and use a loop to print each one.", check: "Array indexes start at zero in JavaScript.", hint: "Use const tasks = ['read', 'code', 'review'] and a for...of loop.", quiz: { question: "What is the index of the first item in a JavaScript array?", options: ["0", "1", "-1"], answer: 0, explanation: "JavaScript arrays use zero-based indexing." } },
  { title: "Understand web APIs", goal: "An API lets software exchange data through defined requests and responses.", task: "Explain what a GET request asks a server to do and inspect a sample JSON response.", check: "Treat external data as untrusted input and handle network errors.", hint: "A GET request commonly retrieves a resource; JSON is a common data format.", quiz: { question: "What is JSON commonly used for in web APIs?", options: ["Styling web pages", "Representing structured data", "Compiling CSS"], answer: 1, explanation: "JSON represents structured data that clients and servers can exchange." } },
  { title: "Debugging and version control", goal: "Debugging isolates problems; version control records project history.", task: "Find one intentional bug, fix it, then describe why a Git commit is useful.", check: "Small changes and clear commit messages make project history easier to understand.", hint: "Reproduce the issue, inspect the relevant code, change one thing and test again.", quiz: { question: "What does a Git commit record?", options: ["A snapshot of tracked project changes", "A live website preview", "A browser password"], answer: 0, explanation: "A commit records a set of tracked changes in the repository history." } },
  { title: "Work with the DOM", goal: "The Document Object Model lets JavaScript read and update page elements.", task: "Select a heading by its ID and change its text when a button is clicked.", check: "Use specific selectors and check that an element exists before using it.", hint: "Use document.querySelector, addEventListener and textContent.", quiz: { question: "What does document.querySelector return when it finds a match?", options: ["The first matching element", "Every matching element", "A CSS stylesheet"], answer: 0, explanation: "querySelector returns the first matching element, or null if none is found." } },
  { title: "Objects and data", goal: "Objects group related values under named properties.", task: "Create a student object with a name, subject and completedLessons count, then read its properties.", check: "Use clear property names and keep related data together.", hint: "Try const student = { name: 'Asha', subject: 'Science', completedLessons: 2 }.", quiz: { question: "How do you read the name property from an object called student?", options: ["student.name", "student->name", "student(name)"], answer: 0, explanation: "Dot notation reads a named property from an object." } },
  { title: "Asynchronous JavaScript", goal: "Promises and async/await help manage work that finishes later.", task: "Write an async function that awaits a Promise and handles a possible error.", check: "Await only promise-like work and handle rejected requests with try/catch.", hint: "Use async function loadData() { try { const result = await fetch(url); } catch (error) { ... } }.", quiz: { question: "What does await do inside an async function?", options: ["Waits for a promise to settle before continuing", "Makes the whole browser stop", "Automatically fixes network errors"], answer: 0, explanation: "await pauses that async function until the promise settles; it does not block the whole browser." } },
  { title: "Handle errors safely", goal: "Good programs validate input and show useful, non-sensitive error messages.", task: "Check that a form field is not empty before processing it and show a clear message when it is.", check: "Validate at the boundary and never expose passwords, API keys or private server details in error messages.", hint: "Trim the input, check its length and display a message near the field when invalid.", quiz: { question: "Where should untrusted user input be validated?", options: ["At the point it enters the system", "Only after a failure", "It does not need validation"], answer: 0, explanation: "Validate untrusted input at system boundaries, including on the server." } },
  { title: "Plan and publish a project", goal: "A reliable release has a clear scope, tested changes and a rollback path.", task: "Write a short release checklist for one project: expected behaviour, checks, README and version-control commit.", check: "A successful build is useful evidence, but it does not replace testing the running application.", hint: "List the main user flow, one edge case, the checks to run and how you would restore the previous version.", quiz: { question: "What is a sensible step before publishing a change?", options: ["Run relevant checks and review the result", "Delete the previous version immediately", "Assume a successful compile proves everything"], answer: 0, explanation: "Run checks and review the actual behaviour before publishing; retain a way to roll back." } }
];

const lessonFiles: ProjectFile[] = [
  { name: "index.html", language: "HTML", content: "<!doctype html>\n<html lang=\"en\">\n<head><meta charset=\"UTF-8\"><title>Academy practice</title><link rel=\"stylesheet\" href=\"styles.css\"></head>\n<body><main><h1>My learning project</h1><p id=\"message\">I am learning to build.</p><button id=\"action\">Try it</button></main><script src=\"app.js\"></script></body>\n</html>\n" },
  { name: "styles.css", language: "CSS", content: "body { font-family: system-ui, sans-serif; margin: 2rem; background: #101d2d; color: #edf7ff; }\nbutton { padding: .7rem 1rem; cursor: pointer; }\n" },
  { name: "app.js", language: "JavaScript", content: "document.querySelector(\"#action\").addEventListener(\"click\", () => {\n  document.querySelector(\"#message\").textContent = \"I added my first interaction!\";\n});\n" }
];

function readProgress(): AcademyProgress {
  const fallback: AcademyProgress = { level: "Guided", step: 0, completed: [], quizPassed: [] };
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
    const rawQuizPassed: unknown = (value as Record<string, unknown>).quizPassed;
    const quizPassed = Array.isArray(rawQuizPassed) ? rawQuizPassed.filter((item): item is number => typeof item === "number" && Number.isInteger(item) && item >= 0 && item < lessons.length) : [];
    return { level, step, completed: [...new Set<number>(completed)], quizPassed: [...new Set<number>(quizPassed)] };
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
  const [quizSelection, setQuizSelection] = useState<number | null>(null);
  const [quizFeedback, setQuizFeedback] = useState("");
  const { level, step, completed } = progress;
  const lesson = lessons[step];

  useEffect(() => { setQuizSelection(null); setQuizFeedback(""); }, [step]);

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

  function checkQuiz() {
    if (quizSelection === null) {
      setQuizFeedback("Choose an answer before checking.");
      return;
    }
    if (quizSelection === lesson.quiz.answer) {
      setProgress(current => ({ ...current, quizPassed: current.quizPassed.includes(step) ? current.quizPassed : [...current.quizPassed, step] }));
      setQuizFeedback("Correct. " + lesson.quiz.explanation);
    } else {
      setQuizFeedback("Not quite. Review the lesson hint and try again.");
    }
  }

  function markDone() {
    if (!progress.quizPassed.includes(step)) {
      setQuizFeedback("Pass the knowledge check before completing this lesson.");
      return;
    }
    setProgress(current => ({
      ...current,
      completed: current.completed.includes(step) ? current.completed : [...current.completed, step],
      step: step < lessons.length - 1 ? step + 1 : step
    }));
    setQuizSelection(null);
    setQuizFeedback("");
  }

  return <div className="feature-page">
    <div className="feature-heading">
      <div className="code-kicker">NEXUS ACADEMY</div>
      <h1>Learn by building.</h1>
      <p>15 structured lessons covering web foundations, JavaScript, APIs, debugging and release practice. Your progress is saved in this browser.</p>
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
        <div className="lesson-progress">LESSON {step + 1} OF {lessons.length} · {completed.length} COMPLETED · {progress.quizPassed.length} CHECKS PASSED</div>
        <h2>{lesson.title}</h2>
        <p>{lesson.goal}</p>
        <div className="lesson-task"><b>Your task</b><p>{lesson.task}</p></div>
        {level !== "Challenge" && <div className="lesson-task"><b>{level === "Beginner" ? "Step-by-step hint" : "Hint"}</b><p>{lesson.hint}</p></div>}
        {level !== "Challenge" && <div className="lesson-task"><b>What to remember</b><p>{lesson.check}</p></div>}
        {level === "Challenge" && <small className="lesson-level">Challenge mode: try the task without hints, then use the checks in Nexus Code to review your work.</small>}
        <section className="academy-quiz">
          <div className="academy-quiz-heading"><b>Knowledge check</b><small>Pass this short check to complete the lesson.</small></div>
          <p>{lesson.quiz.question}</p>
          <div className="academy-quiz-options">{lesson.quiz.options.map((option, index) => <button type="button" key={option} className={quizSelection === index ? "selected" : ""} onClick={() => { setQuizSelection(index); setQuizFeedback(""); }}>{option}</button>)}</div>
          <div className="academy-quiz-actions"><button type="button" onClick={checkQuiz} disabled={progress.quizPassed.includes(step)}>Check answer</button>{progress.quizPassed.includes(step) && <span><CheckCircle2 size={14}/> Passed</span>}</div>
          {quizFeedback && <small className={progress.quizPassed.includes(step) ? "academy-quiz-feedback success" : "academy-quiz-feedback"}>{quizFeedback}</small>}
        </section>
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
