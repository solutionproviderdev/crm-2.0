"use client";

import type {
  Lead,
  LeadQuotationSummary,
  LifecycleStatusGroup,
  LifecycleTransitionRule,
  User,
} from "@/lib/types";
import { LifecycleActionPanel } from "./LifecycleActionPanel";

interface LeadStatusControlProps {
  lead: Lead;
  lifecycleStatusGroups?: LifecycleStatusGroup[];
  lifecycleTransitionRules?: LifecycleTransitionRule[];
  quotations?: LeadQuotationSummary[];
  users?: User[];
  variant?: "panel" | "compact";
}

export function LeadStatusControl({
  lead,
  lifecycleStatusGroups,
  lifecycleTransitionRules,
  quotations,
  users,
  variant,
}: LeadStatusControlProps) {
  return (
    <LifecycleActionPanel
      lead={lead}
      lifecycleStatusGroups={lifecycleStatusGroups}
      lifecycleTransitionRules={lifecycleTransitionRules}
      quotations={quotations}
      users={users}
      variant={variant}
    />
  );
}
