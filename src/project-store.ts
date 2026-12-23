export type ProjectFile = { name: string; language: "JavaScript" | "TypeScript" | "Python" | "HTML" | "CSS"; content: string };
export type NexusProject = { id: string; name: string; files: ProjectFile[]; updatedAt: string };
const KEY = "nexus-projects-v1";
function emit() { window.dispatchEvent(new Event("nexus-projects-updated")); }
export function loadProjects(): NexusProject[] {
  try { const value = JSON.parse(localStorage.getItem(KEY) || "[]"); if (Array.isArray(value)) return value.filter((item: NexusProject) => item && typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.files)); } catch { /* Ignore invalid local data. */ }
  return [];
}
export function saveProject(project: NexusProject) {
  const projects = loadProjects(); const next = { ...project, updatedAt: new Date().toISOString() }; const index = projects.findIndex(item => item.id === project.id);
  if (index < 0) projects.unshift(next); else projects[index] = next;
  localStorage.setItem(KEY, JSON.stringify(projects)); emit();
}
export function createProject(name: string, files: ProjectFile[]): NexusProject {
  const project = { id: "nexus-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8), name, files, updatedAt: new Date().toISOString() }; saveProject(project); return project;
}
export function renameProject(id: string, name: string) { const project = loadProjects().find(item => item.id === id); if (project) saveProject({ ...project, name }); }
export function deleteProject(id: string) { localStorage.setItem(KEY, JSON.stringify(loadProjects().filter(item => item.id !== id))); emit(); }
export function setActiveProject(id: string) { localStorage.setItem("nexus-active-project-id", id); }
export function getActiveProjectId() { return localStorage.getItem("nexus-active-project-id") || ""; }
