"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminLoadError, AdminPage, AdminSkeleton, describeAdminError, formatAdminDate } from "@/components/admin/AdminUi";

type Person = { id: string; name: string; email: string };
type FrictionResponse = {
  days: number;
  problems: Array<{
    area: string;
    areaLabel: string;
    reason: string;
    step: string;
    times: number;
    people: number;
    lastAt: string | null;
    examples: Person[];
  }>;
  software: {
    obs: { used: number; dockOpened: number };
    vmix: { used: number; tried: number };
    studio: { opened: number; shown: number };
  };
  stuck: { signedUp: number; groups: Array<{ stage: string; label: string; count: number; people: Array<Person & { signedUpAt: string }> }> };
};

const PERIODS = [7, 30, 90] as const;
const people = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "person" : "people"}`;

function PersonLink({ person }: { person: Person }) {
  return (
    <Link href={`/admin/users/${person.id}`} style={{ color: "var(--mce-admin-accent-bright)" }}>
      {person.name || person.email || "Unknown"}
    </Link>
  );
}

export default function ProblemsPage() {
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const [data, setData] = useState<FrictionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback((period: number, signal?: AbortSignal) => {
    setData(null);
    setError(null);
    fetch(`/api/admin/friction?period=${period}`, { credentials: "include", signal })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(describeAdminError(json?.error, r.status));
        setData(json);
      })
      .catch((err) => {
        if (signal?.aborted) return;
        setError(describeAdminError(err));
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(days, controller.signal);
    return () => controller.abort();
  }, [days, load]);

  const software = data
    ? [
        { name: "OBS", value: data.software.obs.used, hint: `${people(data.software.obs.dockOpened)} opened the dock inside OBS` },
        { name: "vMix", value: data.software.vmix.used, hint: `${people(data.software.vmix.tried)} chose vMix, opened its Dock or used it` },
        { name: "Studio", value: data.software.studio.opened, hint: `${people(data.software.studio.shown)} put something on screen from it` },
      ]
    : [];

  return (
    <AdminPage
      title="Problems people hit"
      description="What went wrong for people and where they stopped, so you can fix it without asking them."
      actions={
        <div className="adm-seg" role="group" aria-label="Period">
          {PERIODS.map((period) => (
            <button key={period} type="button" aria-pressed={days === period} className={`adm-seg__item ${days === period ? "adm-seg__item--active" : ""}`} onClick={() => setDays(period)}>
              {period} days
            </button>
          ))}
        </div>
      }
    >
      {error ? (
        <AdminLoadError what="the problems" message={error} onRetry={() => load(days)} />
      ) : !data ? (
        <AdminSkeleton height={320} />
      ) : (
        <div style={{ display: "grid", gap: 24 }}>
          <section aria-labelledby="software-title">
            <h2 id="software-title" className="adm-card__title" style={{ marginBottom: 12 }}>What people use</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
              {software.map((item) => (
                <div key={item.name} className="adm-card" style={{ padding: 16 }}>
                  <div className="adm-hint">{item.name}</div>
                  <div className="adm-stat__value">{people(item.value)}</div>
                  <div className="adm-hint">{item.hint}</div>
                </div>
              ))}
            </div>
            <p className="adm-hint" style={{ marginTop: 8 }}>
              vMix connections, the OBS dock and what is shown from Studio are only recorded by newer app versions, so these numbers rise as people update.
            </p>
          </section>

          <section className="adm-card" style={{ padding: 20 }} aria-labelledby="problems-title">
            <h2 id="problems-title" className="adm-card__title" style={{ marginBottom: 12 }}>Problems, most people affected first</h2>
            {data.problems.length === 0 ? (
              <p className="adm-empty">No problems were recorded in this period.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">Where</th>
                      <th scope="col">What the app told them</th>
                      <th scope="col">People</th>
                      <th scope="col">Times</th>
                      <th scope="col">Last time</th>
                      <th scope="col">Who</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.problems.map((p) => (
                      <tr key={`${p.area}|${p.reason}`}>
                        <td>{p.areaLabel}</td>
                        <td style={{ minWidth: 240, overflowWrap: "anywhere", whiteSpace: "normal" }}>
                          {p.reason}
                          {p.step ? <span className="adm-hint" style={{ display: "block" }}>{p.step}</span> : null}
                        </td>
                        <td>{p.people || "Not signed in"}</td>
                        <td>{p.times}</td>
                        <td style={{ whiteSpace: "nowrap" }}>{formatAdminDate(p.lastAt)}</td>
                        <td style={{ whiteSpace: "normal" }}>
                          {p.examples.map((person, i) => (
                            <span key={person.id}>{i > 0 ? ", " : ""}<PersonLink person={person} /></span>
                          ))}
                          {p.people > p.examples.length && p.examples.length > 0 ? ` and ${p.people - p.examples.length} more` : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="adm-card" style={{ padding: 20 }} aria-labelledby="stuck-title">
            <h2 id="stuck-title" className="adm-card__title">Where new people stopped</h2>
            <p className="adm-hint" style={{ marginBottom: 12 }}>Out of {people(data.stuck.signedUp)} who signed up in the last {data.days} days.</p>
            <div style={{ display: "grid", gap: 8 }}>
              {data.stuck.groups.map((group) => (
                <details key={group.stage} style={{ border: "1px solid var(--mce-admin-border)", borderRadius: 4, padding: "10px 12px" }}>
                  <summary style={{ cursor: "pointer", color: "var(--mce-admin-text)", fontSize: 13 }}>
                    <strong>{group.count}</strong> {group.label}
                  </summary>
                  {group.people.length ? (
                    <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "grid", gap: 6, fontSize: 13 }}>
                      {group.people.map((person) => (
                        <li key={person.id}>
                          <PersonLink person={person} /> <span className="adm-hint">signed up {formatAdminDate(person.signedUpAt)}</span>
                        </li>
                      ))}
                      {group.count > group.people.length ? <li className="adm-hint">and {group.count - group.people.length} more</li> : null}
                    </ul>
                  ) : (
                    <p className="adm-hint" style={{ marginTop: 8 }}>Nobody.</p>
                  )}
                </details>
              ))}
            </div>
          </section>
        </div>
      )}
    </AdminPage>
  );
}
