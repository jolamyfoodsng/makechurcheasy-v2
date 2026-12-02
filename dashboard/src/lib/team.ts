/**
 * The public team, in one place. The /teams page, its structured data (JSON-LD)
 * and the sitemap read from here. Add a person to TEAM and they appear on the
 * page, in the filter tabs and in Google's `employee` list.
 *
 * Photos go in dashboard/public/team/ (square or portrait, at least 600px wide).
 * Leave `photo` empty and the card shows the person's initials instead.
 */
import { FOUNDER, FOUNDER_ID, FOUNDER_PATH, ORGANIZATION_ID, SITE_URL, FOUNDER_PROFILES, founderSameAs } from "./founder";

export type TeamMember = {
  id: string;
  name: string;
  role: string;
  /** Group used by the filter tabs on the page. */
  department: string;
  /** Short bio, two or three sentences. */
  bio: string;
  /** Path under /public, for example "/team/tayo-akosile.jpg". */
  photo?: string;
  /** Full https:// profile addresses (X, YouTube, Instagram, GitHub, a personal site). */
  links?: Array<{ label: string; href: string }>;
};

export const TEAM_PATH = "/teams";

export const TEAM: TeamMember[] = [
  {
    id: "tayo-akosile",
    name: FOUNDER.name,
    role: FOUNDER.jobTitle,
    department: "Leadership",
    bio: `${FOUNDER.summary} It helps church media teams run Bible verses, lyrics and live graphics without a big media team.`,
    photo: "",
    links: Object.entries(FOUNDER_PROFILES)
      .filter(([, href]) => href)
      .map(([label, href]) => ({ label, href })),
  },
];

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

export function departments(team: readonly TeamMember[] = TEAM): string[] {
  return [...new Set(team.map((member) => member.department))];
}

/** The team page as schema.org: an AboutPage whose organization lists its people. */
export function teamPageJsonLd(team: readonly TeamMember[] = TEAM) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        "@id": `${SITE_URL}${TEAM_PATH}#page`,
        url: `${SITE_URL}${TEAM_PATH}`,
        name: `The ${FOUNDER.company} team`,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "Organization",
        "@id": ORGANIZATION_ID,
        name: FOUNDER.company,
        url: SITE_URL,
        founder: { "@id": FOUNDER_ID },
        employee: team.map((member) => ({ "@id": `${SITE_URL}${TEAM_PATH}#${member.id}` })),
      },
      ...team.map((member) => {
        const isFounder = member.id === "tayo-akosile";
        const sameAs = isFounder ? founderSameAs() : (member.links ?? []).map((link) => link.href);
        return {
          "@type": "Person",
          "@id": isFounder ? FOUNDER_ID : `${SITE_URL}${TEAM_PATH}#${member.id}`,
          name: member.name,
          jobTitle: member.role,
          description: member.bio,
          url: isFounder ? `${SITE_URL}${FOUNDER_PATH}` : `${SITE_URL}${TEAM_PATH}#${member.id}`,
          worksFor: { "@id": ORGANIZATION_ID },
          ...(member.photo ? { image: `${SITE_URL}${member.photo}` } : {}),
          ...(sameAs.length ? { sameAs } : {}),
        };
      }),
    ],
  };
}
