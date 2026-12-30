import { type UserDetail } from "../types";

export default function OverallActivity({ user }: { user: UserDetail }) {
  const overall = user.activityOverall;
  if (!overall) return <p className="adm-card p-5 adm-hint">Overall activity could not be loaded.</p>;

  const firstUsed = overall.firstUseAt
    ? new Date(`${overall.firstUseAt}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "Never";

  return (
    <div className="adm-card p-5">
      <p className="adm-label">Overall activity (all time)</p>
      <dl className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          ["Days used", overall.activeDays.toLocaleString()],
          ["Actions", overall.actions.toLocaleString()],
          ["First used", firstUsed],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-(--mce-admin-text-secondary)">{label}</dt>
            <dd className="text-lg font-bold text-(--mce-admin-text)">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
