import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock3,
  ExternalLink,
  ListVideo,
  Play,
  RefreshCw,
  Search,
} from "../components/icons/NativeIcons";
import {
  fetchTutorialCatalog,
  getCachedTutorialCatalog,
  getCurrentTutorialVideos,
  getTutorialProgress,
  getTutorialProgressSummary,
  getYouTubeEmbedUrl,
  setTutorialProgressStatus,
  type TutorialPlaylist,
  type TutorialProgress,
  type TutorialVideo,
} from "../services/tutorialCatalog";
import "./TutorialsPage.css";
import WatchTutorialButton from "../components/WatchTutorialButton";
import { fuzzyFilter } from "../services/fuzzySearch";

function videoThumbnail(video: TutorialVideo): string | undefined {
  if (video.thumbnailUrl?.trim()) return video.thumbnailUrl;
  const embedUrl = getYouTubeEmbedUrl(video.youtubeUrl);
  const videoId = embedUrl?.split("/").pop()?.split("?")[0];
  return videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : undefined;
}

/** Tutorials play on YouTube, in the person's own browser (a video embedded inside the app is refused by YouTube). */
async function openInBrowser(url: string): Promise<void> {
  if (!url) return;
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function progressLabel(completed: number, total: number): string {
  if (!total) return i18n.t("ui.noCurrentVideosYet");
  if (completed === total) return i18n.t("ui.complete");
  if (completed === 0) return i18n.t("ui.nVideos", { count: total });
  return i18n.t("ui.ofComplete", { completed, total });
}

export default function TutorialsPage() {
  const { t: tr } = useTranslation();
  const [playlists, setPlaylists] = useState<TutorialPlaylist[]>(() => getCachedTutorialCatalog());
  const [progress, setProgress] = useState<TutorialProgress>(() => getTutorialProgress());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [selectedPlaylist, setSelectedPlaylist] = useState<TutorialPlaylist | null>(null);
  const [loading, setLoading] = useState(playlists.length === 0);
  const [refreshing, setRefreshing] = useState(false);

  const loadCatalogue = useCallback(async (force = false) => {
    force ? setRefreshing(true) : setLoading(true);
    const next = await fetchTutorialCatalog({ force });
    setPlaylists(next);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void loadCatalogue();
  }, [loadCatalogue]);

  const availablePlaylists = useMemo(
    () => playlists.filter((playlist) => getCurrentTutorialVideos(playlist).length > 0),
    [playlists],
  );

  const categories = useMemo(
    () => ["All", ...new Set(availablePlaylists.map((playlist) => playlist.category).filter(Boolean))],
    [availablePlaylists],
  );

  const filteredPlaylists = useMemo(() => {
    const inCategory = availablePlaylists.filter((playlist) => category === "All" || playlist.category === category);
    return fuzzyFilter(inCategory, search, (playlist) => [
      playlist.title,
      playlist.description,
      playlist.category,
      ...playlist.tags,
      ...getCurrentTutorialVideos(playlist).flatMap((video) => [video.title, video.description, ...video.tags]),
    ]);
  }, [availablePlaylists, category, search]);

  const currentVideos = useMemo(
    () => (selectedPlaylist ? getCurrentTutorialVideos(selectedPlaylist) : []),
    [selectedPlaylist],
  );

  const currentPlaylistSummary = useMemo(() => {
    if (!selectedPlaylist) return { completed: 0, total: 0 };
    return getTutorialProgressSummary(selectedPlaylist, progress);
  }, [progress, selectedPlaylist]);

  const markStarted = useCallback((video: TutorialVideo) => {
    setProgress((current) => {
      if (current[video.videoId]?.status === "completed") return current;
      return setTutorialProgressStatus(current, video.videoId, "started");
    });
  }, []);

  const watchVideo = useCallback((video: TutorialVideo) => {
    markStarted(video);
    void openInBrowser(video.youtubeUrl);
  }, [markStarted]);

  const openPlaylist = useCallback((playlist: TutorialPlaylist) => {
    setSelectedPlaylist(playlist);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (selectedPlaylist && event.key === "Escape") setSelectedPlaylist(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedPlaylist]);

  const setCompletion = useCallback((video: TutorialVideo, completed: boolean) => {
    setProgress((current) => setTutorialProgressStatus(current, video.videoId, completed ? "completed" : "started"));
  }, []);

  const playFirstUncompleted = useCallback(() => {
    if (!selectedPlaylist) return;
    const videos = getCurrentTutorialVideos(selectedPlaylist);
    if (!videos.length) return;
    watchVideo(videos.find((v) => progress[v.videoId]?.status !== "completed") || videos[0]);
  }, [progress, selectedPlaylist, watchVideo]);

  return (
    <div className="app-page tutorials-page">
      <div className="app-page__inner tutorials-page__inner">
        {selectedPlaylist ? (
          /* ==================== 2ND LEVEL: PLAYLIST IN-PAGE VIEW ==================== */
          <section className="tutorials-playlist-view" aria-label={selectedPlaylist.title}>
            <div className="tutorials-playlist-view__top-nav">
              <button
                type="button"
                className="tutorials-back-btn"
                onClick={() => setSelectedPlaylist(null)}
              >
                <ArrowLeft size={16} /> <span>{tr("ui.allPlaylists")}</span>
              </button>
            </div>

            <div className="tutorials-playlist-hero">
              <div
                className="tutorials-playlist-hero__cover"
                style={
                  selectedPlaylist.thumbnailUrl || videoThumbnail(currentVideos[0])
                    ? { backgroundImage: `url("${selectedPlaylist.thumbnailUrl || videoThumbnail(currentVideos[0])}")` }
                    : undefined
                }
              >
                {!(selectedPlaylist.thumbnailUrl || videoThumbnail(currentVideos[0])) && (
                  <BookOpen size={48} aria-hidden="true" />
                )}
                <div className="tutorials-playlist-hero__cover-overlay">
                  <button
                    type="button"
                    className="tutorials-playlist-hero__play-btn"
                    onClick={playFirstUncompleted}
                    aria-label={tr("ui.playPlaylist")}
                  >
                    <Play size={24} fill="currentColor" />
                  </button>
                </div>
              </div>

              <div className="tutorials-playlist-hero__details">
                <div className="tutorials-playlist-hero__meta">
                  <span className="tutorials-badge">{selectedPlaylist.category}</span>
                  <span className="tutorials-video-count">
                    <ListVideo size={14} /> {tr("ui.nVideos", { count: currentVideos.length })}
                  </span>
                </div>

                <h2>{selectedPlaylist.title}</h2>
                {selectedPlaylist.description && (
                  <p className="tutorials-playlist-hero__desc">{selectedPlaylist.description}</p>
                )}

                <div className="tutorials-playlist-hero__actions">
                  <button
                    type="button"
                    className="tutorials-hero-cta"
                    onClick={playFirstUncompleted}
                  >
                    <Play size={16} fill="currentColor" />
                    <span>
                      {currentPlaylistSummary.completed > 0 && currentPlaylistSummary.completed < currentPlaylistSummary.total
                        ? tr("ui.continueWatching")
                        : tr("ui.startPlaylist")}
                    </span>
                  </button>

                  <div className="tutorials-playlist-hero__progress-box">
                    <span>{progressLabel(currentPlaylistSummary.completed, currentPlaylistSummary.total)}</span>
                    <span className="tutorial-card__progress-track" aria-hidden="true">
                      <i
                        style={{
                          width: `${currentPlaylistSummary.total ? (currentPlaylistSummary.completed / currentPlaylistSummary.total) * 100 : 0}%`,
                        }}
                      />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="tutorials-playlist-section-header">
              <h3>{tr("ui.videosInThisPlaylist")}{currentVideos.length})</h3>
            </div>

            <div className="tutorials-video-list-view">
              {currentVideos.map((video, index) => {
                const isCompleted = progress[video.videoId]?.status === "completed";
                const isStarted = progress[video.videoId]?.status === "started";
                const thumb = videoThumbnail(video);

                return (
                  <article
                    key={video.videoId}
                    className={`tutorial-list-item ${isCompleted ? "is-complete" : ""}`}
                    onClick={() => watchVideo(video)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        watchVideo(video);
                      }
                    }}
                  >
                    <div className="tutorial-list-item__index">
                      {isCompleted ? <CheckCircle2 size={18} className="is-success" /> : <span>{index + 1}</span>}
                    </div>

                    <div
                      className="tutorial-list-item__thumb"
                      style={thumb ? { backgroundImage: `url("${thumb}")` } : undefined}
                    >
                      {!thumb && <Play size={20} />}
                      <span className="tutorial-list-item__hover-play">
                        <Play size={16} fill="currentColor" />
                      </span>
                      {video.duration && (
                        <span className="tutorial-list-item__duration">
                          <Clock3 size={11} /> {video.duration}
                        </span>
                      )}
                    </div>

                    <div className="tutorial-list-item__info">
                      <div className="tutorial-list-item__heading">
                        <h4>{video.title}</h4>
                      </div>
                      {video.description && (
                        <p className="tutorial-list-item__desc">{video.description}</p>
                      )}
                    </div>

                    <div className="tutorial-list-item__actions">
                      <span className={`tutorial-status-pill ${isCompleted ? "is-complete" : isStarted ? "is-started" : ""}`}>
                        {isCompleted ? tr("ui.completed") : isStarted ? tr("ui.inProgress") : tr("ui.notStarted")}
                      </span>
                      <button
                        type="button"
                        className="tutorial-item-play-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          watchVideo(video);
                        }}
                        title={tr("ui.opensOnYoutubeInYourBrowser")}
                      >
                        <ExternalLink size={14} />
                        <span>{tr("ui.watchOnYoutube")}</span>
                      </button>
                      <button
                        type="button"
                        className={isCompleted ? "tutorial-action is-complete" : "tutorial-action"}
                        onClick={(e) => {
                          e.stopPropagation();
                          setCompletion(video, !isCompleted);
                        }}
                      >
                        <CheckCircle2 size={14} />
                        <span>{isCompleted ? tr("ui.completed") : tr("ui.markComplete")}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : (
          /* ==================== 1ST LEVEL: ALL PLAYLISTS CATALOG ==================== */
          <>
            <header className="app-page__header tutorials-page__header">
              <div className="app-page__header-copy tutorials-page__header-copy">
                <p className="app-page__eyebrow">{tr("ui.learnMakechurcheazy")}</p>
                <h1 className="app-page__title">{tr("ui.tutorials")}</h1>
                <p className="app-page__subtitle">{tr("ui.stepByStepTrainingForYourService")}</p>
              </div>
              <div className="app-page__actions">
                <WatchTutorialButton page="tutorials" size="compact" />
                <button className="tutorials-refresh" type="button" onClick={() => void loadCatalogue(true)} disabled={refreshing}>
                  <RefreshCw size={16} className={refreshing ? "tutorials-refresh__icon--spinning" : undefined} />
                  {refreshing ? tr("ui.checking") : tr("ui.refresh")}
                </button>
              </div>
            </header>

            <section className="tutorials-toolbar" aria-label={tr("ui.findTutorials")}>
              <label className="tutorials-search">
                <Search size={17} aria-hidden="true" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={tr("ui.searchTutorials")}
                  aria-label={tr("ui.searchTutorials")}
                />
              </label>
              <div className="tutorials-categories" role="tablist" aria-label={tr("ui.tutorialCategories")}>
                {categories.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={category === item}
                    className={category === item ? "tutorials-category is-active" : "tutorials-category"}
                    onClick={() => setCategory(item)}
                  >
                    {item === "All" ? tr("ui.all") : item}
                  </button>
                ))}
              </div>
            </section>

            {loading ? (
              <div className="tutorials-empty" role="status">
                <RefreshCw size={22} className="tutorials-refresh__icon--spinning" />
                <p>{tr("ui.loadingTutorials")}</p>
              </div>
            ) : filteredPlaylists.length > 0 ? (
              <section className="tutorials-grid" aria-label={tr("ui.tutorialPlaylists")}>
                {filteredPlaylists.map((playlist) => {
                  const summary = getTutorialProgressSummary(playlist, progress);
                  const videos = getCurrentTutorialVideos(playlist);
                  const cover = playlist.thumbnailUrl || videoThumbnail(videos[0]);
                  return (
                    <button key={playlist.playlistId} type="button" className="tutorial-card" onClick={() => openPlaylist(playlist)}>
                      <div className="tutorial-card__cover" style={cover ? { backgroundImage: `url("${cover}")` } : undefined}>
                        {!cover && <BookOpen size={30} aria-hidden="true" />}
                        <span className="tutorial-card__play"><Play size={19} fill="currentColor" aria-hidden="true" /></span>
                        {playlist.featured && <span className="tutorial-card__badge">{tr("ui.featured")}</span>}
                      </div>
                      <div className="tutorial-card__body">
                        <div className="tutorial-card__meta">
                          <span>{playlist.category}</span>
                          <span><ListVideo size={14} aria-hidden="true" /> {videos.length}</span>
                        </div>
                        <h2>{playlist.title}</h2>
                        <p>{playlist.description || tr("ui.aGuidedMakechurcheazyTrainingPlaylist")}</p>
                        <div className="tutorial-card__progress">
                          <span>{progressLabel(summary.completed, summary.total)}</span>
                          <span className="tutorial-card__progress-track" aria-hidden="true"><i style={{ width: `${summary.total ? (summary.completed / summary.total) * 100 : 0}%` }} /></span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </section>
            ) : (
              <section className="tutorials-empty">
                <BookOpen size={28} aria-hidden="true" />
                <h2>{availablePlaylists.length ? tr("ui.noMatchingTutorials") : tr("ui.newTutorialsAreOnTheWay")}</h2>
                <p>{availablePlaylists.length ? tr("ui.tryADifferentSearchOrCategory") : tr("ui.detailedTrainingPlaylistsWillAppearHereAs")}</p>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
