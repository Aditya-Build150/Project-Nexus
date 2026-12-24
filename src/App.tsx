import { useEffect, useState } from "react";
import CodeWorkspace from "./CodeWorkspace";
import ProjectsPanel from "./ProjectsPanel";
import BuildPanel from "./BuildPanel";
import AcademyPanel from "./AcademyPanel";
import MarkdownMessage from "./MarkdownMessage";
import { Activity, ArrowUp, BookOpen, Code2, FolderKanban, Layers3, Menu, MessageSquare, Microscope, Plus, Settings2, Sparkles, Terminal, X } from "lucide-react";

type Section = "Chat" | "Code" | "Build" | "Research" | "Projects" | "Academy";
type Message = { role: "user" | "assistant"; content: string };

const API_URL = import.meta.env.VITE_NEXUS_API_URL || "";
const items = [
  { name: "Chat" as const, icon: MessageSquare, hint: "Talk through ideas" },
  { name: "Code" as const, icon: Code2, hint: "Write and check code" },
  { name: "Build" as const, icon: Layers3, hint: "Create applications" },
  { name: "Research" as const, icon: Microscope, hint: "Explore a topic" },
  { name: "Projects" as const, icon: FolderKanban, hint: "Your workspace" },
  { name: "Academy" as const, icon: BookOpen, hint: "Learn by building" }
];

export default function App() {
  const [section, setSection] = useState<Section>("Chat");
  const [prompt, setPrompt] = useState("");
  const [mobile, setMobile] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [apiStatus, setApiStatus] = useState<"checking" | "ready" | "unconfigured" | "offline">("checking");

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/api/health`)
      .then(async response => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json();
      })
      .then(data => {
        if (active) setApiStatus(data.aiProvider === "not_configured" ? "unconfigured" : "ready");
      })
      .catch(() => { if (active) setApiStatus("offline"); });
    return () => { active = false; };
  }, []);

  async function send(retryExisting = false) {
    const value = prompt.trim();
    if ((!value && !retryExisting) || busy) return;
    const nextMessages: Message[] = retryExisting
      ? messages
      : [...messages, { role: "user", content: value }];
    if (!retryExisting) {
      setMessages(nextMessages);
      setPrompt("");
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch(API_URL + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata" }),
        signal: AbortSignal.timeout(65_000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error?.message || `Nexus request failed (HTTP ${response.status}).`);
      }
      if (typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("The API returned an empty response.");
      }
      setMessages(current => [...current, { role: "assistant", content: data.reply }]);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not connect to the Nexus API.";
      setError(message.includes("Timeout") || message.includes("timed out")
        ? "Nexus took too long to respond. Your message is saved below; use Retry to try again."
        : message);
    } finally {
      setBusy(false);
    }
  }

  function newConversation() {
    setSection("Chat");
    setMessages([]);
    setError("");
    setMobile(false);
  }

  return (
    <div className="shell">
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <div className="brandmark"><Sparkles size={19} /></div>
          <div><b>NEXUS</b><small>AI WORKSPACE</small></div>
          <button className="close" onClick={() => setMobile(false)}><X size={18} /></button>
        </div>
        <button className="new" onClick={newConversation}><Plus size={16} /> New conversation</button>
        <div className="navlabel">WORKSPACE</div>
        <nav>{items.map(({ name, icon: Icon, hint }) => (
          <button key={name} className={section === name ? "nav active" : "nav"} onClick={() => { setSection(name); setMobile(false); }}>
            <Icon size={18} /><span>{name}</span><small>{hint}</small>
          </button>
        ))}</nav>
        <div className="sidefoot"><i /><div><b>Nexus Core</b><small>Prototype · v0.2</small></div></div>
      </aside>
      <main>
        <header>
          <button className="hamb" onClick={() => setMobile(true)}><Menu size={20} /></button>
          <div className="crumb">Workspace <span>/</span> <b>{section}</b></div>
          <div className="model"><span aria-hidden="true">●</span> {apiStatus === "checking" ? "Checking API…" : apiStatus === "ready" ? "AI provider ready" : apiStatus === "unconfigured" ? "API online · AI key missing" : "API offline"} <button aria-label="Settings"><Settings2 size={17} /></button></div>
        </header>
        <section className="content">
          {section === "Code" ? <CodeWorkspace key="code-workspace" /> : section === "Projects" ? <ProjectsPanel onOpen={() => setSection("Code")} onCreate={() => setSection("Build")} /> : section === "Build" ? <BuildPanel onOpen={() => setSection("Code")} /> : section === "Academy" ? <AcademyPanel onOpen={() => setSection("Code")} /> : section === "Research" ? <div className="feature-page"><div className="feature-heading"><div className="code-kicker">NEXUS RESEARCH</div><h1>Research workspace.</h1><p>Research tools and source-backed reports are planned for a later milestone.</p></div><div className="empty-projects"><Microscope size={30}/><h2>Coming in a later milestone</h2><p>This section is not connected to live web research yet.</p></div></div> : messages.length === 0 ? (
            <div className="welcome">
              <div className="eyebrow">— YOUR AI CREATION WORKSPACE —</div>
              <div className="hero"><Sparkles size={24} /></div>
              <h1>Make something<br /><em>meaningful.</em></h1>
              <p>Think, learn, code and build — with one workspace that grows with your ideas.</p>
              <div className="cards">{items.slice(1, 5).map(({ name, icon: Icon, hint }) => (
                <button key={name} onClick={() => setSection(name)}><Icon size={19} /><b>{name}</b><small>{hint}</small></button>
              ))}</div>
              <div className="note"><Activity size={15} /> Nexus chat now sends requests to its backend API.</div>
            </div>
          ) : (
            <div className="conversation">
              <h2><Sparkles size={18} /> Nexus conversation</h2>
              {messages.map((message, index) => (
                <article className={message.role === "user" ? "user" : "nexus"} key={index}>
                  <b>{message.role === "user" ? "You" : "Nexus"}</b><div className="message-body">{message.role === "assistant" ? <MarkdownMessage content={message.content} /> : <p className="plain-message">{message.content}</p>}</div>
                </article>
              ))}
              {busy && <article className="nexus"><b>Nexus</b><p>Thinking…</p></article>}
              {error && <div className="apierror"><b>Connection issue</b><p>{error}</p><button type="button" onClick={() => { void send(true); }} disabled={busy}>Retry message</button></div>}
            </div>
          )}
        </section>
        <div className="composerwrap">
          {section === "Chat" && <div className="composer">
            <textarea value={prompt} onChange={event => setPrompt(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder="Ask Nexus anything or describe what you want to build..." />
            <div><span><Terminal size={13} /> Nexus assistant · {busy ? "Working…" : "Backend API"}</span><button disabled={!prompt.trim() || busy} onClick={() => { void send(); }}><ArrowUp size={18} /></button></div>
          </div>}
          {section === "Chat" && <p className="disclaimer">Use Shift + Enter for a new line · Markdown supported</p> }
        </div>
      </main>
    </div>
  );
}
