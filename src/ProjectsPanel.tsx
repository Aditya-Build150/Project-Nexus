import { useEffect, useState, type ChangeEvent } from "react";
import { FolderKanban, Code2, Trash2, Pencil, Clock3, Plus, Download, Upload } from "lucide-react";
import { createProject, deleteProject, loadProjects, renameProject, setActiveProject, type NexusProject, type ProjectFile } from "./project-store";
type Props = { onOpen: () => void; onCreate: () => void };

function validateProjectFiles(raw: unknown): ProjectFile[] {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 100) throw new Error("A project must contain between 1 and 100 files.");
  let total = 0;
  return raw.map((item: unknown) => {
    if (!item || typeof item !== "object") throw new Error("The project contains an invalid file entry.");
    const entry = item as Record<string, unknown>;
    const languages = ["JavaScript", "TypeScript", "Python", "HTML", "CSS"];
    if (typeof entry.name !== "string" || !/^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,79}$/.test(entry.name) || entry.name.includes("..") ||
        typeof entry.content !== "string" || typeof entry.language !== "string" || !languages.includes(entry.language)) throw new Error("The project contains an unsupported file.");
    total += entry.content.length;
    if (total > 500_000) throw new Error("The project source exceeds the 500,000 character limit.");
    return { name: entry.name, content: entry.content, language: entry.language as ProjectFile["language"] };
  });
}
export default function ProjectsPanel({ onOpen, onCreate }: Props) {
  const [projects, setProjects] = useState<NexusProject[]>(loadProjects);
  const [notice, setNotice] = useState("");
  useEffect(() => { const refresh = () => setProjects(loadProjects()); window.addEventListener("nexus-projects-updated", refresh); return () => window.removeEventListener("nexus-projects-updated", refresh); }, []);
  function open(project: NexusProject) { setActiveProject(project.id); onOpen(); }
  function exportProject(project: NexusProject) {
    const blob = new Blob([JSON.stringify({ format: "project-nexus-project", version: 1, name: project.name, files: project.files }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = project.name.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") + ".nexus.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }
  function exportBackup() {
    const backup = { format: "project-nexus-backup", version: 1, exportedAt: new Date().toISOString(), projects: projects.map(project => ({ name: project.name, files: project.files })) };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "nexus-projects-backup.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }
  async function importProject(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 1_000_000) { setNotice("Import rejected: project file must be under 1 MB."); return; }
    try {
      const value = JSON.parse(await file.text());
      if (!value || value.version !== 1) throw new Error("This is not a supported Nexus project export or backup.");
      if (value.format === "project-nexus-backup") {
        if (!Array.isArray(value.projects) || value.projects.length < 1 || value.projects.length > 100) throw new Error("A backup must contain between 1 and 100 projects.");
        const prepared: { name: string; files: ProjectFile[] }[] = value.projects.map((project: unknown) => {
          if (!project || typeof project !== "object") throw new Error("The backup contains an invalid project.");
          const entry = project as Record<string, unknown>;
          return { name: typeof entry.name === "string" ? entry.name.slice(0, 48) : "Imported project", files: validateProjectFiles(entry.files) };
        });
        const imported = prepared.map(project => createProject(project.name, project.files));
        setProjects(loadProjects());
        setNotice(imported.length + " projects restored from backup. Opening the first project.");
        setActiveProject(imported[0].id);
        onOpen();
        return;
      }
      if (value.format !== "project-nexus-project") throw new Error("This is not a supported Nexus project export.");
      const files = validateProjectFiles(value.files);
      const imported = createProject(typeof value.name === "string" ? value.name.slice(0, 48) : "Imported project", files);
      setProjects(loadProjects());
      setNotice("Project imported. Opening it in Nexus Code.");
      setActiveProject(imported.id);
      onOpen();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not import this project file.");
    }
  }
  function rename(project: NexusProject) { const value = window.prompt("Rename project", project.name); if (value && value.trim()) { renameProject(project.id, value.trim()); setNotice("Project renamed."); } }
  function remove(project: NexusProject) { if (window.confirm("Delete " + project.name + " from this device?")) { deleteProject(project.id); setNotice("Project deleted."); } }
  return <div className="feature-page"><div className="feature-heading"><div className="code-kicker">NEXUS PROJECTS</div><h1>Your work, organised.</h1><p>Projects are saved in this browser on this device.</p></div>
    <div className="feature-toolbar"><b>{projects.length} saved project{projects.length === 1 ? "" : "s"}</b><div><label className="project-import-button"><Upload size={15}/> Import project / backup<input type="file" accept=".json,application/json" onChange={importProject} hidden/></label><button onClick={exportBackup} disabled={!projects.length}><Download size={15}/> Export all</button><button onClick={onCreate}><Plus size={15}/> New project</button></div></div>
    {notice && <p className="feature-notice">{notice}</p>}
    {projects.length === 0 ? <div className="empty-projects"><FolderKanban size={30}/><h2>No projects yet</h2><p>Create a starter project or open Nexus Code to begin.</p><button onClick={onCreate}>Create your first project</button></div> :
      <div className="project-grid">{projects.map(project => <article className="project-card" key={project.id}><div className="project-card-icon"><FolderKanban size={19}/></div><h2>{project.name}</h2><p><Code2 size={13}/> {project.files.length} files</p><small><Clock3 size={12}/> Updated {new Date(project.updatedAt).toLocaleString()}</small><div className="project-card-actions"><button onClick={() => open(project)}>Open in Code</button><button aria-label="Export project" title="Export project" onClick={() => exportProject(project)}><Download size={14}/></button><button aria-label="Rename project" onClick={() => rename(project)}><Pencil size={14}/></button><button aria-label="Delete project" onClick={() => remove(project)}><Trash2 size={14}/></button></div></article>)}</div>}
    <p className="feature-footnote">Projects are stored locally in this browser. Use individual exports or Export all to back up your work and restore it on another device. Automatic cloud sync and accounts are not implemented yet.</p></div>;
}
