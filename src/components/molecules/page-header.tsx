import type { Icon } from "@phosphor-icons/react";
import { Divider, IconTile } from "../atoms";

/**
 * Page title: light 36px with a short rule beneath, like a label divider. compact drops the icon and rule and puts the actions on the
 * title's line, for pages that are worked in rather than read.
 */
export function PageHeader({ title, icon, description, action, compact }: { title: string; icon?: Icon; description?: string; action?: React.ReactNode; compact?: boolean }) {
  if (compact) {
    return (
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[20px] font-semibold leading-tight tracking-tight">{title}</h1>
          {description && <p className="mt-0.5 text-[12px] text-muted">{description}</p>}
        </div>
        {action}
      </header>
    );
  }
  return (
    <header className="mb-6 flex flex-col items-start justify-between gap-4 md:mb-8 md:flex-row">
      <div className="flex items-start gap-3 md:gap-4">
        {icon && <IconTile icon={icon} variant="solid" size="lg" className="page-rule mt-0.5" />}
        <div>
          <h1 className="text-[26px] font-semibold md:text-[30px] leading-[1.2] tracking-tight">{title}</h1>
          <Divider variant="accent" className="page-rule mt-4" />
          {description && <p className="mt-3 max-w-[520px] text-[13px] text-sub">{description}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}
