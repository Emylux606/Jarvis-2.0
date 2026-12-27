import { X } from 'lucide-react';
import type { InspectionInfo } from '../types/jarvis';

interface InspectionBadgeProps {
  info: InspectionInfo;
  onClose: () => void;
}

export function InspectionBadge({ info, onClose }: InspectionBadgeProps) {
  return (
    <aside
      aria-label={`Inspecting ${info.name}`}
      className="fixed top-20 left-5 sm:left-7 z-20 w-[min(320px,calc(100vw-2.5rem))] rounded-xl border border-[rgba(142,184,220,0.2)] bg-[rgba(8,14,22,0.92)] p-4 text-[#eef4fa]"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium tracking-[0.06em] text-[#6bdcff]">
            {info.category}
          </p>
          <h2 className="jarvis-display text-base font-semibold mt-0.5 text-[#eef4fa]">
            {info.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspection details"
          className="p-1.5 rounded-md text-[#93a7bc] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-[#b7c8d9]">{info.summary}</p>
      <dl className="mt-3 pt-2.5 border-t border-white/10 space-y-1.5 text-xs">
        {info.specs.map((spec) => (
          <div key={spec.label} className="flex items-center justify-between gap-3">
            <dt className="text-[#8ba0b5]">{spec.label}</dt>
            <dd className="text-[#e2ecf5] font-medium text-right">{spec.value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
