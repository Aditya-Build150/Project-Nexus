import { useEffect, useState } from "react";
import { FolderKanban, Code2, Trash2, Pencil, Clock3, Plus } from "lucide-react";
import { deleteProject, loadProjects, renameProject, setActiveProject, type NexusProject } from "./project-store";
type Props = { onOpen: () => void; onCreate: () => void };
export default function ProjectsPanel({ onOpen, onCreate }: Props) {
  const [projects, setProjects] = useState<NexusProject[]>(loadProjects);
  const [notice, setNotice] = useState("");
  useEffect(() => { const refresh = () => setProjects(loadProjects()); window.addEventListener("nexus-projects-updated", refresh); return () => window.removeEventListener("nexus-projects-updated", refresh); }, []);
  function open(project: NexusProject) { setActiveProject(project.id); onOpen(); }
  function rename(project: NexusProject) { const value = window.prompt("Rename project", project.name); if (value && value.trim()) { renameProject(project.id, value.trim()); setNotice("Project renamed."); } }
  function remove(project: NexusProject) { if (window.confirm("Delete " + project.name + " from this device?")) { deleteProject(project.id); setNotice("Project deleted."); } }
  return <div className="feature-page"><div className="feature-heading"><div className="code-kicker">NEXUS PROJECTS</div><h1>Your work, organised.</h1><p>Projects are saved in this browser on this device.</p></div>
    <div className="feature-toolbar"><b>{projects.length} saved project{projects.length === 1 ? "" : "s"}</b><button onClick={onCreate}><Plus size={15}/> New project</button></div>
    {notice && <p className="feature-notice">{notice}</p>}
    {projects.length === 0 ? <div className="empty-projects"><FolderKanban size={30}/><h2>No projects yet</h2><p>Create a starter project or open Nexus Code to begin.</p><button onClick={onCreate}>Create your first project</button></div> :
      <div className="project-grid">{projects.map(project => <article className="project-card" key={project.id}><div className="project-card-icon"><FolderKanban size={19}/></div><h2>{project.name}</h2><p><Code2 size={13}/> {project.files.length} files</p><small><Clock3 size={12}/> Updated {new Date(project.updatedAt).toLocaleString()}</small><div className="project-card-actions"><button onClick={() => open(project)}>Open in Code</button><button aria-label="Rename project" onClick={() => rename(project)}><Pencil size={14}/></button><button aria-label="Delete project" onClick={() => remove(project)}><Trash2 size={14}/></button></div></article>)}</div>}
    <p className="feature-footnote">Local browser storage only. Cloud sync, accounts and cross-device access are not implemented yet.</p></div>;
}
