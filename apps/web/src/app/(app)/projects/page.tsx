import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { ProjectHub } from "@/features/projects/components/project-hub";

export default function ProjectsPage() {
  return (
    <>
      <PageHeader title="Projects" description="Plan, triage and audit tenant-scoped work from a single operations hub." />
      <Suspense fallback={null}>
        <ProjectHub />
      </Suspense>
    </>
  );
}
