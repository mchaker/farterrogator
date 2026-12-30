import React, { useState, useEffect, useCallback, useRef } from "react";
import { Trans, useTranslation } from "react-i18next";
import {
  App as KonstaApp,
  Page,
  Button,
  Progressbar,
} from "konsta/react";
import { AlertCircle, Wand2, Sparkles, Copy, Check } from "lucide-react";
import { Header } from "./components/Header";
import { ImageUpload } from "./components/ImageUpload";
import { ToleranceControl, ModelSettings } from "./components/ToleranceControl";
import { Results } from "./components/Results";
import { Spinner } from "./components/Spinner";
import { Skeleton } from "./components/Skeleton";
import {
  generateTags,
  fetchBatchTags,
  fetchAvailableModels,
  checkHealth,
} from "./services/taggerService";
import { fetchArtistMatches } from "./services/kaloscopeService";
import { loadTagDatabase } from "./services/tagService";
import {
  AppState,
  InterrogationResult,
  TaggingSettings,
  BackendConfig,
  BatchResult,
  ArtistMatch,
  TaggerModelInfo,
  BackendHealth,
  I18nError,
} from "./types";
import { useTheme } from "./hooks/useTheme";

const currentYear = new Date().getFullYear();
const copyrightYear = currentYear > 2025 ? `2025-${currentYear}` : "2025";

const MAIN_BACKEND_URL = "https://localtagger.gpu.garden";
const FALLBACK_BACKEND_URL = "https://mooshie-localtagger.hf.space";

const DEFAULT_BACKEND_CONFIG: BackendConfig = {
  taggerModel: "wd-eva02-canary-2026",
  taggerBaseUrl: MAIN_BACKEND_URL,
  autoFallback: true,
};

const App: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [result, setResult] = useState<InterrogationResult | null>(null);
  const [batchResults, setBatchResults] = useState<Record<
    string,
    BatchResult
  > | null>(null);
  const [artistMatches, setArtistMatches] = useState<ArtistMatch[] | null>(
    null,
  );
  const [isMatchingArtists, setIsMatchingArtists] = useState(false);
  const [useSafebooru, setUseSafebooru] = useState(true);
  const [copiedBatchFile, setCopiedBatchFile] = useState<string | null>(null);
  const batchCopyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (batchCopyTimerRef.current) clearTimeout(batchCopyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  // Warm the tag database so the first interrogation doesn't wait on it
  useEffect(() => {
    loadTagDatabase();
  }, []);

  const [settings, setSettings] = useState<TaggingSettings>(() => {
    try {
      const saved = localStorage.getItem("taggingSettings");
      if (saved) {
        const parsed = JSON.parse(saved);
        // Migrate old triggerPhrase field to whitelist
        if (parsed.whitelist === undefined)
          parsed.whitelist = parsed.triggerPhrase ?? "";
        if (parsed.blacklist === undefined) parsed.blacklist = "";
        delete parsed.triggerPhrase;
        // Backfill tag-string params added after this config was last saved
        if (parsed.useEscape === undefined) parsed.useEscape = true;
        if (parsed.includeRanks === undefined) parsed.includeRanks = false;
        if (parsed.booruFormat === undefined) parsed.booruFormat = false;
        if (parsed.ignoreModelThresholds === undefined)
          parsed.ignoreModelThresholds = false;
        return parsed;
      }
    } catch {
      /* ignore */
    }
    return {
      thresholds: {
        general: 0.7,
        character: 0.7,
        copyright: 0.7,
        artist: 0.7,
        meta: 0.7,
        rating: 0.8,
      },
      topK: 50,
      maxTags: 0,
      whitelist: "",
      blacklist: "",
      randomize: false,
      removeUnderscores: true,
      booruFormat: false,
      useEscape: true,
      includeRanks: false,
      ignoreModelThresholds: false,
    };
  });

  // Debounced: slider drags fire many changes per second
  useEffect(() => {
    const id = setTimeout(() => {
      localStorage.setItem("taggingSettings", JSON.stringify(settings));
    }, 300);
    return () => clearTimeout(id);
  }, [settings]);

  const [backendConfig, setBackendConfig] = useState<BackendConfig>(() => {
    try {
      const saved = localStorage.getItem("backendConfig");
      if (saved) {
        const parsed = JSON.parse(saved);
        // Migrate old config shapes that had 'type' field
        if (parsed.taggerModel && parsed.taggerBaseUrl) {
          if (parsed.autoFallback === undefined)
            parsed.autoFallback =
              parsed.taggerBaseUrl === MAIN_BACKEND_URL ||
              parsed.taggerBaseUrl === FALLBACK_BACKEND_URL;
          return parsed;
        }
      }
    } catch {
      /* ignore */
    }
    return DEFAULT_BACKEND_CONFIG;
  });

  useEffect(() => {
    const id = setTimeout(() => {
      localStorage.setItem("backendConfig", JSON.stringify(backendConfig));
    }, 300);
    return () => clearTimeout(id);
  }, [backendConfig]);

  // null = list unavailable (still loading or fetch failed); the picker then
  // degrades to showing just the currently selected id
  const [models, setModels] = useState<TaggerModelInfo[] | null>(null);
  // 'unknown' until the first probe resolves; only 'down' (unreachable) gates
  // the UI, so a backend without a /health route stays fully usable.
  const [health, setHealth] = useState<BackendHealth>("unknown");

  const loadModels = useCallback(async (baseUrl: string) => {
    try {
      setModels(await fetchAvailableModels(baseUrl));
    } catch (err) {
      console.warn("Failed to load model list:", err);
    }
  }, []);

  // Debounced: the base URL input fires a change per keystroke
  useEffect(() => {
    const baseUrl = backendConfig.taggerBaseUrl?.trim();
    if (!baseUrl) {
      setHealth("unknown");
      return;
    }
    const id = setTimeout(() => {
      loadModels(baseUrl);
      checkHealth(baseUrl).then(setHealth);
    }, 500);
    return () => clearTimeout(id);
  }, [backendConfig.taggerBaseUrl, loadModels]);

  // The enabled set is server-configured and may change; if the saved model
  // is no longer offered, fall back to a recommended one
  useEffect(() => {
    if (!models || models.length === 0) return;
    if (!models.some((m) => m.id === backendConfig.taggerModel)) {
      const fallback = models.find((m) => m.recommended) ?? models[0];
      setBackendConfig((prev) => ({ ...prev, taggerModel: fallback.id }));
    }
  }, [models]);

  useEffect(() => {
    if (!backendConfig.autoFallback) return;
    if (backendConfig.taggerBaseUrl !== FALLBACK_BACKEND_URL) return;
    let cancelled = false;
    checkHealth(MAIN_BACKEND_URL).then((mainHealth) => {
      if (!cancelled && mainHealth !== "down") {
        setBackendConfig((prev) => ({
          ...prev,
          taggerBaseUrl: MAIN_BACKEND_URL,
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!backendConfig.autoFallback) return;
    if (health !== "down") return;
    if (backendConfig.taggerBaseUrl !== MAIN_BACKEND_URL) return;
    let cancelled = false;
    checkHealth(FALLBACK_BACKEND_URL).then((fallbackHealth) => {
      if (!cancelled && fallbackHealth !== "down") {
        setBackendConfig((prev) => ({
          ...prev,
          taggerBaseUrl: FALLBACK_BACKEND_URL,
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [health, backendConfig.autoFallback, backendConfig.taggerBaseUrl]);

  const [error, setError] = useState<string | null>(null);
  const [lastTaggerModel, setLastTaggerModel] = useState<string>(
    backendConfig.taggerModel,
  );
  const [loadingState, setLoadingState] = useState<{
    tags: boolean;
    progress: number;
    status: string;
  }>({
    tags: false,
    progress: 0,
    status: "",
  });
  const { theme, setTheme } = useTheme();

  const handleFilesSelect = (files: File[]) => {
    setSelectedFiles(files);
    setAppState(AppState.IDLE);
    setResult(null);
    setBatchResults(null);
    setArtistMatches(null);
    setCopiedBatchFile(null);
    setError(null);
  };

  const handleClear = () => {
    setSelectedFiles([]);
    setResult(null);
    setBatchResults(null);
    setArtistMatches(null);
    setCopiedBatchFile(null);
    setAppState(AppState.IDLE);
    setError(null);
  };

  const handleInterrogate = async () => {
    if (selectedFiles.length === 0) return;

    if (!backendConfig.taggerBaseUrl?.trim()) {
      setError(t("errors.taggerRequired"));
      setAppState(AppState.ERROR);
      return;
    }

    setAppState(AppState.ANALYZING);
    setLoadingState({ tags: true, progress: 0, status: t("status.starting") });
    setError(null);
    setResult(null);
    setBatchResults(null);
    setArtistMatches(null);
    setCopiedBatchFile(null);

    try {
      if (selectedFiles.length === 1) {
        const file = selectedFiles[0];

        // Artist similarity runs in parallel with tagging; failures are non-fatal
        setIsMatchingArtists(true);
        const artistPromise = fetchArtistMatches(
          file,
          backendConfig.taggerBaseUrl,
        )
          .then((matches) => setArtistMatches(matches))
          .catch((err) => {
            console.warn("Kaloscope artist matching unavailable:", err);
            setArtistMatches(null);
          })
          .finally(() => setIsMatchingArtists(false));

        const res = await generateTags(
          file,
          backendConfig,
          settings,
          i18n.language,
          (statusKey, progress) => {
            setLoadingState((prev) => ({
              ...prev,
              status: t(statusKey),
              progress,
            }));
          },
        );
        setResult(res);
        setLastTaggerModel(backendConfig.taggerModel);
        setAppState(AppState.SUCCESS);
        await artistPromise;
      } else {
        setLoadingState((prev) => ({
          ...prev,
          status: t("results.analyzing"),
          progress: 50,
        }));
        const results = await fetchBatchTags(
          selectedFiles,
          backendConfig,
          settings,
        );
        setBatchResults(results);
        setLastTaggerModel(backendConfig.taggerModel);
        setAppState(AppState.SUCCESS);
      }
      // Refresh `loaded` flags now that this model's weights are warm
      loadModels(backendConfig.taggerBaseUrl);
    } catch (err) {
      console.error(err);
      setAppState(AppState.ERROR);
      setError(
        err instanceof I18nError
          ? t(err.key, err.params)
          : err instanceof Error
            ? err.message
            : t("errors.unknown"),
      );
      // 404 means the model is unknown/disabled server-side; re-sync the list
      if (err instanceof I18nError && err.params?.status === 404) {
        loadModels(backendConfig.taggerBaseUrl);
      }
      // Re-probe health so the indicator reflects a backend that just went down
      checkHealth(backendConfig.taggerBaseUrl).then(setHealth);
    } finally {
      setLoadingState({ tags: false, progress: 100, status: t("status.done") });
    }
  };

  const activeTaggerModelId =
    appState === AppState.ANALYZING
      ? backendConfig.taggerModel
      : lastTaggerModel;
  const activeTaggerLabel =
    models?.find((m) => m.id === activeTaggerModelId)?.label ??
    activeTaggerModelId;

  const isSingleResultsVisible =
    appState !== AppState.ERROR &&
    selectedFiles.length === 1 &&
    (result !== null || appState === AppState.ANALYZING);
  const isBatchAnalyzing =
    appState === AppState.ANALYZING && selectedFiles.length > 1;
  const hasBatchResults =
    appState !== AppState.ERROR &&
    batchResults !== null &&
    Object.keys(batchResults).length > 0;
  const isEmptyResults =
    appState !== AppState.ERROR &&
    !isSingleResultsVisible &&
    !isBatchAnalyzing &&
    !hasBatchResults;

  return (
    <KonstaApp theme="material" className="h-full selection:bg-red-500/30">
      <Page className="flex flex-col min-h-screen">
        <Header theme={theme} setTheme={setTheme} />

        <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 lg:p-8 gap-4 sm:gap-6 lg:gap-8 flex flex-col lg:grid lg:grid-cols-[380px_1fr] xl:grid-cols-[440px_1fr] lg:items-start pb-4">
          {/* Input Panel */}
          <div className="w-full flex flex-col gap-4 sm:gap-6 shrink-0 order-1 lg:col-start-1 lg:row-start-1">
            <div className="space-y-2">
              <h2 className="text-base sm:text-lg font-semibold text-md-light-on-surface dark:text-md-dark-on-surface px-1">
                {t("upload.inputImage")}
              </h2>
              <ImageUpload
                onFilesSelect={handleFilesSelect}
                selectedFiles={selectedFiles}
                onClear={handleClear}
              />
            </div>

            <Button
              large
              rounded
              onClick={handleInterrogate}
              disabled={
                selectedFiles.length === 0 ||
                appState === AppState.ANALYZING ||
                health === "down"
              }
              className="h-12! sm:h-14! text-base font-semibold gap-2 shadow-md disabled:opacity-40"
            >
              {appState === AppState.ANALYZING ? (
                <>
                  <Spinner size="sm" />
                  <span>{t("results.analyzing")}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-5 h-5" aria-hidden="true" />
                  <span>{t("upload.interrogate")}</span>
                </>
              )}
            </Button>
          </div>

          {/* Model Settings Panel */}
          <div className="w-full order-2 lg:col-start-1 lg:row-start-2">
            <ModelSettings
              settings={settings}
              backendConfig={backendConfig}
              models={models}
              health={health}
              onSettingsChange={setSettings}
              onBackendChange={setBackendConfig}
              disabled={appState === AppState.ANALYZING}
            />
          </div>

          {/* Analysis Results Panel */}
          <div className="w-full flex-1 flex flex-col min-h-[360px] sm:min-h-[480px] lg:h-auto order-3 lg:col-start-2 lg:row-start-1 lg:row-span-3">
            <div className="flex items-center gap-3 mb-2 px-1">
              <h2 className="text-base sm:text-lg font-semibold text-md-light-on-surface dark:text-md-dark-on-surface">
                {t("results.title")}
              </h2>
            </div>

            <div className="flex-1 bg-md-light-surface-1 dark:bg-md-dark-surface-1 rounded-2xl p-4 sm:p-5 transition-colors duration-300 relative min-h-[360px] sm:min-h-[480px]">
              {isEmptyResults && (
                <div className="min-h-[320px] sm:min-h-[440px] flex flex-col items-center justify-center text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant">
                  <Sparkles
                    className="w-10 h-10 mb-3 opacity-25"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-medium opacity-70">
                    {t("results.ready")}
                  </p>
                </div>
              )}

              {appState === AppState.ERROR && (
                <div className="min-h-[320px] sm:min-h-[440px] flex flex-col items-center justify-center text-red-500 dark:text-red-400 p-6 sm:p-8 text-center">
                  <AlertCircle
                    className="w-10 h-10 mb-3 opacity-60"
                    aria-hidden="true"
                  />
                  <h3 className="text-base font-bold mb-1.5">
                    {t("results.failed")}
                  </h3>
                  <p className="text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant max-w-md text-sm">
                    {error}
                  </p>
                  <p className="mt-4 pt-3 border-t border-stone-200/70 dark:border-stone-700/60 text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant max-w-md break-all">
                    {t("results.troubleshootTagger", {
                      endpoint: backendConfig.taggerBaseUrl,
                    })}
                  </p>
                </div>
              )}

              {isSingleResultsVisible && (
                <Results
                  result={result ?? { tags: [] }}
                  settings={settings}
                  taggerModel={activeTaggerLabel}
                  loadingState={loadingState}
                  selectedFile={selectedFiles[0]}
                  artistMatches={artistMatches}
                  isMatchingArtists={isMatchingArtists}
                  useSafebooru={useSafebooru}
                  onUseSafebooruChange={setUseSafebooru}
                />
              )}

              {isBatchAnalyzing && (
                <div className="relative">
                  <h3 className="text-sm font-semibold uppercase tracking-wider mb-3">
                    {t("results.batchResults")}
                  </h3>
                  <div
                    className="absolute inset-x-0 top-7 z-10 pb-2 bg-md-light-surface-1/90 dark:bg-md-dark-surface-1/90 backdrop-blur-xs"
                    role="status"
                    aria-live="polite"
                  >
                    <div className="flex justify-between text-xs font-medium text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant mb-1.5">
                      <span>
                        {loadingState.status || t("results.analyzing")}
                      </span>
                      <span className="tabular-nums">
                        {Math.round(loadingState.progress)}%
                      </span>
                    </div>
                    <Progressbar
                      progress={Math.max(0.05, loadingState.progress / 100)}
                      className="h-1.5 rounded-full"
                    />
                  </div>
                  <ul
                    className="divide-y divide-stone-200/70 dark:divide-stone-700/60 pt-11"
                    aria-hidden="true"
                  >
                    {Array.from(
                      { length: Math.min(selectedFiles.length, 5) },
                      (_, i) => (
                        <li key={i} className="py-3 space-y-2">
                          <Skeleton className="h-4 w-44" rounded="sm" />
                          <Skeleton className="h-3.5 w-full" rounded="sm" />
                          <Skeleton className="h-3.5 w-2/3" rounded="sm" />
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              )}

              {hasBatchResults && batchResults && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="text-sm font-semibold uppercase tracking-wider">
                      {t("results.batchResults")}
                    </h3>
                    <span className="text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant tabular-nums">
                      {Object.keys(batchResults).length}
                    </span>
                  </div>
                  <ul className="divide-y divide-stone-200/70 dark:divide-stone-700/60">
                    {Object.entries(batchResults).map(
                      ([filename, data]: [string, BatchResult]) => {
                        const isCopied = copiedBatchFile === filename;
                        const copyBatchTags = () => {
                          if (window.getSelection()?.toString()) return;
                          navigator.clipboard.writeText(data.tag_string);
                          setCopiedBatchFile(filename);
                          if (batchCopyTimerRef.current) {
                            clearTimeout(batchCopyTimerRef.current);
                          }
                          batchCopyTimerRef.current = setTimeout(
                            () => setCopiedBatchFile(null),
                            2000,
                          );
                        };
                        return (
                          <li
                            key={filename}
                            className="py-1 first:pt-0 last:pb-0"
                          >
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={copyBatchTags}
                              onKeyDown={(e) => {
                                if (
                                  e.target === e.currentTarget &&
                                  (e.key === "Enter" || e.key === " ")
                                ) {
                                  e.preventDefault();
                                  copyBatchTags();
                                }
                              }}
                              aria-label={`${filename}, ${t("results.copyTags")}`}
                              className="rounded-xl p-2.5 -mx-2.5 hover:bg-md-light-surface-2 dark:hover:bg-md-dark-surface-2 focus-visible:outline-2 focus-visible:outline-primary cursor-pointer transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <h4 className="font-semibold text-sm break-all">
                                  {filename}
                                </h4>
                                <span className="inline-flex items-center gap-1 text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant shrink-0">
                                  {isCopied ? (
                                    <>
                                      <Check
                                        className="w-3.5 h-3.5 text-green-600 dark:text-green-400"
                                        aria-hidden="true"
                                      />
                                      <span>{t("results.copied")}</span>
                                    </>
                                  ) : (
                                    <Copy
                                      className="w-3.5 h-3.5 opacity-60"
                                      aria-hidden="true"
                                    />
                                  )}
                                </span>
                              </div>
                              <p className="font-mono text-xs break-all text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant leading-relaxed select-text">
                                {data.tag_string}
                              </p>
                            </div>
                          </li>
                        );
                      },
                    )}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* Other Settings Panel */}
          <div className="w-full order-4 lg:col-start-1 lg:row-start-3">
            <ToleranceControl
              settings={settings}
              onSettingsChange={setSettings}
              disabled={appState === AppState.ANALYZING}
              isBatch={selectedFiles.length > 1}
            />
          </div>
        </main>

        <footer className="px-3 sm:px-5 pb-3 pt-3 border-t border-md-light-surface-2/50 dark:border-md-dark-surface-2/50 flex flex-col items-center gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant">
          <a
            href="https://gpu.garden"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-xs hover:text-md-light-primary dark:hover:text-md-dark-primary transition-colors shrink-0"
            title="GPU Garden"
            aria-label="GPU Garden"
          >
            <img
              src="/gpu-garden-logo.webp"
              alt=""
              width={18}
              height={18}
              decoding="async"
              className="w-4.5 h-4.5 shrink-0"
              aria-hidden="true"
            />
            <span>gpu.garden</span>
          </a>

          <p className="text-center opacity-70 leading-relaxed w-full sm:w-auto sm:flex-1 sm:min-w-0 sm:px-2 order-3 sm:order-2 break-words">
            {t("app.copyright", { year: copyrightYear })}
          </p>

          <span className="shrink-0 order-2 sm:order-3">
            <Trans
              i18nKey="app.madeBy"
              components={{
                mooshieblob: (
                  <a
                    href="https://mooshieblob.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-md-light-primary dark:hover:text-md-dark-primary transition-colors"
                  />
                ),
                ashtaka: (
                  <a
                    href="https://github.com/AshtakaOOf"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-md-light-primary dark:hover:text-md-dark-primary transition-colors"
                  />
                ),
              }}
            />
          </span>
        </footer>
      </Page>
    </KonstaApp>
  );
};

export default App;
