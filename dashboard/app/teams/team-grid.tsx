"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { departments, initials, type TeamMember } from "@/lib/team";
import styles from "./teams.module.css";

export function TeamGrid({ team }: { team: TeamMember[] }) {
  const groups = departments(team);
  const [active, setActive] = useState("All");
  const shown = active === "All" ? team : team.filter((member) => member.department === active);
  return <>
    {groups.length > 1 && <div className={styles.filters} role="group" aria-label="Filter the team by department">
      {["All", ...groups].map((group) => <button key={group} type="button" className={styles.filter} aria-pressed={active === group} onClick={() => setActive(group)}>{group}</button>)}
    </div>}
    <ul className={styles.grid}>
      {shown.map((member) => <li key={member.id} id={member.id} className={styles.card}>
        <div className={styles.photo}>
          {member.photo
            ? <img src={member.photo} alt={`${member.name}, ${member.role}`} width="600" height="720" loading="lazy" />
            : <span className={styles.initials} aria-hidden="true">{initials(member.name)}</span>}
          <div className={styles.label}>
            <h2>{member.name}</h2>
            <p>{member.role}</p>
          </div>
        </div>
        <p className={styles.bio}>{member.bio}</p>
        {member.links && member.links.length > 0 && <ul className={styles.links}>
          {member.links.map((link) => <li key={link.href}><a href={link.href} target="_blank" rel="me noopener noreferrer">{link.label}<ExternalLink size={13} aria-hidden="true" /></a></li>)}
        </ul>}
      </li>)}
    </ul>
  </>;
}
