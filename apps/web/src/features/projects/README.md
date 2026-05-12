# Projects Feature

Project operations UI lives here.

Current scope:

- `api/projects.api.ts` covers list, detail, create, update, archive, restore, labels, tasks, notes, and member assignment.
- `hooks/use-projects.ts` and `use-project-actions.ts` back the list/detail queries and all mutating workflows.
- `components/project-hub.tsx` renders the `/projects` page with summary metrics, a create form, table/board toggles, filters, and a rich detail drawer.
- `components/create-project-form.tsx` handles plan-aware project creation input.

Supported interactions:

- Search, filter, and sort by status, priority, owner, and label.
- Switch between table and board views without leaving the page.
- Open a project drawer to update metadata, toggle tasks, add notes, add members, and archive or restore the project.
- Surface activity, task counts, labels, health, and priority in a tenant-scoped operations workflow.
