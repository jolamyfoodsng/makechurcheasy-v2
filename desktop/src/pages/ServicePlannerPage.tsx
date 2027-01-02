import { uiLocale } from "../i18n/uiLocale";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Icon from "../components/Icon";
import WatchTutorialButton from "../components/WatchTutorialButton";
import { getAllMedia } from "../library/libraryDb";
import type { MediaItem } from "../library/libraryTypes";
import {
  createNewServicePlan,
  deleteServicePlan,
  duplicateServicePlan,
  getAllServicePlans,
  saveServicePlan,
} from "../service-planner/servicePlannerStore";
import {
  createServicePlanItem,
  todayServiceDate,
  type ServicePlan,
  type ServicePlanItem,
  type ServicePlanItemType,
} from "../service-planner/types";
import { generateSlides } from "../worship/slideEngine";
import { getAllSongs } from "../worship/worshipDb";
import type { Song } from "../worship/types";
import { fuzzyFilter } from "../services/fuzzySearch";

type CueDraftType = ServicePlanItemType;

interface CueDraft {
  type: CueDraftType;
  bibleReference: string;
  bibleText: string;
  bibleTranslation: string;
  worshipSongId: string;
  worshipSlideId: string;
  sermonKind: "quote" | "point";
  sermonText: string;
  sermonSpeaker: string;
  sermonSeries: string;
  mediaId: string;
  notes: string;
}

const emptyCueDraft: CueDraft = {
  type: "bible",
  bibleReference: "",
  bibleText: "",
  bibleTranslation: "KJV",
  worshipSongId: "",
  worshipSlideId: "",
  sermonKind: "point",
  sermonText: "",
  sermonSpeaker: "",
  sermonSeries: "",
  mediaId: "",
  notes: "",
};

function cleanText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function formatPlanDate(value: string): string {
  if (!value) return i18n.t("ui.noDateSet");
  return new Date(`${value}T00:00:00`).toLocaleDateString(uiLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function buildBibleCue(draft: CueDraft): ServicePlanItem | null {
  const reference = cleanText(draft.bibleReference);
  const text = draft.bibleText.trim();
  const translation = cleanText(draft.bibleTranslation) || "KJV";
  if (!reference || !text) return null;

  const match = reference.match(/^(.+?)\s+(\d+):(\d+)(?:[-–](\d+))?$/);
  const book = match?.[1]?.trim() || reference.replace(/\s+\d+:.+$/, "");
  const chapter = Number(match?.[2] ?? 1);
  const verse = Number(match?.[3] ?? 1);
  const verseEnd = match?.[4] ? Number(match[4]) : undefined;
  const verseRange = verseEnd ? `${verse}-${verseEnd}` : String(verse);

  return createServicePlanItem({
    type: "bible",
    sourceKind: "bible-reference",
    label: reference,
    subtitle: text,
    notes: draft.notes,
    payloadSnapshot: {
      book,
      chapter,
      verse,
      verseEnd,
      verseRange,
      referenceLabel: reference,
      translation,
      verseText: text,
      overlayMode: "fullscreen",
    },
    lastResolvedAt: Date.now(),
  });
}

function buildWorshipCue(draft: CueDraft, songs: Song[]): ServicePlanItem | null {
  const song = songs.find((candidate) => candidate.id === draft.worshipSongId);
  if (!song) return null;
  const slides = song.slides?.length ? song.slides : generateSlides(song.lyrics, 2, true);
  const slide = slides.find((candidate) => candidate.id === draft.worshipSlideId) ?? slides[0];
  if (!slide) return null;

  return createServicePlanItem({
    type: "worship",
    sourceId: song.id,
    sourceKind: "worship-song-section",
    label: song.metadata.title,
    subtitle: `${slide.label} · ${slide.content.split("\n")[0] ?? ""}`,
    notes: draft.notes,
    payloadSnapshot: {
      sectionText: slide.content,
      sectionLabel: slide.label,
      songTitle: song.metadata.title,
      artist: song.metadata.artist,
      overlayMode: "lower-third",
    },
    lastResolvedAt: Date.now(),
  });
}

function buildSermonCue(draft: CueDraft): ServicePlanItem | null {
  const text = draft.sermonText.trim();
  if (!text) return null;
  const isQuote = draft.sermonKind === "quote";
  if (isQuote && !cleanText(draft.sermonSpeaker)) return null;
  const attribution = [draft.sermonSpeaker, draft.sermonSeries].map(cleanText).filter(Boolean).join(" / ");
  const displayText = isQuote ? `“${text}”` : text;

  return createServicePlanItem({
    type: "sermon",
    sourceKind: isQuote ? "sermon-quote" : "sermon-point",
    label: displayText.slice(0, 80),
    subtitle: isQuote ? attribution : "",
    notes: draft.notes,
    payloadSnapshot: {
      text: displayText,
      label: isQuote ? attribution : undefined,
      itemType: draft.sermonKind,
      overlayMode: "lower-third",
    },
    lastResolvedAt: Date.now(),
  });
}

function buildMediaCue(draft: CueDraft, media: MediaItem[]): ServicePlanItem | null {
  const item = media.find((candidate) => candidate.id === draft.mediaId);
  if (!item) return null;
  const filePath = item.filePath || item.url;
  if (!filePath) return null;

  return createServicePlanItem({
    type: "media",
    sourceId: item.id,
    sourceKind: "media-library-item",
    label: item.name,
    subtitle: item.type === "video" ? i18n.t("ui.videoMedia") : i18n.t("ui.pictureMedia"),
    notes: draft.notes,
    payloadSnapshot: {
      filePath,
      fileName: item.diskFileName || item.name,
      mediaType: item.type,
    },
    lastResolvedAt: Date.now(),
  });
}

export default function ServicePlannerPage() {
  const { t: tr } = useTranslation();
  const [searchParams] = useSearchParams();
  const requestedPlanId = searchParams.get("planId") ?? "";
  const requestedCueId = searchParams.get("cueId") ?? "";
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [mediaSearch, setMediaSearch] = useState("");
  const [activePlanId, setActivePlanId] = useState("");
  const [cueDraft, setCueDraft] = useState<CueDraft>(emptyCueDraft);
  const [editingItemId, setEditingItemId] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  // Auto-fetch verse text when reference or translation is entered
  useEffect(() => {
    if (cueDraft.type !== "bible" || !cueDraft.bibleReference.trim()) return;
    const match = cueDraft.bibleReference.match(/^(.+?)\s+(\d+):(\d+)(?:[-–](\d+))?$/);
    if (!match) return;

    let cancelled = false;
    const bookInput = match[1].trim();
    const chapter = Number(match[2]);
    const startVerse = Number(match[3]);
    const endVerse = match[4] ? Number(match[4]) : undefined;
    const translation = (cueDraft.bibleTranslation.trim().toUpperCase() || "KJV") as "KJV";

    import("../bible/bibleData").then(async ({ resolveBookName, getVerse, getPassage }) => {
      const canonicalBook = resolveBookName(bookInput);
      if (!canonicalBook || cancelled) return;

      if (endVerse && endVerse > startVerse) {
        const passage = await getPassage(canonicalBook, chapter, startVerse, endVerse, translation);
        if (!cancelled && passage.verses.length > 0) {
          const combined = passage.verses.map((v) => `${v.verse}. ${v.text}`).join(" ");
          setCueDraft((current) => ({ ...current, bibleText: combined }));
        }
      } else {
        const verseObj = await getVerse(canonicalBook, chapter, startVerse, translation);
        if (!cancelled && verseObj) {
          setCueDraft((current) => ({ ...current, bibleText: verseObj.text }));
        }
      }
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [cueDraft.bibleReference, cueDraft.bibleTranslation, cueDraft.type]);

  const activePlan = useMemo(
    () => plans.find((plan) => plan.id === activePlanId) ?? plans[0] ?? null,
    [activePlanId, plans],
  );
  const selectedSong = songs.find((song) => song.id === cueDraft.worshipSongId);
  const selectedSongSlides = selectedSong
    ? selectedSong.slides?.length ? selectedSong.slides : generateSlides(selectedSong.lyrics, 2, true)
    : [];

  const load = useCallback(async () => {
    const [nextPlans, nextSongs] = await Promise.all([getAllServicePlans(), getAllSongs()]);
    setPlans(nextPlans);
    setSongs(nextSongs);
    setMedia(await getAllMedia());
    setActivePlanId((current) => current || nextPlans.find((plan) => plan.status === "active")?.id || nextPlans[0]?.id || "");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (requestedPlanId) {
      setActivePlanId(requestedPlanId);
    }
  }, [requestedPlanId]);

  const focusedCueId = requestedCueId || activePlan?.selectedItemId || "";

  useEffect(() => {
    if (!focusedCueId) return;
    const timer = window.setTimeout(() => {
      const element = document.querySelector<HTMLElement>(`[data-cue-id="${focusedCueId.replace(/"/g, '\\"')}"]`);
      element?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focusedCueId, activePlanId]);

  const handleCreatePlan = useCallback(async () => {
    const plan = await createNewServicePlan({
      title: tr("ui.sundayService"),
      serviceDate: todayServiceDate(),
      status: "active",
    });
    await load();
    setActivePlanId(plan.id);
    setStatus(tr("ui.servicePlanCreated"));
  }, [load]);

  const handleSavePlan = useCallback(async (plan: ServicePlan) => {
    const saved = await saveServicePlan(plan);
    await load();
    setActivePlanId(saved.id);
    setStatus(tr("ui.servicePlanSaved"));
  }, [load]);

  const handleAddCue = useCallback(async () => {
    if (!activePlan) return;
    setError("");
    const nextItem =
      cueDraft.type === "bible"
        ? buildBibleCue(cueDraft)
        : cueDraft.type === "worship"
          ? buildWorshipCue(cueDraft, songs)
          : cueDraft.type === "sermon"
            ? buildSermonCue(cueDraft)
            : buildMediaCue(cueDraft, media);

    if (!nextItem) {
      setError(tr("ui.completeTheRequiredCueFieldsBeforeAdding"));
      return;
    }

    await handleSavePlan({
      ...activePlan,
      items: [...activePlan.items, nextItem],
      selectedItemId: nextItem.id,
    });
    setCueDraft(emptyCueDraft);
    setEditingItemId(nextItem.id);
  }, [activePlan, cueDraft, handleSavePlan, media, songs]);

  const handleMoveItem = useCallback(async (itemId: string, direction: -1 | 1) => {
    if (!activePlan) return;
    const index = activePlan.items.findIndex((item) => item.id === itemId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= activePlan.items.length) return;
    const items = [...activePlan.items];
    const [item] = items.splice(index, 1);
    items.splice(nextIndex, 0, item);
    await handleSavePlan({ ...activePlan, items });
  }, [activePlan, handleSavePlan]);

  const handlePatchItem = useCallback(async (itemId: string, patch: Partial<ServicePlanItem>) => {
    if (!activePlan) return;
    await handleSavePlan({
      ...activePlan,
      items: activePlan.items.map((item) =>
        item.id === itemId ? { ...item, ...patch, updatedAt: Date.now() } : item,
      ),
    });
  }, [activePlan, handleSavePlan]);

  const handleRemoveItem = useCallback(async (itemId: string) => {
    if (!activePlan) return;
    await handleSavePlan({
      ...activePlan,
      items: activePlan.items.filter((item) => item.id !== itemId),
      completedItemIds: activePlan.completedItemIds.filter((id) => id !== itemId),
      selectedItemId: activePlan.selectedItemId === itemId ? undefined : activePlan.selectedItemId,
    });
  }, [activePlan, handleSavePlan]);

  return (
    <>
      <main className="service-planner-page app-page">
        <section className="service-planner-hero">
          <div>
            <p className="app-section-kicker">{tr("ui.servicePlanner")}</p>
            <h1>{tr("ui.buildTheServiceRunDownBeforeYou")}</h1>
            <p>
              {tr("ui.planBibleVersesWorshipCuesSermonQuotes")}
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <WatchTutorialButton page="service-planner" size="compact" />
            <button type="button" className="app-button app-button--primary" onClick={handleCreatePlan} title={tr("ui.newPlan")}>
              <Icon name="add" size={18} />
              {tr("ui.newPlan")}
            </button>
          </div>
        </section>

        <div className="service-planner-layout">
          <aside className="service-planner-list" aria-label={tr("ui.servicePlans")}>
            <div className="service-planner-list__header">
              <span>{tr("ui.plans")}</span>
              <button type="button" className="app-button app-button--ghost" onClick={() => void load()} title={tr("ui.refresh")}>
                {tr("ui.refresh")}
              </button>
            </div>
            {plans.length === 0 && (
              <div className="service-planner-empty">
                <strong>{tr("ui.noPlansYet")}</strong>
                <span>{tr("ui.createAPlanThenAddCuesFor")}</span>
              </div>
            )}
            {plans.map((plan) => (
              <button
                key={plan.id}
                type="button"
                className={`service-plan-row${activePlan?.id === plan.id ? " service-plan-row--active" : ""}`}
                onClick={() => setActivePlanId(plan.id)}
                title={tr("ui.cues")}>
                <span className="service-plan-row__title">{plan.title}</span>
                <span className="service-plan-row__meta">
                  {formatPlanDate(plan.serviceDate)} · {plan.items.length} {tr("ui.cues2")}
                </span>
              </button>
            ))}
          </aside>

          <section className="service-planner-detail">
            {!activePlan ? (
              <div className="service-planner-empty service-planner-empty--large">
                <strong>{tr("ui.createYourFirstServicePlan")}</strong>
                <span>{tr("ui.thePlannerWillKeepTheAppAnd")}</span>
                <button type="button" className="app-button app-button--primary" onClick={handleCreatePlan} title={tr("ui.create")}>
                  {tr("ui.createPlan")}
                </button>
              </div>
            ) : (
              <>
                <div className="service-planner-editor">
                  <label>
                    <span>{tr("ui.title")}</span>
                    <input
                      value={activePlan.title}
                      onChange={(event) => handleSavePlan({ ...activePlan, title: event.target.value })}
                    />
                  </label>
                  <label>
                    <span>{tr("ui.date")}</span>
                    <input
                      type="date"
                      value={activePlan.serviceDate}
                      onChange={(event) => handleSavePlan({ ...activePlan, serviceDate: event.target.value })}
                    />
                  </label>
                  <label>
                    <span>{tr("ui.status")}</span>
                    <select
                      value={activePlan.status}
                      onChange={(event) =>
                        handleSavePlan({ ...activePlan, status: event.target.value as ServicePlan["status"] })
                      }
                    >
                      <option value="active">{tr("ui.active")}</option>
                      <option value="draft">{tr("ui.draft")}</option>
                      <option value="archived">{tr("ui.archived")}</option>
                    </select>
                  </label>
                  <div className="service-planner-editor__actions">
                    <button
                      type="button"
                      className="app-button app-button--secondary"
                      onClick={async () => {
                        const copy = await duplicateServicePlan(activePlan.id);
                        await load();
                        if (copy) setActivePlanId(copy.id);
                      }}
                      title={tr("ui.duplicate")}>
                      {tr("ui.duplicate")}
                    </button>
                    <button
                      type="button"
                      className="app-button app-button--danger"
                      onClick={async () => {
                        await deleteServicePlan(activePlan.id);
                        await load();
                      }}
                      title={i18n.t("ui.delete4")}>
                      Delete
                    </button>
                  </div>
                </div>

                <div className="service-planner-workspace">
                  <div className="service-planner-cues">
                    <div className="service-planner-section-head">
                      <div>
                        <p className="app-section-kicker">{tr("ui.runDown")}</p>
                        <h2>{activePlan.items.length} {tr("ui.cues2")}</h2>
                      </div>
                      <span>{tr("ui.clickACueInTheDockTo")}</span>
                    </div>

                    {activePlan.items.length === 0 && (
                      <div className="service-planner-empty">
                        <strong>{tr("ui.noCuesInThisPlan")}</strong>
                        <span>{tr("ui.addBibleWorshipSermonOrMediaCues")}</span>
                      </div>
                    )}

                    {activePlan.items.map((item, index) => (
                      <article
                        key={item.id}
                        data-cue-id={item.id}
                        className={`service-cue-card${editingItemId === item.id ? " service-cue-card--editing" : ""}${focusedCueId === item.id ? " service-cue-card--selected" : ""}`}
                      >
                        <div className="service-cue-card__index">{index + 1}</div>
                        <div className="service-cue-card__body">
                          <div className="service-cue-card__topline">
                            <span className={`service-cue-card__badge service-cue-card__badge--${item.type}`}>
                              {item.type}
                            </span>
                            <span>{item.sourceKind ?? "snapshot"}</span>
                          </div>
                          <input
                            value={item.label}
                            aria-label={tr("ui.cueLabel")}
                            onFocus={() => setEditingItemId(item.id)}
                            onChange={(event) => handlePatchItem(item.id, { label: event.target.value })}
                          />
                          <input
                            value={item.subtitle ?? ""}
                            aria-label={tr("ui.cueSubtitle")}
                            placeholder={tr("ui.subtitle")}
                            onFocus={() => setEditingItemId(item.id)}
                            onChange={(event) => handlePatchItem(item.id, { subtitle: event.target.value })}
                          />
                          <textarea
                            value={item.notes ?? ""}
                            aria-label={tr("ui.cueNotes")}
                            placeholder={tr("ui.operatorNotes")}
                            onFocus={() => setEditingItemId(item.id)}
                            onChange={(event) => handlePatchItem(item.id, { notes: event.target.value })}
                          />
                        </div>
                        <div className="service-cue-card__actions">
                          <button type="button" onClick={() => handleMoveItem(item.id, -1)} disabled={index === 0} title={tr("ui.up")}>
                            {tr("ui.up")}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveItem(item.id, 1)}
                            disabled={index === activePlan.items.length - 1}
                            title={tr("ui.down")}>
                            {tr("ui.down")}
                          </button>
                          <button type="button" onClick={() => handleRemoveItem(item.id)} title={tr("ui.remove")}>
                            {tr("ui.remove")}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>

                  <aside className="service-planner-add">
                    <div className="service-planner-section-head">
                      <div>
                        <p className="app-section-kicker">{tr("ui.addCue")}</p>
                        <h2>{tr("ui.snapshotItem")}</h2>
                      </div>
                    </div>
                    <label>
                      <span>{tr("ui.type")}</span>
                      <select
                        value={cueDraft.type}
                        onChange={(event) => setCueDraft({ ...emptyCueDraft, type: event.target.value as CueDraftType })}
                      >
                        <option value="bible">{tr("ui.bible")}</option>
                        <option value="worship">{tr("ui.worship")}</option>
                        <option value="sermon">{tr("ui.sermon")}</option>
                        <option value="media">{tr("ui.media")}</option>
                      </select>
                    </label>

                    {cueDraft.type === "bible" && (
                      <>
                        <label>
                          <span>{tr("ui.reference2")}</span>
                          <input
                            placeholder={tr("ui.john316")}
                            value={cueDraft.bibleReference}
                            onChange={(event) => setCueDraft({ ...cueDraft, bibleReference: event.target.value })}
                          />
                        </label>
                        <label>
                          <span>{tr("ui.translation")}</span>
                          <input
                            value={cueDraft.bibleTranslation}
                            onChange={(event) => setCueDraft({ ...cueDraft, bibleTranslation: event.target.value })}
                          />
                        </label>
                        <label>
                          <span>{tr("ui.verseText")}</span>
                          <textarea
                            rows={4}
                            value={cueDraft.bibleText}
                            onChange={(event) => setCueDraft({ ...cueDraft, bibleText: event.target.value })}
                          />
                        </label>
                      </>
                    )}

                    {cueDraft.type === "worship" && (
                      <>
                        <label>
                          <span>{tr("ui.song")}</span>
                          <select
                            value={cueDraft.worshipSongId}
                            onChange={(event) =>
                              setCueDraft({ ...cueDraft, worshipSongId: event.target.value, worshipSlideId: "" })
                            }
                          >
                            <option value="">{tr("ui.selectSong")}</option>
                            {songs.map((song) => (
                              <option key={song.id} value={song.id}>{song.metadata.title}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>{tr("ui.section")}</span>
                          <select
                            value={cueDraft.worshipSlideId}
                            onChange={(event) => setCueDraft({ ...cueDraft, worshipSlideId: event.target.value })}
                          >
                            <option value="">{tr("ui.firstSection")}</option>
                            {selectedSongSlides.map((slide) => (
                              <option key={slide.id} value={slide.id}>{slide.label}</option>
                            ))}
                          </select>
                        </label>
                      </>
                    )}

                    {cueDraft.type === "sermon" && (
                      <>
                        <label>
                          <span>{tr("ui.kind")}</span>
                          <select
                            value={cueDraft.sermonKind}
                            onChange={(event) =>
                              setCueDraft({ ...cueDraft, sermonKind: event.target.value as CueDraft["sermonKind"] })
                            }
                          >
                            <option value="point">{tr("ui.point")}</option>
                            <option value="quote">{tr("ui.quote")}</option>
                          </select>
                        </label>
                        {cueDraft.sermonKind === "quote" && (
                          <div className="service-planner-add__row">
                            <label>
                              <span>{tr("ui.speaker")}</span>
                              <input
                                value={cueDraft.sermonSpeaker}
                                onChange={(event) => setCueDraft({ ...cueDraft, sermonSpeaker: event.target.value })}
                              />
                            </label>
                            <label>
                              <span>{tr("ui.series")}</span>
                              <input
                                value={cueDraft.sermonSeries}
                                onChange={(event) => setCueDraft({ ...cueDraft, sermonSeries: event.target.value })}
                              />
                            </label>
                          </div>
                        )}
                        <label>
                          <span>{cueDraft.sermonKind === "quote" ? tr("ui.quote") : tr("ui.point")}</span>
                          <textarea
                            rows={5}
                            value={cueDraft.sermonText}
                            onChange={(event) => setCueDraft({ ...cueDraft, sermonText: event.target.value })}
                          />
                        </label>
                      </>
                    )}

                    {cueDraft.type === "media" && (
                      <div className="service-planner-media-box">
                        <label>
                          <span>{tr("ui.searchMedia")}</span>
                          <input
                            placeholder={tr("ui.searchImagesOrVideos")}
                            value={mediaSearch}
                            onChange={(e) => setMediaSearch(e.target.value)}
                          />
                        </label>
                        <div className="service-planner-media-tiles">
                          {fuzzyFilter(media, mediaSearch, (item) => item.name)
                            .map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                className={`service-planner-media-tile ${cueDraft.mediaId === item.id ? "service-planner-media-tile--selected" : ""}`}
                                onClick={() => setCueDraft({ ...cueDraft, mediaId: item.id })}
                                title={item.name}
                              >
                                <div className="service-planner-media-tile__icon">
                                  <Icon name={item.type === "video" ? "movie" : "image"} size={20} />
                                </div>
                                <span className="service-planner-media-tile__title">{item.name}</span>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    <label>
                      <span>{tr("ui.notes")}</span>
                      <textarea
                        rows={3}
                        value={cueDraft.notes}
                        onChange={(event) => setCueDraft({ ...cueDraft, notes: event.target.value })}
                      />
                    </label>

                    {error && <div className="service-planner-inline-error">{error}</div>}
                    {status && <div className="service-planner-inline-status">{status}</div>}

                    <button type="button" className="app-button app-button--primary" onClick={handleAddCue} title={tr("ui.add")}>
                      {tr("ui.addCue")}
                    </button>
                  </aside>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
