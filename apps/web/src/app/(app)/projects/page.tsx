import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { CreateProjectForm } from "@/features/projects/components/create-project-form";
import { ProjectList } from "@/features/projects/components/project-list";

export default function ProjectsPage() {
  return (
    <>
      <PageHeader title="Projects" description="Create and review tenant-scoped projects." />

      <section className="grid gap-4 xl:grid-cols-[360px_1fr]">
        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-ink">New project</h2>
          </CardHeader>
          <CardContent>
            <CreateProjectForm />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-base font-semibold text-ink">Project list</h2>
          </CardHeader>
          <CardContent>
            <ProjectList />
          </CardContent>
        </Card>
      </section>
    </>
  );
}
