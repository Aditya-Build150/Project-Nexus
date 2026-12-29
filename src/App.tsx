import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import CodeWorkspace from "./CodeWorkspace";
import ProjectsPanel from "./ProjectsPanel";
import BuildPanel from "./BuildPanel";
import AcademyPanel from "./AcademyPanel";
import ResearchPanel from "./ResearchPanel";
import MarkdownMessage from "./MarkdownMessage";
import CameraCapture from "./CameraCapture";
import AuthGate from "./AuthGate";
import { supabase } from "./lib/supabase";
const CinematicIntro = lazy(() => import("./CinematicIntro"));
import { Activity, ArrowUp, BookOpen, Camera, Code2, FolderKanban, Image, Layers3, Menu, MessageSquare, Microscope, Plus, Puzzle, Settings2, Sparkles, Terminal, X, Download, Upload, WandSparkles, Pencil } from "lucide-react";

type Section = "Chat" | "Code" | "Build" | "Research" | "Projects" | "Academy" | "Plugins";
type AttachedImage = { name: string; mimeType: string; data: string; dataUrl: string };
type Message = { role: "user" | "assistant"; content: string; image?: AttachedImage; imageNote?: string };
const CHAT_STORAGE_KEY = "nexus-chat-history-v1";
const CHAT_THEME_KEY = "nexus-chat-theme-v1";
function readChatHistory(): Message[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CHAT_STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item): item is Message =>
      item && (item.role === "user" || item.role === "assistant") &&
      typeof item.content === "string"
    ).slice(-80).map(item => ({
      role: item.role,
      content: item.content.slice(0, 12000),
      ...(typeof item.imageNote === "string" ? { imageNote: item.imageNote.slice(0, 200) } : {})
    }));
  } catch {
    return [];
  }
}
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const API_URL = import.meta.env.VITE_NEXUS_API_URL || "";
const items = [
  { name: "Chat" as const, icon: MessageSquare, hint: "Talk through ideas" },
  { name: "Code" as const, icon: Code2, hint: "Write and check code" },
  { name: "Build" as const, icon: Layers3, hint: "Create applications" },
  { name: "Research" as const, icon: Microscope, hint: "Explore a topic" },
  { name: "Projects" as const, icon: FolderKanban, hint: "Your workspace" },
  { name: "Academy" as const, icon: BookOpen, hint: "Learn by building" },
  { name: "Plugins" as const, icon: Puzzle, hint: "Extend Nexus" }
];

export default function App() {
  const [section, setSection] = useState<Section>("Chat");
  const [introSection, setIntroSection] = useState<Section | null>("Chat");
  const completeIntro = useCallback(() => setIntroSection(null), []);
  function openSection(next: Section) { setSection(next); setIntroSection(next); setMobile(false); }
  const [prompt, setPrompt] = useState("");
  const [selectedImage, setSelectedImage] = useState<AttachedImage | null>(null);
  const [showCamera, setShowCamera] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [messages, setMessages] = useState<Message[]>(readChatHistory);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [apiStatus, setApiStatus] = useState<"checking" | "ready" | "unconfigured" | "offline">("checking");
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [accessState, setAccessState] = useState<"checking" | "locked" | "ready" | "setup">("checking");
  const [accessPassword, setAccessPassword] = useState("");
  const [accessError, setAccessError] = useState("");
  const [accessBusy, setAccessBusy] = useState(false);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showPlusMenu, setShowPlusMenu] = useState(false);
  const [toolNotice, setToolNotice] = useState("");
  const [imageMode, setImageMode] = useState(false);
  const [chatTheme, setChatTheme] = useState<"midnight" | "ocean" | "light">(() => { try { return (localStorage.getItem(CHAT_THEME_KEY) as "midnight" | "ocean" | "light") || "midnight"; } catch { return "midnight"; } });

  useEffect(() => {
    try {
      const history = messages.slice(-80).map(message => ({
        role: message.role,
        content: message.content.slice(0, 12000),
        ...(message.image ? { imageNote: "Image attachment is not retained in local history. Reattach it to analyse the image again." } : message.imageNote ? { imageNote: message.imageNote } : {})
      }));
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Chat remains usable if browser storage is unavailable or full.
    }
  }, [messages]);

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
    fetch(API_URL + "/api/access-status", { credentials: "same-origin", cache: "no-store" })
      .then(async response => { if (!response.ok) throw new Error("Access status unavailable"); return response.json(); })
      .then(data => { if (active) setAccessState(!data.configured ? "setup" : data.authenticated ? "ready" : "locked"); })
      .catch(() => { if (active) setAccessState("setup"); });
    return () => { active = false; };
  }, []);

  async function unlockNexus(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessPassword || accessBusy) return;
    setAccessBusy(true);
    setAccessError("");
    try {
      const response = await fetch(API_URL + "/api/access-login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ password: accessPassword })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || "Password verification failed.");
      setAccessPassword("");
      setAccessState("ready");
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : "Could not verify the password.");
    } finally { setAccessBusy(false); }
  }

  useEffect(() => {
    if (accessState !== "ready") return;
    let active = true;
    fetch(API_URL + "/api/health", { credentials: "same-origin" })
      .then(async response => {
        if (!response.ok) throw new Error("API unavailable");
        return response.json();
      })
      .then(data => {
        if (active) setApiStatus(data.aiProvider === "not_configured" ? "unconfigured" : "ready");
      })
      .catch(() => { if (active) setApiStatus("offline"); });
    return () => { active = false; };
  }, [accessState]);


  async function createImage() {
    const value = prompt.trim();
    if (!value || busy) {
      if (!value) setToolNotice("Describe the image you want to create, then press the arrow.");
      return;
    }
    setError("");
    setToolNotice("");
    setBusy(true);
    try {
      const response = await fetch(API_URL + "/api/image-generation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: value }),
        signal: AbortSignal.timeout(120_000)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error?.message || `Image generation failed (HTTP ${response.status}).`);
      if (typeof data.image?.data !== "string" || typeof data.image?.mimeType !== "string") {
        throw new Error("The image service returned no usable image. Try a different prompt.");
      }
      const generatedImage: AttachedImage = {
        name: "Nexus generated image",
        mimeType: data.image.mimeType,
        data: data.image.data,
        dataUrl: `data:${data.image.mimeType};base64,${data.image.data}`
      };
      setMessages(current => [
        ...current,
        { role: "user", content: "Create an image: " + value },
        { role: "assistant", content: data.text || "Image generated.", image: generatedImage }
      ]);
      setPrompt("");
      setImageMode(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the image.");
    } finally {
      setBusy(false);
    }
  }

  async function send(retryExisting = false) {
    const value = prompt.trim();
    if (retryExisting && messages[messages.length - 1]?.imageNote) {
      setError("The original image is not stored in local history. Reattach the image before retrying this request.");
      return;
    }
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
      if (!supabase) throw new Error("Nexus account authentication is not configured.");
      const { data: authData, error: authError } = await supabase.auth.getSession();
      if (authError || !authData.session?.access_token) {
        throw new Error("Your Nexus session has expired. Sign in again.");
      }
      const response = await fetch(API_URL + (lastImage ? "/api/vision" : "/api/v1/chat"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + authData.session.access_token
        },
        body: JSON.stringify({
          messages: nextMessages.slice(-30).map(({ role, content }) => ({ role, content })),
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
    openSection("Chat");
    setMessages([]);
    setError("");
    setMobile(false);
  }


  if (accessState !== "ready") {
    return (
      <div className="nexus-lock-screen">
        <form className="nexus-lock-card" onSubmit={unlockNexus}>
          <div className="nexus-lock-mark"><Sparkles size={23} /></div>
          <div className="nexus-lock-kicker">PRIVATE WORKSPACE</div>
          <h1>Project Nexus</h1>
          <p>{accessState === "checking" ? "Checking secure access…" : accessState === "setup" ? "Password protection must be configured by the owner before this prototype can be opened." : "Enter the access password to open this workspace."}</p>
          {accessState === "locked" && <>
            <label htmlFor="nexus-access-password">Access password</label>
            <input id="nexus-access-password" type="password" value={accessPassword} onChange={event => setAccessPassword(event.target.value)} autoComplete="current-password" maxLength={256} placeholder="Enter password" />
            <button type="submit" disabled={!accessPassword || accessBusy}>{accessBusy ? "Verifying…" : "Unlock Nexus"}</button>
          </>}
          {accessError && <div className="nexus-lock-error" role="alert">{accessError}</div>}
          {accessState === "setup" && <div className="nexus-lock-error">Add NEXUS_ACCESS_PASSWORD and NEXUS_SESSION_SECRET to the Vercel project environment, then deploy again.</div>}
          <small>Access is verified by the Nexus server. Your password is not stored in browser code.</small>
        </form>
      </div>
    );
  }

  return (
    <AuthGate>
    <div className={"shell nexus-theme-" + chatTheme}>
      <aside className={mobile ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <div className="brandmark"><Sparkles size={19} /></div>
          <div><b>NEXUS</b><small>AI WORKSPACE</small></div>
          <button className="close" onClick={() => setMobile(false)}><X size={18} /></button>
        </div>
        <button className="new" onClick={newConversation}><Plus size={16} /> New conversation</button>
        <div className="navlabel">WORKSPACE</div>
        <nav>{items.map(({ name, icon: Icon, hint }) => (
          <button key={name} className={section === name ? "nav active" : "nav"} onClick={() => openSection(name)}>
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
          <button className="replay-intro" type="button" onClick={() => setIntroSection(section)} aria-label={"Replay " + section + " introduction"}>Replay intro</button>
          <div className="model"><span aria-hidden="true">●</span> {apiStatus === "checking" ? "Checking API…" : apiStatus === "ready" ? "AI provider ready" : apiStatus === "unconfigured" ? "API online · AI key missing" : "API offline"} <button aria-label="Appearance settings" aria-expanded={showAppearance} onClick={() => setShowAppearance(value => !value)}><Settings2 size={17} /></button>
            {showAppearance && <div className="appearance-menu"><b>Chat appearance</b><small>Choose a conversation theme</small>{(["midnight","ocean","light"] as const).map(theme => <button key={theme} className={chatTheme === theme ? "selected" : ""} onClick={() => { setChatTheme(theme); setShowAppearance(false); }}><span className={"theme-swatch " + theme}/>{theme[0].toUpperCase()+theme.slice(1)}{chatTheme === theme && <span className="theme-check">✓</span>}</button>)}</div>}</div>
        </header>
        {introSection && <Suspense fallback={<div className="cinematic-intro cinematic-loading">INITIALIZING NEXUS 3D ENGINE…</div>}><CinematicIntro section={introSection} onComplete={completeIntro} /></Suspense>}
        <section className="content">
          {section === "Plugins" ? <div className="plugins-stage"><div className="plugins-arrival"><div className="plugins-arrival-icon"><Puzzle size={24} /></div><div className="plugins-arrival-copy"><span>THE NEXUS EXTENSION HUB</span><h1>Add your plugins</h1><p>Bring your favourite tools and services into one connected workspace.</p></div><div className="plugins-arrival-mark"><Plus size={22} /></div></div><div className="plugins-stage-note">PLUGIN CONNECTIONS · READY TO BE CONFIGURED</div></div> : section === "Code" ? <CodeWorkspace key="code-workspace" /> : section === "Projects" ? <ProjectsPanel onOpen={() => openSection("Code")} onCreate={() => openSection("Build")} /> : section === "Build" ? <BuildPanel onOpen={() => openSection("Code")} /> : section === "Academy" ? <AcademyPanel onOpen={() => openSection("Code")} /> : section === "Research" ? <ResearchPanel /> : messages.length === 0 ? (
            <div className="welcome">
              <div className="eyebrow">— YOUR AI CREATION WORKSPACE —</div>
              <div className="hero"><Sparkles size={24} /></div>
              <h1>Make something<br /><em>meaningful.</em></h1>
              <p>Think, learn, code and build — with one workspace that grows with your ideas.</p>
              <div className="cards">{items.slice(1, 5).map(({ name, icon: Icon, hint }) => (
                <button key={name} onClick={() => openSection(name)}><Icon size={19} /><b>{name}</b><small>{hint}</small></button>
              ))}</div>
              <div className="note"><Activity size={15} /> Chat text is saved in this browser on this device. Image attachments are not retained in local history.</div>
            </div>
          ) : (
            <div className="conversation">
              <h2><Sparkles size={18} /> Nexus conversation</h2>
              {messages.map((message, index) => (
                <article className={message.role === "user" ? "user" : "nexus"} key={index}>
                  <b>{message.role === "user" ? "You" : "Nexus"}</b>{message.image && <img className="chat-image" src={message.image.dataUrl} alt={message.image.name} />}{message.imageNote && <small className="chat-image-note">{message.imageNote}</small>}<div className="message-body">{message.role === "assistant" ? <MarkdownMessage content={message.content} /> : <p className="plain-message">{message.content}</p>}</div>
                </article>
              ))}
              {busy && <article className="nexus"><b>Nexus</b><p>Thinking…</p></article>}
              {error && <div className="apierror"><b>Connection issue</b><p>{error}</p><button type="button" onClick={() => { void send(true); }} disabled={busy}>Retry message</button></div>}
            </div>
          )}
        </section>
        <div className="composerwrap">
          {section === "Chat" && <div className="composer">
            {toolNotice && <div className="tool-notice" role="status">{toolNotice}<button type="button" onClick={() => setToolNotice("")} aria-label="Dismiss">×</button></div>}
            {selectedImage && <div className="image-attachment"><img src={selectedImage.dataUrl} alt="Selected attachment" /><span>{selectedImage.name}</span><button type="button" aria-label="Remove image" onClick={() => setSelectedImage(null)}><X size={15} /></button></div>}
            <textarea value={prompt} onChange={event => setPrompt(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); imageMode ? createImage() : send(); } }} placeholder={imageMode ? "Describe the image you want to create..." : "Ask Nexus anything or describe what you want to build..."} />
            <div className="composer-actions">
              <input id="nexus-image-file" className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { void chooseImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
              <input id="nexus-upload-file" className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { void chooseImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
              <div className="plus-tools-wrap">
                <button type="button" className="attach-button plus-tools-trigger" aria-label="Open attachment tools" aria-expanded={showPlusMenu} onClick={() => { setShowPlusMenu(value => !value); setToolNotice(""); }}><Plus size={17} /><span>Add</span></button>
                {showPlusMenu && <div className="plus-tools-menu" role="menu" aria-label="Add to chat">
                  <label role="menuitem" className="plus-tool-item" htmlFor="nexus-image-file" onClick={() => setShowPlusMenu(false)}><Image size={17}/><span><b>Images</b><small>Choose an image from your device</small></span></label>
                  <label role="menuitem" className="plus-tool-item" htmlFor="nexus-upload-file" onClick={() => setShowPlusMenu(false)}><Upload size={17}/><span><b>Upload</b><small>Attach a supported image file</small></span></label>
                  <button type="button" role="menuitem" className="plus-tool-item" onClick={() => { setShowPlusMenu(false); setShowCamera(true); setToolNotice(""); }}><Camera size={17}/><span><b>Camera</b><small>Capture a photo</small></span></button>
                  <button type="button" role="menuitem" className="plus-tool-item" onClick={() => { setShowPlusMenu(false); openSection("Plugins"); }}><Puzzle size={17}/><span><b>Plugins</b><small>Open the extension hub</small></span></button>
                  <button type="button" role="menuitem" className="plus-tool-item" onClick={() => { setShowPlusMenu(false); setImageMode(true); setToolNotice("Image creation mode · Describe your image below, then press the arrow."); }}><WandSparkles size={17}/><span><b>Create Image</b><small>Generate an image from a prompt</small></span></button>
                  <button type="button" role="menuitem" className="plus-tool-item" onClick={() => { setShowPlusMenu(false); setToolNotice("Draw is not connected to a drawing canvas in this build yet."); }}><Pencil size={17}/><span><b>Draw</b><small>Open a drawing workspace</small></span></button>
                </div>}
              </div>
              <span><Terminal size={13} /> Nexus assistant · {busy ? "Working…" : selectedImage ? "Image understanding ready" : "Backend API"}</span>
              <div className="composer-buttons">
                <button disabled={(!prompt.trim() && !selectedImage) || busy} onClick={() => { imageMode ? void createImage() : void send(); }}><ArrowUp size={18} /></button>
              </div>
            </div>
          </div>}
          {section === "Chat" && <p className="disclaimer">Use Shift + Enter for a new line · Markdown supported</p> }
          {showCamera && <CameraCapture onCapture={file => { void chooseImage(file); }} onClose={() => setShowCamera(false)} />}
        </div>
      </main>
    </div>
    </AuthGate>
  );
}
