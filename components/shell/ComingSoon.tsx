import { PageBody, Topbar } from "./Topbar";
import { Card, Pill } from "@/components/ui";

/** Placeholder for modules that are designed (Figma) but not built yet. */
export function ComingSoon({
  title,
  phase,
  requirements,
  frames,
  summary,
}: {
  title: string;
  phase: number;
  requirements: string;
  frames: string;
  summary: string;
}) {
  return (
    <>
      <Topbar title={title} subtitle={`Coming in Phase ${phase}`} />
      <PageBody>
        <Card title={`${title} is not built yet`} subtitle={summary}>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Pill tone="navy">Phase {phase}</Pill>
            <Pill tone="muted">{requirements}</Pill>
            <span className="text-muted">Design: Figma {frames}</span>
          </div>
        </Card>
      </PageBody>
    </>
  );
}
