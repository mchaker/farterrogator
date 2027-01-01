import React, { useState, useMemo, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import { Button, Progressbar, Checkbox, Chip, Toast } from "konsta/react";
import {
  Copy,
  Check,
  Hash,
  Tag as TagIcon,
  User,
  Palette,
  Layers,
  Cpu,
  Shield,
  Globe,
  Download,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import {
  InterrogationResult,
  TaggingSettings,
  Tag,
  TagCategory,
  LoadingState,
  ArtistMatch,
} from "../types";
import { embedPngMetadata } from "../services/pngMetadata";
import {
  formatTagName,
  formatTagString,
  normalizeTagName,
  parseTagList,
} from "../services/taggerService";
import { Spinner } from "./Spinner";
import { Skeleton } from "./Skeleton";

interface ResultsProps {
  result: InterrogationResult;
  settings: TaggingSettings;
  taggerModel: string;
  loadingState: LoadingState;
  selectedFile: File | null;
  artistMatches?: ArtistMatch[] | null;
  isMatchingArtists?: boolean;
  useSafebooru?: boolean;
  onUseSafebooruChange?: (value: boolean) => void;
}

const TAG_SKELETON_WIDTHS = [
  "w-16",
  "w-24",
  "w-20",
  "w-28",
  "w-14",
  "w-32",
  "w-20",
  "w-24",
  "w-16",
  "w-28",
  "w-20",
  "w-14",
  "w-24",
  "w-32",
  "w-20",
  "w-16",
  "w-28",
  "w-24",
];

const ARTIST_SKELETON_WIDTHS = ["w-36", "w-28", "w-44", "w-32", "w-40"];

const modelChipClass = "h-5! rounded-sm! px-1.5! text-xs! font-normal! normal-case tracking-normal bg-black/5! dark:bg-white/10! text-md-light-on-surface-variant! dark:text-md-dark-on-surface-variant!";

export const Results: React.FC<ResultsProps> = ({
  result,
  settings,
  taggerModel,
  loadingState,
  selectedFile,
  artistMatches,
  isMatchingArtists,
  useSafebooru = true,
  onUseSafebooruChange,
}) => {
  const { t } = useTranslation();
  const [copiedTags, setCopiedTags] = useState(false);
  const [isEmbedding, setIsEmbedding] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const [artistPreview, setArtistPreview] = useState<{
    name: string;
    url: string | null;
    loading: boolean;
    x: number;
    y: number;
  } | null>(null);
  const artistTouch = useRef(false);
  const previewCache = useRef<Map<string, string | null>>(new Map());
  const previewHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const postCountCache = useRef<Map<string, Record<string, number>>>(new Map());
  const [artistPostCounts, setArtistPostCounts] = useState<
    Record<string, number>
  >({});
  const booruHost = useSafebooru
    ? "https://safebooru.donmai.us"
    : "https://danbooru.donmai.us";

  useEffect(() => {
    return () => {
      if (previewHideTimer.current) clearTimeout(previewHideTimer.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!artistPreview) return;
    const dismiss = () => setArtistPreview(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-artist-trigger]")) dismiss();
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", dismiss, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", dismiss, true);
    };
  }, [artistPreview]);

  useEffect(() => {
    if (!artistMatches || artistMatches.length === 0) return;
    const names = artistMatches.map((artist) => artist.name);
    const cacheKey = `${booruHost}:${names.join(",")}`;
    const cached = postCountCache.current.get(cacheKey);
    if (cached) {
      setArtistPostCounts(cached);
      return;
    }
    setArtistPostCounts({});
    fetch(
      `${booruHost}/tags.json?search[name_comma]=${encodeURIComponent(names.join(","))}&limit=${names.length}`,
    )
      .then((res) => res.json())
      .then((data: { name: string; post_count?: number }[]) => {
        const counts: Record<string, number> = {};
        names.forEach((name) => (counts[name] = 0));
        if (Array.isArray(data)) {
          data.forEach((tag) => (counts[tag.name] = tag.post_count ?? 0));
        }
        postCountCache.current.set(cacheKey, counts);
        setArtistPostCounts(counts);
      })
      .catch(() => {});
  }, [artistMatches, booruHost]);

  const handleArtistEnter = async (
    artistName: string,
    e: React.MouseEvent<HTMLElement>,
    touch = false,
  ) => {
    if (previewHideTimer.current) clearTimeout(previewHideTimer.current);
    const rect = e.currentTarget.getBoundingClientRect();
    const previewSize = 240;
    let x = rect.left - previewSize - 8;
    if (x < 8) {
      x = rect.right + 8;
    }
    if (touch) x = (window.innerWidth - previewSize) / 2;
    x = Math.max(8, Math.min(x, window.innerWidth - previewSize - 8));
    const touchY = rect.top >= previewSize + 16 ? rect.top - previewSize - 8 : rect.bottom + 8;
    const y = Math.max(
      8,
      Math.min(
        touch ? touchY : rect.top + rect.height / 2 - previewSize / 2,
        window.innerHeight - previewSize - 8,
      ),
    );

    // Serve repeat hovers from cache (both found URLs and confirmed misses)
    const cacheKey = `${booruHost}:${artistName}`;
    const cached = previewCache.current.get(cacheKey);
    if (cached !== undefined) {
      setArtistPreview({ name: artistName, url: cached, loading: false, x, y });
      return;
    }

    setArtistPreview({ name: artistName, url: null, loading: true, x, y });
    try {
      const res = await fetch(
        `${booruHost}/posts.json?tags=${encodeURIComponent(artistName + " -rating:e -rating:q")}&limit=1&random=true`,
      );
      const data = await res.json();
      const url: string | null =
        data.length > 0
          ? (data[0].large_file_url ??
            data[0].sample_file_url ??
            data[0].preview_file_url ??
            null)
          : null;
      previewCache.current.set(cacheKey, url);
      setArtistPreview((prev) =>
        prev?.name === artistName ? { ...prev, url, loading: false } : prev,
      );
    } catch {
      setArtistPreview((prev) =>
        prev?.name === artistName
          ? { ...prev, url: null, loading: false }
          : prev,
      );
    }
  };

  const handleArtistLeave = () => {
    previewHideTimer.current = setTimeout(() => setArtistPreview(null), 150);
  };

  const showToast = (
    message: string,
    tone: "success" | "error" = "success",
  ) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 2500);
  };

  const processedTags = useMemo(() => {
    const blacklist = parseTagList(settings.blacklist);
    const whitelistNames = (settings.whitelist ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const whitelistSet = new Set(whitelistNames.map(normalizeTagName));

    let tags = result.tags.filter((tag) => {
      const norm = normalizeTagName(tag.name);
      if (blacklist.has(norm)) return false;
      if (whitelistSet.has(norm)) return false; // re-added below at full score
      const threshold = settings.thresholds[tag.category] ?? 0.5;
      return tag.score >= threshold;
    });

    tags.sort((a, b) => b.score - a.score);
    tags = tags.slice(0, settings.topK);

    if (settings.randomize) {
      for (let i = tags.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tags[i], tags[j]] = [tags[j], tags[i]];
      }
    }

    // Whitelist tags are always included, ahead of everything else
    const whitelistTags: Tag[] = whitelistNames.map((name) => ({
      name,
      score: 1,
      category: "general",
    }));
    return [...whitelistTags, ...tags];
  }, [result.tags, settings]);

  const formatTag = (name: string) => formatTagName(name, settings);

  // Boorus set the rating as its own field, so booru format leaves rating tags
  // out of the string.
  const tagString = useMemo(
    () =>
      formatTagString(
        processedTags
          .filter((item) => !(settings.booruFormat && item.category === "rating"))
          .map((item) => item.name),
        settings,
      ),
    [
      processedTags,
      settings.removeUnderscores,
      settings.useEscape,
      settings.booruFormat,
    ],
  );

  const handleCopyTags = () => {
    navigator.clipboard.writeText(tagString);
    setCopiedTags(true);
    showToast(t("results.tagsCopied"));
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedTags(false), 2000);
  };

  const handleDownloadNai = async (content: string, suffix: string) => {
    if (!selectedFile) return;
    setIsEmbedding(true);
    try {
      const blob = await embedPngMetadata(selectedFile, content);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = selectedFile.name.replace(/\.[^/.]+$/, "") + suffix;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Failed to embed metadata", error);
      showToast(t("results.embedFailed"), "error");
    } finally {
      setIsEmbedding(false);
    }
  };

  const getCategoryColor = (category: TagCategory) => {
    switch (category) {
      case "copyright":
        return "text-purple-700 bg-purple-100 dark:text-purple-200 dark:bg-purple-500/25";
      case "character":
        return "text-green-700 bg-green-100 dark:text-green-200 dark:bg-green-500/25";
      case "artist":
        return "text-amber-700 bg-amber-100 dark:text-amber-200 dark:bg-amber-500/25";
      case "meta":
        return "text-slate-600 bg-slate-200/70 dark:text-slate-300 dark:bg-slate-500/25";
      case "rating":
        return "text-rose-700 bg-rose-100 dark:text-rose-200 dark:bg-rose-500/25";
      case "general":
      default:
        return "text-blue-700 bg-blue-100 dark:text-blue-200 dark:bg-blue-500/25";
    }
  };

  const getCategoryIcon = (category: TagCategory) => {
    switch (category) {
      case "copyright":
        return <Globe className="w-3 h-3" />;
      case "character":
        return <User className="w-3 h-3" />;
      case "artist":
        return <Palette className="w-3 h-3" />;
      case "meta":
        return <Cpu className="w-3 h-3" />;
      case "rating":
        return <Shield className="w-3 h-3" />;
      case "general":
      default:
        return <Layers className="w-3 h-3" />;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Tags */}
      <section className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <h3 className="text-sm font-semibold text-md-light-on-surface dark:text-md-dark-on-surface uppercase tracking-wider flex items-center gap-2 min-w-0">
            <Hash className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t("results.technicalTags")}</span>
            <span className="text-xs font-normal normal-case tracking-normal text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant min-w-0 tabular-nums inline-flex items-center gap-1.5">
              {loadingState.tags ? (
                <Skeleton className="w-6 h-3.5" rounded="sm" />
              ) : (
                <span>{processedTags.length}</span>
              )}
              <Chip component="span" className={modelChipClass + " min-w-0"}>
                <span className="truncate">{taggerModel}</span>
              </Chip>
            </span>
          </h3>
          <div className="flex gap-2 items-center shrink-0">
            <Button
              small
              rounded
              tonal
              inline
              onClick={handleCopyTags}
              disabled={loadingState.tags || processedTags.length === 0}
              className="gap-1.5 text-xs disabled:opacity-50"
              aria-label={
                copiedTags ? t("results.copied") : t("results.copyAll")
              }
            >
              {copiedTags ? (
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {copiedTags ? t("results.copied") : t("results.copyAll")}
            </Button>
            <Button
              small
              rounded
              inline
              onClick={() => handleDownloadNai(tagString, "_nai_tags.png")}
              disabled={
                loadingState.tags ||
                processedTags.length === 0 ||
                isEmbedding ||
                !selectedFile
              }
              className="gap-1.5 text-xs disabled:opacity-50"
              aria-label={t("results.downloadNai")}
            >
              {isEmbedding ? (
                <Spinner size="xs" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {t("results.naiReady")}
            </Button>
          </div>
        </div>

        <div className="relative min-h-[260px]">
          {loadingState.tags ? (
            <>
              <div
                className="absolute inset-x-0 top-0 z-10 pb-2 bg-md-light-surface-1/90 dark:bg-md-dark-surface-1/90 backdrop-blur-xs"
                role="status"
                aria-live="polite"
              >
                <div className="flex justify-between text-xs font-medium text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant mb-1.5">
                  <span>{loadingState.status || t("results.processing")}</span>
                  <span className="tabular-nums">
                    {Math.round(loadingState.progress)}%
                  </span>
                </div>
                <Progressbar
                  progress={Math.max(0.05, loadingState.progress / 100)}
                  className="h-1.5 rounded-full"
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-11" aria-hidden="true">
                {TAG_SKELETON_WIDTHS.map((widthClass, i) => (
                  <Skeleton
                    key={i}
                    className={`h-8 ${widthClass}`}
                    rounded="lg"
                  />
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap gap-2">
              {processedTags.map((tag) => (
                <button
                  key={tag.name}
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(formatTag(tag.name));
                    showToast(
                      t("results.copiedItem", { item: formatTag(tag.name) }),
                    );
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-medium cursor-pointer transition-transform hover:scale-105 active:scale-95 ${getCategoryColor(tag.category)}`}
                  title={`${t("results.score")}: ${(tag.score * 100).toFixed(0)}%`}
                  aria-label={`${formatTag(tag.name)}, ${t("results.score")}: ${(tag.score * 100).toFixed(0)}%`}
                >
                  <span className="opacity-55" aria-hidden="true">
                    {getCategoryIcon(tag.category)}
                  </span>
                  <span className="font-mono font-medium">
                    {formatTag(tag.name)}
                  </span>
                  <span
                    className="ml-0.5 text-[11px] font-mono tabular-nums opacity-65"
                    aria-hidden="true"
                  >
                    {tag.score.toFixed(2)}
                  </span>
                </button>
              ))}
              {processedTags.length === 0 && (
                <div className="w-full text-center py-12 text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant opacity-60">
                  <TagIcon
                    className="w-10 h-10 mx-auto mb-2 opacity-30"
                    aria-hidden="true"
                  />
                  <p className="text-sm">{t("results.noTags")}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Raw tag string */}
        {(loadingState.tags || processedTags.length > 0) && (
          <div className="mt-4 pt-3 border-t border-stone-200/70 dark:border-stone-700/60">
            {loadingState.tags ? (
              <div aria-hidden="true">
                <Skeleton className="h-3.5 w-full" rounded="sm" />
                <Skeleton className="h-3.5 w-3/4 mt-2" rounded="sm" />
              </div>
            ) : (
              <p className="text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant font-mono wrap-break-word leading-relaxed select-text">
                {tagString}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Artist Similarity (Kaloscope) */}
      {(isMatchingArtists || (artistMatches && artistMatches.length > 0)) && (
        <section className="flex flex-col pt-4 border-t border-stone-200/70 dark:border-stone-700/60">
          <div className="flex flex-col items-start gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="text-sm font-semibold text-md-light-on-surface dark:text-md-dark-on-surface uppercase tracking-wider flex items-center gap-2 min-w-0">
              <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t("results.artistSimilarity")}</span>
              <Chip component="span" className={modelChipClass + " shrink-0"}>
                Kaloscope 3.0
              </Chip>

            </h3>
            {onUseSafebooruChange && (
              <Checkbox
                checked={useSafebooru}
                onChange={() => onUseSafebooruChange(!useSafebooru)}
                className="k-checkbox-sm flex items-center gap-1.5 text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant shrink-0"
              >
                {t("results.useSafebooru")}
              </Checkbox>
            )}
          </div>

          {isMatchingArtists ? (
            <ul
              role="status"
              aria-live="polite"
              aria-label={t("results.matchingArtists")}
              className="space-y-1 pt-1"
            >
              {ARTIST_SKELETON_WIDTHS.map((widthClass, i) => (
                <li key={i} className="h-9 flex items-center gap-3 px-2.5">
                  <Skeleton className="w-5 h-3.5 shrink-0" rounded="sm" />
                  <Skeleton className={`h-3.5 ${widthClass}`} rounded="sm" />
                  <Skeleton
                    className="w-10 h-3 ml-auto shrink-0"
                    rounded="sm"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-0.5">
              {artistMatches!.map((artist, i) => {
                const isTop = i < 5;
                const formattedArtist = formatTag(artist.name);
                const copyArtist = () => {
                  navigator.clipboard.writeText(formattedArtist);
                  showToast(
                    t("results.copiedItem", { item: formattedArtist }),
                  );
                };

                return (
                  <li
                    key={artist.name}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") handleArtistEnter(artist.name, e);
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === "mouse") handleArtistLeave();
                    }}
                    className={`flex items-center rounded-xl hover:bg-md-light-surface-3 dark:hover:bg-md-dark-surface-3 transition-colors ${!isTop ? "opacity-45 hover:opacity-80" : ""}`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      data-artist-trigger
                      onPointerDown={(e) => {
                        artistTouch.current = e.pointerType === "touch";
                      }}
                      onClick={(e) => {
                        if (artistTouch.current && e.detail !== 0) {
                          if (artistPreview?.name !== artist.name) {
                            handleArtistEnter(artist.name, e, true);
                            return;
                          }
                          setArtistPreview(null);
                        }
                        copyArtist();
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.target === e.currentTarget &&
                          (e.key === "Enter" || e.key === " ")
                        ) {
                          e.preventDefault();
                          copyArtist();
                        }
                      }}
                      title={t("results.copyArtist")}
                      aria-label={`${formattedArtist}, ${t("results.copyArtist")}`}
                      className="flex-1 flex items-center gap-3 px-2.5 py-1.5 min-w-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <span
                        className={`w-5 shrink-0 text-center text-xs font-bold tabular-nums ${isTop ? "text-primary dark:text-md-dark-primary" : "text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant"}`}
                      >
                        {i + 1}
                      </span>
                      <span className="flex-1 min-w-0 text-sm font-medium font-mono truncate text-md-light-on-surface dark:text-md-dark-on-surface">
                        {formattedArtist}
                      </span>
                      {artistPostCounts[artist.name] !== undefined && (
                        <span className="shrink-0 text-xs tabular-nums text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant opacity-60">
                          {artistPostCounts[artist.name].toLocaleString()}
                        </span>
                      )}
                    </div>
                    <a
                      href={`${booruHost}/artists/show_or_new?name=${encodeURIComponent(artist.name)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 p-1.5 mr-1 rounded-lg text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant hover:text-primary dark:hover:text-md-dark-primary transition-colors"
                      title={
                        useSafebooru
                          ? t("results.openOnSafebooru")
                          : t("results.openOnDanbooru")
                      }
                      aria-label={
                        useSafebooru
                          ? t("results.openArtistOnSafebooru", {
                              artist: formattedArtist,
                            })
                          : t("results.openArtistOnDanbooru", {
                              artist: formattedArtist,
                            })
                      }
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {artistPreview &&
        createPortal(
          <div
            className="fixed z-50 pointer-events-none"
            style={{ left: artistPreview.x, top: artistPreview.y }}
          >
            <div className="w-60 aspect-square rounded-2xl overflow-hidden shadow-2xl ring-1 ring-black/10 dark:ring-white/10 bg-md-light-surface-2 dark:bg-md-dark-surface-2">
              {artistPreview.loading ? (
                <Skeleton className="w-full h-full" rounded="none" />
              ) : artistPreview.url ? (
                <img
                  src={artistPreview.url}
                  alt=""
                  width={240}
                  height={240}
                  decoding="async"
                  className="w-full h-full object-contain block"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant opacity-50">
                  {t("results.noPreview")}
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}

      {createPortal(
        <Toast
          opened={toast !== null}
          position="center"
          className="pointer-events-none motion-reduce:transition-none"
          colors={{
            textMaterial: "text-md-light-on-surface dark:text-md-dark-on-surface",
          }}
          role={toast?.tone === "error" ? "alert" : "status"}
        >
          {toast && (
            <div className="flex items-center gap-3 text-sm">
              {toast.tone === "error" ? (
                <AlertCircle className="size-5 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
              ) : (
                <Check className="size-5 shrink-0 text-md-light-primary dark:text-md-dark-primary" aria-hidden="true" />
              )}
              <span className="wrap-anywhere">{toast.message}</span>
            </div>
          )}
        </Toast>,
        document.body,
      )}
    </div>
  );
};
