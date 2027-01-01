import type { PresentationFeature } from "../../app/feature-content";
import type { Translate } from "./translate";

/**
 * Longer website content (feature pages, plans and questions) in the visitor's language.
 *
 * The English stays in `app/feature-content.ts`, `app/homepage-faq.ts`, `app/pricing/pricing-data.ts` and the EasyWorship page, because
 * search-engine data is built from it. The same text is in every locale file under `content`, by position:
 * after changing the English, update `content` in `src/locales` too.
 */
const line = (say: Translate, key: string, english: string) => (say.has(`content.${key}`) ? say(`content.${key}`) : english);

export function localizeQuestions<T extends { q: string; a: string }>(say: Translate, set: string, items: readonly T[]): T[] {
  return items.map((item, i) => ({ ...item, q: line(say, `${set}.${i}.q`, item.q), a: line(say, `${set}.${i}.a`, item.a) }));
}

export function localizeFeature(say: Translate, feature: PresentationFeature): PresentationFeature {
  const base = `features.${feature.id}`;
  return {
    ...feature,
    label: line(say, `${base}.label`, feature.label),
    title: line(say, `${base}.title`, feature.title),
    copy: line(say, `${base}.copy`, feature.copy),
    alt: line(say, `${base}.alt`, feature.alt),
    note: line(say, `${base}.note`, feature.note),
    highlights: feature.highlights.map((text, i) => line(say, `${base}.highlights.${i}`, text)),
    steps: feature.steps.map((step, i) => ({ title: line(say, `${base}.steps.${i}.title`, step.title), copy: line(say, `${base}.steps.${i}.copy`, step.copy) })),
    questions: localizeQuestions(say, `${base}.questions`, feature.questions),
  };
}

/** Every text inside plain data that has a translation at the same place under `content`. Ids, links and icons stay. */
export function localizeTree<T>(say: Translate, key: string, value: T): T {
  if (typeof value === "string") return line(say, key, value) as T;
  if (Array.isArray(value)) return value.map((item, i) => localizeTree(say, `${key}.${i}`, item)) as T;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype && !("$$typeof" in value)) {
    return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, localizeTree(say, `${key}.${name}`, item)])) as T;
  }
  return value;
}
