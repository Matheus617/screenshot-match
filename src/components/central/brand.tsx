import { Layers } from "lucide-react";
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className="brand-mark">
        <Layers strokeWidth={1.7} />
      </span>
      <div>
        <div className="text-xl font-semibold leading-tight">
          central<span className="text-primary">.</span>
        </div>
        {!compact && (
          <div className="text-[9px] uppercase tracking-[1.5px] text-sidebar-muted mt-1">
            Gestão multiempresa
          </div>
        )}
      </div>
    </div>
  );
}
