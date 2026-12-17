import type { ReactNode } from "react";

/** One label/value line in a profile card. */
export default function InfoRow({
  label,
  value,
  subValue,
  children,
}: {
  label: string;
  value?: string;
  subValue?: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-(--mce-admin-border) last:border-0 gap-3">
      <span className="text-xs text-(--mce-admin-text-muted) shrink-0">{label}</span>
      <div className="text-right min-w-0">
        {children ? (
          children
        ) : (
          <>
            <span className="text-sm text-(--mce-admin-text-secondary) font-medium block truncate">{value || "—"}</span>
            {subValue && <span className="text-xs text-(--mce-admin-text-muted) block font-normal truncate">{subValue}</span>}
          </>
        )}
      </div>
    </div>
  );
}
