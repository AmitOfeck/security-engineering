import type { Severity } from "@shared/types";
import { Badge, type BadgeTone } from "@/shared/components/badge";

const severityTone: Record<Severity, BadgeTone> = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
};

export interface SeverityBadgeProps {
  severity: Severity;
}

export const SeverityBadge = ({ severity }: SeverityBadgeProps) => {
  return <Badge tone={severityTone[severity]}>{severity}</Badge>;
};
