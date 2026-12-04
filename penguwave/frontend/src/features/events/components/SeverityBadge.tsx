import type { Severity } from "../../../api/types";
import { Badge, type BadgeTone } from "../../../components/ui/Badge";

const severityTone: Record<Severity, BadgeTone> = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Badge tone={severityTone[severity]}>{severity}</Badge>;
}
