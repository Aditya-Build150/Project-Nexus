import { useEffect, useState } from "react";
import CodeWorkspace from "./CodeWorkspace";
import ProjectsPanel from "./ProjectsPanel";
import BuildPanel from "./BuildPanel";
import AcademyPanel from "./AcademyPanel";
import ResearchPanel from "./ResearchPanel";
import MarkdownMessage from "./MarkdownMessage";
import CameraCapture from "./CameraCapture";
import { Activity, ArrowUp, BookOpen, Camera, Code2, FolderKanban, ImagePlus, Layers3, Menu, MessageSquare, Microscope, Plus, Settings2, Sparkles, Terminal, X, Download } from "lucide-react";

type Section = "Chat" | "Code" | "Build" | "Research" | "Projects" | "Academy";
type AttachedImage = { name: string; mimeType: string; data: string; dataUrl: string };
type Message = { role: "user" | "assistant"; content: string; image?: AttachedImage };
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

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
  const [selectedImage, setSelectedImage] = useState<AttachedImage | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [apiStatus, setApiStatus] = useState<"checking" | "ready" | "unconfigured" | "offline">("checking");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    const installed = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsInstalled(installed);
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setIsInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setIsInstalled(true);
    setInstallPrompt(null);
  }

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
    const pendingImage = retryExisting ? messages[messages.length - 1]?.image : selectedImage;
    if ((!value && !pendingImage && !retryExisting) || busy) return;
    const nextMessages: Message[] = retryExisting
      ? messages
      : [...messages, { role: "user", content: value || "Please analyze this image.", ...(pendingImage ? { image: pendingImage } : {}) }];
    if (!retryExisting) {
      setMessages(nextMessages);
      setPrompt("");
    }
    setError("");
    setBusy(true);
    try {
      const lastImage = nextMessages[nextMessages.length - 1]?.image;
      const response = await fetch(API_URL + (lastImage ? "/api/vision" : "/api/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map(({ role, content }) => ({ role, content })),
          ...(lastImage ? { image: { mimeType: lastImage.mimeType, data: lastImage.data } } : {}),
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata"
        }),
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
      setSelectedImage(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not connect to the Nexus API.";
      setError(message.includes("Timeout") || message.includes("timed out")
        ? "Nexus took too long to respond. Your message is saved below; use Retry to try again."
        : message);
    } finally {
      setBusy(false);
    }
  }

  async function chooseImage(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    try {
      let uploadFile = file;
      if (file.size > 2.8 * 1024 * 1024) {
        const bitmap = await createImageBitmap(file);
        const maxDimension = 2560;
        const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(bitmap.width * scale);
        canvas.height = Math.round(bitmap.height * scale);
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Image processing is not available in this browser.");
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        let blob: Blob | null = null;
        for (const quality of [0.94, 0.9, 0.86, 0.82, 0.78]) {
          blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", quality));
          if (blob && blob.size <= 2.8 * 1024 * 1024) break;
        }
        if (!blob || blob.size > 2.8 * 1024 * 1024) throw new Error("This image is too large to upload. Choose a smaller image.");
        uploadFile = new File([blob], file.name.replace(/\\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || "");
        const data = dataUrl.includes(",") ? dataUrl.split(",")[1] : "";
        if (!data) { setError("The image could not be read. Try selecting it again."); return; }
        setSelectedImage({ name: uploadFile.name || "image", mimeType: uploadFile.type, data, dataUrl });
        setError("");
      };
      reader.onerror = () => setError("The image could not be read. Try another image.");
      reader.readAsDataURL(uploadFile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The image could not be processed.");
    }
  }

  function newConversation() {
    setShowCamera(false);
    setSelectedImage(null);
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
          {installPrompt && !isInstalled && <button className="install-app" onClick={() => { void installApp(); }}><Download size={14}/> Install app</button>}
          <div className="model"><span aria-hidden="true">●</span> {apiStatus === "checking" ? "Checking API…" : apiStatus === "ready" ? "AI provider ready" : apiStatus === "unconfigured" ? "API online · AI key missing" : "API offline"} <button aria-label="Settings"><Settings2 size={17} /></button></div>
        </header>
        <section className="content">
          {section === "Code" ? <CodeWorkspace key="code-workspace" /> : section === "Projects" ? <ProjectsPanel onOpen={() => setSection("Code")} onCreate={() => setSection("Build")} /> : section === "Build" ? <BuildPanel onOpen={() => setSection("Code")} /> : section === "Academy" ? <AcademyPanel onOpen={() => setSection("Code")} /> : section === "Research" ? <ResearchPanel /> : messages.length === 0 ? (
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
                  <b>{message.role === "user" ? "You" : "Nexus"}</b>{message.image && <img className="chat-image" src={message.image.dataUrl} alt={message.image.name} />}<div className="message-body">{message.role === "assistant" ? <MarkdownMessage content={message.content} /> : <p className="plain-message">{message.content}</p>}</div>
                </article>
              ))}
              {busy && <article className="nexus"><b>Nexus</b><p>Thinking…</p></article>}
              {error && <div className="apierror"><b>Connection issue</b><p>{error}</p><button type="button" onClick={() => { void send(true); }} disabled={busy}>Retry message</button></div>}
            </div>
          )}
        </section>
        <div className="composerwrap">
          {section === "Chat" && <div className="composer">
            {selectedImage && <div className="image-attachment"><img src={selectedImage.dataUrl} alt="Selected attachment" /><span>{selectedImage.name}</span><button type="button" aria-label="Remove image" onClick={() => setSelectedImage(null)}><X size={15} /></button></div>}
            <textarea value={prompt} onChange={event => setPrompt(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(); } }} placeholder="Ask Nexus anything or describe what you want to build..." />
            <div className="composer-actions">
              <span><Terminal size={13} /> Nexus assistant · {busy ? "Working…" : selectedImage ? "Image understanding ready" : "Backend API"}</span>
              <div className="composer-buttons">
                <input id="nexus-image-file" className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => chooseImage(event.target.files?.[0])} />
                <label className="attach-button" htmlFor="nexus-image-file" title="Upload image"><ImagePlus size={16} /><span>Image</span></label>
                <button type="button" className="attach-button" onClick={() => setShowCamera(true)} title="Open high-resolution camera"><Camera size={16} /><span>Camera</span></button>
                <button disabled={(!prompt.trim() && !selectedImage) || busy} onClick={() => { void send(); }}><ArrowUp size={18} /></button>
              </div>
            </div>
          </div>}
          {section === "Chat" && <p className="disclaimer">Use Shift + Enter for a new line · Markdown supported</p> }
          {showCamera && <CameraCapture onCapture={file => { void chooseImage(file); }} onClose={() => setShowCamera(false)} />}
        </div>
      </main>
    </div>
  );
}
