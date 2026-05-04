"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { getErrorMessage } from "@/shared/api/errors";
import { formatDateTime } from "@/shared/utils/format";
import type { Project, ProjectDetail, ProjectFilters, ProjectHealth, ProjectMember, ProjectPriority, ProjectStatus } from "../api/projects.api";
import { useProject, useProjectLabels, useProjects } from "../hooks/use-projects";
import { useProjectActions } from "../hooks/use-project-actions";
import { CreateProjectForm } from "./create-project-form";

const statusColumns: ProjectStatus[] = ["ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"];
const priorities: Array<ProjectPriority | "ALL"> = ["ALL", "LOW", "MEDIUM", "HIGH", "URGENT"];
const statuses: Array<ProjectStatus | "ALL"> = ["ALL", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"];

export function ProjectHub() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const selectedProjectId = searchParams.get("project");
  const [view, setView] = useState<"table" | "board">("table");
  const [filters, setFilters] = useState<ProjectFilters>({
    status: "ALL",
    priority: "ALL",
    sort: "updated_desc"
  });

  const projectsQuery = useProjects(filters);
  const labelsQuery = useProjectLabels();
  const projects = projectsQuery.data?.items ?? [];
  const stats = projectsQuery.data?.stats;

  const labelOptions = labelsQuery.data?.items ?? [];
  const visibleProjectsByStatus = useMemo(() => groupByStatus(projects), [projects]);

  const selectProject = (projectId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("project", projectId);
    router.replace(`${pathname}?${params.toString()}`);
  };

  const closeProject = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("project");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  };

  return (
    <div className="grid gap-5">
      <section className="grid gap-4 md:grid-cols-4">
        <ProjectMetric label="Active" value={stats?.active ?? 0} detail="Open workspaces" />
        <ProjectMetric label="At risk" value={stats?.at_risk ?? 0} detail="Needs attention" tone="amber" />
        <ProjectMetric label="Blocked" value={stats?.blocked ?? 0} detail="Operational blockers" tone="rose" />
        <ProjectMetric label="Archived" value={stats?.archived ?? 0} detail="Closed archive" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[360px_1fr]">
        <Card>
          <CardHeader>
            <div>
              <h2 className="text-base font-black text-[#10283f]">Create project</h2>
              <p className="mt-1 text-sm text-[#5b6773]">Tenant-scoped work with limits, activity and audit trail.</p>
            </div>
          </CardHeader>
          <CardContent>
            <CreateProjectForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-base font-black text-[#10283f]">Operations hub</h2>
                <p className="mt-1 text-sm text-[#5b6773]">Search, triage, update and archive tenant projects.</p>
              </div>
              <div className="grid grid-cols-2 rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-1 text-sm font-bold">
                <button
                  className={view === "table" ? "rounded bg-white px-3 py-2 text-[#10283f] shadow-sm" : "px-3 py-2 text-[#5b6773]"}
                  onClick={() => setView("table")}
                  type="button"
                >
                  Table
                </button>
                <button
                  className={view === "board" ? "rounded bg-white px-3 py-2 text-[#10283f] shadow-sm" : "px-3 py-2 text-[#5b6773]"}
                  onClick={() => setView("board")}
                  type="button"
                >
                  Board
                </button>
              </div>
            </div>
            <ProjectToolbar filters={filters} labels={labelOptions.map((label) => label.name)} onChange={setFilters} />
          </CardHeader>
          <CardContent>
            {projectsQuery.isLoading ? (
              <div className="flex min-h-64 items-center justify-center">
                <Spinner />
              </div>
            ) : projectsQuery.isError ? (
              <Alert tone="error">{getErrorMessage(projectsQuery.error)}</Alert>
            ) : projects.length === 0 ? (
              <EmptyState title="No projects match this view" description="Adjust filters or create a new project for this workspace." />
            ) : view === "table" ? (
              <ProjectTable projects={projects} onSelectProject={selectProject} />
            ) : (
              <ProjectBoard projectsByStatus={visibleProjectsByStatus} onSelectProject={selectProject} />
            )}
          </CardContent>
        </Card>
      </section>

      <ProjectDetailDrawer projectId={selectedProjectId} onClose={closeProject} />
    </div>
  );
}

function ProjectToolbar({ filters, labels, onChange }: { filters: ProjectFilters; labels: string[]; onChange: (filters: ProjectFilters) => void }) {
  return (
    <div className="grid gap-3 lg:grid-cols-[1.4fr_0.8fr_0.8fr_0.8fr_0.8fr]">
      <Input placeholder="Search projects" value={filters.search ?? ""} onChange={(event) => onChange({ ...filters, search: event.target.value })} />
      <Select value={filters.status ?? "ALL"} onChange={(event) => onChange({ ...filters, status: event.target.value as ProjectFilters["status"] })}>
        {statuses.map((status) => (
          <option key={status} value={status}>
            {status === "ALL" ? "All statuses" : status}
          </option>
        ))}
      </Select>
      <Select value={filters.priority ?? "ALL"} onChange={(event) => onChange({ ...filters, priority: event.target.value as ProjectFilters["priority"] })}>
        {priorities.map((priority) => (
          <option key={priority} value={priority}>
            {priority === "ALL" ? "All priorities" : priority}
          </option>
        ))}
      </Select>
      <Select value={filters.label ?? ""} onChange={(event) => onChange({ ...filters, label: event.target.value })}>
        <option value="">All labels</option>
        {labels.map((label) => (
          <option key={label} value={label}>
            {label}
          </option>
        ))}
      </Select>
      <Select value={filters.sort ?? "updated_desc"} onChange={(event) => onChange({ ...filters, sort: event.target.value as ProjectFilters["sort"] })}>
        <option value="updated_desc">Recently updated</option>
        <option value="created_desc">Newest</option>
        <option value="due_asc">Due soon</option>
        <option value="priority_desc">Priority</option>
        <option value="name_asc">Name</option>
      </Select>
    </div>
  );
}

function ProjectTable({ projects, onSelectProject }: { projects: Project[]; onSelectProject: (projectId: string) => void }) {
  return (
    <div className="overflow-x-auto rounded-md border border-[#d8d6cf]">
      <table className="min-w-[760px] w-full border-collapse bg-white text-sm">
        <thead className="bg-[#f7f7f4] text-left text-[#5b6773]">
          <tr>
            <th className="px-4 py-3 font-bold">Project</th>
            <th className="px-4 py-3 font-bold">Status</th>
            <th className="px-4 py-3 font-bold">Priority</th>
            <th className="px-4 py-3 font-bold">Health</th>
            <th className="px-4 py-3 font-bold">Tasks</th>
            <th className="px-4 py-3 font-bold">Due</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e4e1d8]">
          {projects.map((project) => (
            <tr key={project.id} className="cursor-pointer transition hover:bg-[#faf9f6]" onClick={() => onSelectProject(project.id)}>
              <td className="px-4 py-3">
                <p className="font-black text-[#10283f]">{project.name}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {project.labels.map((label) => (
                    <Badge key={label.id} tone="slate">
                      {label.name}
                    </Badge>
                  ))}
                </div>
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={project.status} />
              </td>
              <td className="px-4 py-3">
                <PriorityBadge priority={project.priority} />
              </td>
              <td className="px-4 py-3">
                <HealthBadge health={project.health} />
              </td>
              <td className="px-4 py-3 text-[#5b6773]">
                {project.task_counts?.done ?? 0}/{project.task_counts?.total ?? 0}
              </td>
              <td className="px-4 py-3 text-[#5b6773]">{project.due_date ? formatDateTime(project.due_date) : "No due date"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProjectBoard({ projectsByStatus, onSelectProject }: { projectsByStatus: Record<ProjectStatus, Project[]>; onSelectProject: (projectId: string) => void }) {
  return (
    <div className="grid gap-3 xl:grid-cols-4">
      {statusColumns.map((status) => (
        <div key={status} className="rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-3">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-black text-[#10283f]">{status}</h3>
            <Badge tone="slate">{projectsByStatus[status]?.length ?? 0}</Badge>
          </div>
          <div className="grid gap-3">
            {(projectsByStatus[status] ?? []).map((project) => (
              <button
                key={project.id}
                className="rounded-md border border-[#d8d6cf] bg-white p-4 text-left shadow-[0_1px_0_rgba(16,40,63,0.05)] transition hover:border-[#21384f]"
                onClick={() => onSelectProject(project.id)}
                type="button"
              >
                <p className="font-black text-[#10283f]">{project.name}</p>
                <div className="mt-3 flex flex-wrap gap-1">
                  <PriorityBadge priority={project.priority} />
                  <HealthBadge health={project.health} />
                </div>
                <p className="mt-3 text-xs font-semibold text-[#6a7480]">
                  {project.task_counts?.done ?? 0}/{project.task_counts?.total ?? 0} tasks
                </p>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function ProjectDetailDrawer({ projectId, onClose }: { projectId: string | null; onClose: () => void }) {
  const projectQuery = useProject(projectId);

  if (!projectId) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#10283f]/25">
      <button aria-label="Close project detail" className="hidden flex-1 cursor-default md:block" onClick={onClose} type="button" />
      <aside className="h-full w-full overflow-y-auto border-l border-[#d8d6cf] bg-[#fdfdfb] p-4 shadow-2xl md:max-w-2xl md:p-6">
        {projectQuery.isLoading ? (
          <div className="flex min-h-80 items-center justify-center">
            <Spinner />
          </div>
        ) : projectQuery.isError ? (
          <Alert tone="error">{getErrorMessage(projectQuery.error)}</Alert>
        ) : projectQuery.data ? (
          <ProjectDetailContent detail={projectQuery.data} onClose={onClose} />
        ) : null}
      </aside>
    </div>
  );
}

function ProjectDetailContent({ detail, onClose }: { detail: ProjectDetail; onClose: () => void }) {
  const { project, tasks, notes, members, activity } = detail;
  const actions = useProjectActions(project.id);
  const [editProject, setEditProject] = useState({
    name: project.name,
    description: project.description,
    status: project.status,
    priority: project.priority,
    health: project.health,
    due_date: project.due_date?.slice(0, 10) ?? "",
    labels: project.labels.map((label) => label.name).join(", ")
  });
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newNote, setNewNote] = useState("");
  const [newMember, setNewMember] = useState<{ user_id: string; role: ProjectMember["role"] }>({ user_id: "", role: "CONTRIBUTOR" });

  useEffect(() => {
    setEditProject({
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      health: project.health,
      due_date: project.due_date?.slice(0, 10) ?? "",
      labels: project.labels.map((label) => label.name).join(", ")
    });
  }, [project]);

  const mutationError =
    actions.updateProject.error ??
    actions.archiveProject.error ??
    actions.restoreProject.error ??
    actions.createTask.error ??
    actions.updateTask.error ??
    actions.createNote.error ??
    actions.addMember.error;

  return (
    <div className="grid gap-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.18em] text-[#f5a623]">Project detail</p>
          <h2 className="mt-2 text-2xl font-black tracking-tight text-[#10283f]">{project.name}</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <StatusBadge status={project.status} />
            <PriorityBadge priority={project.priority} />
            <HealthBadge health={project.health} />
          </div>
        </div>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>

      {mutationError ? <Alert tone="error">{getErrorMessage(mutationError)}</Alert> : null}

      <Card>
        <CardHeader>
          <h3 className="text-sm font-black text-[#10283f]">Metadata</h3>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              actions.updateProject.mutate({
                ...editProject,
                labels: editProject.labels
                  .split(",")
                  .map((label) => label.trim())
                  .filter(Boolean)
              });
            }}
          >
            <FormField id="detail-name" label="Name">
              <Input id="detail-name" value={editProject.name} onChange={(event) => setEditProject({ ...editProject, name: event.target.value })} />
            </FormField>
            <FormField id="detail-description" label="Description">
              <Input
                id="detail-description"
                value={editProject.description}
                onChange={(event) => setEditProject({ ...editProject, description: event.target.value })}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="detail-status" label="Status">
                <Select id="detail-status" value={editProject.status} onChange={(event) => setEditProject({ ...editProject, status: event.target.value as ProjectStatus })}>
                  {statusColumns.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField id="detail-priority" label="Priority">
                <Select id="detail-priority" value={editProject.priority} onChange={(event) => setEditProject({ ...editProject, priority: event.target.value as ProjectPriority })}>
                  {priorities
                    .filter((priority) => priority !== "ALL")
                    .map((priority) => (
                      <option key={priority} value={priority}>
                        {priority}
                      </option>
                    ))}
                </Select>
              </FormField>
              <FormField id="detail-health" label="Health">
                <Select id="detail-health" value={editProject.health} onChange={(event) => setEditProject({ ...editProject, health: event.target.value as ProjectHealth })}>
                  <option value="ON_TRACK">ON_TRACK</option>
                  <option value="AT_RISK">AT_RISK</option>
                  <option value="BLOCKED">BLOCKED</option>
                </Select>
              </FormField>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="detail-due-date" label="Due date">
                <Input id="detail-due-date" type="date" value={editProject.due_date} onChange={(event) => setEditProject({ ...editProject, due_date: event.target.value })} />
              </FormField>
              <FormField id="detail-labels" label="Labels">
                <Input id="detail-labels" value={editProject.labels} onChange={(event) => setEditProject({ ...editProject, labels: event.target.value })} />
              </FormField>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="submit" isLoading={actions.updateProject.isPending}>
                Save changes
              </Button>
              {project.status === "ARCHIVED" ? (
                <Button type="button" variant="secondary" onClick={() => actions.restoreProject.mutate()} isLoading={actions.restoreProject.isPending}>
                  Restore
                </Button>
              ) : (
                <Button type="button" variant="secondary" onClick={() => actions.archiveProject.mutate()} isLoading={actions.archiveProject.isPending}>
                  Archive
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-black text-[#10283f]">Checklist</h3>
        </CardHeader>
        <CardContent className="grid gap-4">
          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!newTaskTitle.trim()) {
                return;
              }
              actions.createTask.mutate({ title: newTaskTitle }, { onSuccess: () => setNewTaskTitle("") });
            }}
          >
            <Input placeholder="Add task" value={newTaskTitle} onChange={(event) => setNewTaskTitle(event.target.value)} />
            <Button type="submit" isLoading={actions.createTask.isPending}>
              Add
            </Button>
          </form>
          <div className="grid gap-2">
            {tasks.length === 0 ? (
              <p className="text-sm text-[#6a7480]">No tasks yet.</p>
            ) : (
              tasks.map((task) => (
                <label key={task.id} className="flex items-center gap-3 rounded-md border border-[#d8d6cf] bg-white px-3 py-2 text-sm">
                  <input
                    checked={task.status === "DONE"}
                    onChange={() => actions.updateTask.mutate({ taskId: task.id, input: { status: task.status === "DONE" ? "TODO" : "DONE" } })}
                    type="checkbox"
                  />
                  <span className={task.status === "DONE" ? "text-[#6a7480] line-through" : "font-semibold text-[#10283f]"}>{task.title}</span>
                </label>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-black text-[#10283f]">Notes</h3>
        </CardHeader>
        <CardContent className="grid gap-4">
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!newNote.trim()) {
                return;
              }
              actions.createNote.mutate({ body: newNote }, { onSuccess: () => setNewNote("") });
            }}
          >
            <textarea
              className="min-h-24 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-teal focus:ring-2 focus:ring-teal/15"
              placeholder="Write an internal note"
              value={newNote}
              onChange={(event) => setNewNote(event.target.value)}
            />
            <Button className="justify-self-start" type="submit" isLoading={actions.createNote.isPending}>
              Add note
            </Button>
          </form>
          <div className="grid gap-3">
            {notes.length === 0 ? (
              <p className="text-sm text-[#6a7480]">No notes yet.</p>
            ) : (
              notes.map((note) => (
                <div key={note.id} className="rounded-md border border-[#d8d6cf] bg-[#f7f7f4] p-3">
                  <p className="text-sm leading-6 text-[#10283f]">{note.body}</p>
                  <p className="mt-2 text-xs text-[#6a7480]">{formatDateTime(note.created_at)}</p>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h3 className="text-sm font-black text-[#10283f]">Members</h3>
          </CardHeader>
          <CardContent className="grid gap-3">
            <form
              className="grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                if (!newMember.user_id.trim()) {
                  return;
                }
                actions.addMember.mutate(newMember, { onSuccess: () => setNewMember({ user_id: "", role: "CONTRIBUTOR" }) });
              }}
            >
              <Input placeholder="User id" value={newMember.user_id} onChange={(event) => setNewMember({ ...newMember, user_id: event.target.value })} />
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Select value={newMember.role} onChange={(event) => setNewMember({ ...newMember, role: event.target.value as ProjectMember["role"] })}>
                  <option value="OWNER">Owner</option>
                  <option value="CONTRIBUTOR">Contributor</option>
                  <option value="VIEWER">Viewer</option>
                </Select>
                <Button type="submit" isLoading={actions.addMember.isPending}>
                  Add
                </Button>
              </div>
            </form>
            {members.length === 0 ? (
              <p className="text-sm text-[#6a7480]">No members assigned.</p>
            ) : (
              members.map((member) => (
                <div key={member.user_id} className="flex items-center justify-between rounded-md border border-[#d8d6cf] px-3 py-2 text-sm">
                  <span className="truncate text-[#10283f]">{member.user_id}</span>
                  <Badge tone="slate">{member.role}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h3 className="text-sm font-black text-[#10283f]">Activity</h3>
          </CardHeader>
          <CardContent className="grid gap-3">
            {activity.length === 0 ? (
              <p className="text-sm text-[#6a7480]">No activity yet.</p>
            ) : (
              activity.map((item) => (
                <div key={item.id} className="border-l-2 border-[#f5a623] pl-3">
                  <p className="text-sm font-black text-[#10283f]">{item.action}</p>
                  <p className="mt-1 text-xs text-[#6a7480]">{formatDateTime(item.occurred_at)}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function ProjectMetric({ label, value, detail, tone = "slate" }: { label: string; value: number; detail: string; tone?: "slate" | "amber" | "rose" }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-[#5b6773]">{label}</p>
          <Badge tone={tone}>{detail}</Badge>
        </div>
        <p className="mt-4 text-3xl font-black text-[#10283f]">{value}</p>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: ProjectStatus }) {
  const tone = status === "ACTIVE" ? "teal" : status === "ARCHIVED" ? "slate" : status === "COMPLETED" ? "teal" : "amber";
  return <Badge tone={tone}>{status}</Badge>;
}

function PriorityBadge({ priority }: { priority: ProjectPriority }) {
  const tone = priority === "URGENT" || priority === "HIGH" ? "rose" : priority === "MEDIUM" ? "amber" : "slate";
  return <Badge tone={tone}>{priority}</Badge>;
}

function HealthBadge({ health }: { health: ProjectHealth }) {
  const tone = health === "BLOCKED" ? "rose" : health === "AT_RISK" ? "amber" : "teal";
  return <Badge tone={tone}>{health}</Badge>;
}

function groupByStatus(projects: Project[]) {
  return projects.reduce<Record<ProjectStatus, Project[]>>(
    (groups, project) => {
      groups[project.status].push(project);
      return groups;
    },
    {
      ACTIVE: [],
      PAUSED: [],
      COMPLETED: [],
      ARCHIVED: []
    }
  );
}
