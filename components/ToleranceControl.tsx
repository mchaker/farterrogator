import React, { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BlockTitle,
  List,
  ListItem,
  ListInput,
  Toggle,
  Range,
  Checkbox,
} from "konsta/react";
import {
  Shuffle,
  Layers,
  User,
  Palette,
  Cpu,
  Type,
  Shield,
  Globe,
  Server,
  Link2,
  RotateCcw,
  Wifi,
  WifiOff,
  Parentheses,
  Hash,
  Space,
} from "lucide-react";
import {
  TaggingSettings,
  TagCategory,
  BackendConfig,
  TaggerModelInfo,
  BackendHealth,
} from "../types";
import { InfoTip } from "./InfoTip";

const focusRowInput = (e: React.MouseEvent<HTMLElement>) => {
  const target = e.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLSelectElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.closest("button, a"))
  ) {
    return;
  }
  const control = e.currentTarget.querySelector<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >("input, select, textarea");
  if (!control || control.disabled) return;
  control.focus();
  if (control instanceof HTMLSelectElement && "showPicker" in control) {
    try {
      control.showPicker();
    } catch {
      /* ignore unsupported showPicker */
    }
  }
};

interface ModelSettingsProps {
  settings: TaggingSettings;
  backendConfig: BackendConfig;
  models: TaggerModelInfo[] | null;
  health: BackendHealth;
  onSettingsChange: (settings: TaggingSettings) => void;
  onBackendChange: (config: BackendConfig) => void;
  disabled?: boolean;
}

export const ModelSettings: React.FC<ModelSettingsProps> = ({
  settings,
  backendConfig,
  models,
  health,
  onSettingsChange,
  onBackendChange,
  disabled,
}) => {
  const { t } = useTranslation();

  // Group the server's model list by group, preserving server order
  const modelGroups = useMemo(() => {
    const byGroup = new Map<string, TaggerModelInfo[]>();
    (models ?? []).forEach((m) => {
      const list = byGroup.get(m.group) ?? [];
      list.push(m);
      byGroup.set(m.group, list);
    });
    return [...byGroup.entries()];
  }, [models]);

  const selectedModel = models?.find((m) => m.id === backendConfig.taggerModel);

  const handleModelChange = (id: string) => {
    onBackendChange({ ...backendConfig, taggerModel: id });
    // Re-seed the thresholds from the newly selected model's defaults,
    // unless the user opted to keep their own threshold values.
    const info = models?.find((m) => m.id === id);
    if (info && !settings.ignoreModelThresholds) {
      onSettingsChange({
        ...settings,
        thresholds: {
          ...settings.thresholds,
          ...info.default_thresholds,
          general: info.default_threshold,
          character: info.default_character_threshold,
        },
      });
    }
  };

  return (
    <div>
      {/* Backend & model */}
      <div className="flex items-center justify-between gap-2 min-h-6 px-4 mb-2">
        <BlockTitle className="m-0! p-0!">
          {t("settings.backend.sectionTitle")}
        </BlockTitle>
        <div className="flex items-center gap-2 shrink-0">
          {selectedModel?.gated && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[11px] font-medium">
              <span>{t("settings.backend.gated")}</span>
              <InfoTip
                content={t("settings.backend.gatedHint")}
                label={t("settings.backend.gated")}
              />
            </span>
          )}
          {selectedModel && !selectedModel.loaded && (
            <span className="inline-flex items-center gap-1 text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant">
              <span>{t("settings.backend.coldStart")}</span>
              <InfoTip
                content={t("settings.backend.warmupHint")}
                label={t("settings.backend.coldStart")}
              />
            </span>
          )}
        </div>
      </div>

      <List strong inset className="m-0!">
        <ListInput
          label={t("settings.backend.model")}
          type="select"
          dropdown
          media={<Server className="w-5 h-5" aria-hidden="true" />}
          value={backendConfig.taggerModel}
          disabled={disabled}
          onClick={focusRowInput}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
            handleModelChange(e.target.value);
          }}
        >
          {models ? (
            modelGroups.map(([group, groupModels]) => {
              const groupLabel = t(`settings.backend.families.${group}`, {
                defaultValue: group,
              });
              return (
                <optgroup key={group} label={groupLabel}>
                  {groupModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {`${m.recommended ? "★ " : ""}${m.label}${m.gated ? ` [${t("settings.backend.gated")}]` : ""} · ${t(
                        `settings.backend.models.${m.id}`,
                        { defaultValue: m.description },
                      )}`}
                    </option>
                  ))}
                </optgroup>
              );
            })
          ) : (
            // Model list not loaded (yet); keep the saved selection usable
            <option value={backendConfig.taggerModel}>
              {backendConfig.taggerModel}
            </option>
          )}
        </ListInput>
        <ListInput
          label={t("settings.backend.baseUrl")}
          type="url"
          media={<Link2 className="w-5 h-5" aria-hidden="true" />}
          value={backendConfig.taggerBaseUrl}
          placeholder="https://localtagger.gpu.garden"
          disabled={disabled}
          onClick={focusRowInput}
          inputClassName="font-mono text-xs"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            onBackendChange({ ...backendConfig, taggerBaseUrl: e.target.value })
          }
        />
      </List>

      <div className="flex items-center justify-between gap-2 px-4 pt-2 min-h-6">
        {health === "down" ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
            <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t("settings.backend.offline")}</span>
            <InfoTip
              content={t("settings.backend.offlineHint")}
              label={t("settings.backend.offline")}
            />
          </span>
        ) : health === "ok" ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-green-600 dark:text-green-400">
            <Wifi className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{t("settings.backend.onlineHint")}</span>
          </span>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() =>
            onBackendChange({
              ...backendConfig,
              taggerBaseUrl: "https://mooshie-localtagger.hf.space",
            })
          }
          disabled={
            disabled ||
            backendConfig.taggerBaseUrl === "https://mooshie-localtagger.hf.space"
          }
          className="flex items-center gap-1 text-xs text-primary dark:text-md-dark-primary hover:underline disabled:opacity-30 disabled:no-underline disabled:cursor-default transition-opacity cursor-pointer"
        >
          <Globe className="w-3 h-3" aria-hidden="true" />
          {t("settings.backend.useFallback")}
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 px-4 pt-1 min-h-6">
        <Checkbox
          checked={backendConfig.autoFallback}
          disabled={disabled}
          onChange={() =>
            onBackendChange({
              ...backendConfig,
              autoFallback: !backendConfig.autoFallback,
            })
          }
          className="k-checkbox-sm gap-1.5 items-center text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant hover:underline disabled:no-underline"
        >
          {t("settings.backend.autoFallback")}
        </Checkbox>
        <button
          type="button"
          onClick={() =>
            onBackendChange({
              ...backendConfig,
              taggerBaseUrl: "https://localtagger.gpu.garden",
            })
          }
          disabled={
            disabled ||
            backendConfig.taggerBaseUrl === "https://localtagger.gpu.garden"
          }
          className="flex items-center gap-1 text-xs text-primary dark:text-md-dark-primary hover:underline disabled:opacity-30 disabled:no-underline disabled:cursor-default transition-opacity cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          {t("settings.backend.resetToDefault")}
        </button>
      </div>
    </div>
  );
};

interface ToleranceControlProps {
  settings: TaggingSettings;
  onSettingsChange: (settings: TaggingSettings) => void;
  disabled?: boolean;
  isBatch?: boolean;
}

export const ToleranceControl: React.FC<ToleranceControlProps> = ({
  settings,
  onSettingsChange,
  disabled,
  isBatch,
}) => {
  const { t } = useTranslation();
  const [isAdvanced, setIsAdvanced] = useState(false);
  const idPrefix = useId();

  const updateThreshold = (category: TagCategory, value: number) => {
    onSettingsChange({
      ...settings,
      thresholds: { ...settings.thresholds, [category]: value },
    });
  };

  const updateOverallThreshold = (value: number) => {
    onSettingsChange({
      ...settings,
      thresholds: {
        general: value,
        character: value,
        copyright: value,
        artist: value,
        meta: value,
        rating: 0.8,
      },
    });
  };

  const resetOutputValues = () => {
    onSettingsChange({
      ...settings,
      topK: 50,
      maxTags: 0,
      whitelist: "",
      blacklist: "",
      randomize: false,
      removeUnderscores: true,
      booruFormat: false,
      useEscape: true,
      includeRanks: false,
    });
  };

  const resetThresholds = () => {
    onSettingsChange({
      ...settings,
      thresholds: {
        general: 0.7,
        character: 0.7,
        copyright: 0.7,
        artist: 0.7,
        meta: 0.7,
        rating: 0.8,
      },
    });
  };

  const categories: {
    id: TagCategory;
    label: string;
    icon: React.ReactNode;
    color: string;
  }[] = [
    {
      id: "copyright",
      label: t("settings.categories.copyright"),
      icon: <Globe className="w-4 h-4" aria-hidden="true" />,
      color: "text-purple-600 dark:text-purple-400",
    },
    {
      id: "character",
      label: t("settings.categories.character"),
      icon: <User className="w-4 h-4" aria-hidden="true" />,
      color: "text-green-600 dark:text-green-400",
    },
    {
      id: "artist",
      label: t("settings.categories.artist"),
      icon: <Palette className="w-4 h-4" aria-hidden="true" />,
      color: "text-amber-600 dark:text-amber-400",
    },
    {
      id: "general",
      label: t("settings.categories.general"),
      icon: <Layers className="w-4 h-4" aria-hidden="true" />,
      color: "text-blue-600 dark:text-blue-400",
    },
    {
      id: "meta",
      label: t("settings.categories.meta"),
      icon: <Cpu className="w-4 h-4" aria-hidden="true" />,
      color: "text-slate-600 dark:text-slate-400",
    },
    {
      id: "rating",
      label: t("settings.categories.rating"),
      icon: <Shield className="w-4 h-4" aria-hidden="true" />,
      color: "text-rose-600 dark:text-rose-400",
    },
  ];

  const sliderRow = (
    id: string,
    label: React.ReactNode,
    value: number,
    display: string,
    onInput: (v: number) => void,
    min: number,
    max: number,
    step: number,
  ) => (
    <div className="flex w-full flex-col gap-1">
      <div className="flex items-center justify-between text-sm">
        <label htmlFor={id} className="cursor-pointer">
          {label}
        </label>
        <span className="font-mono text-xs tabular-nums text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant">
          {display}
        </span>
      </div>
      <Range
        inputId={id}
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onInput={(e: React.ChangeEvent<HTMLInputElement>) =>
          onInput(parseFloat(e.target.value))
        }
      />
    </div>
  );

  return (
    <div>
      {/* Output */}
      <BlockTitle className="mt-0! mb-2!">
        {t("settings.outputSettings")}
      </BlockTitle>
      <List strong inset className="m-0!">
        <ListItem
          onClick={focusRowInput}
          innerChildren={sliderRow(
            `${idPrefix}-top-k`,
            <span>{t("settings.topK")}</span>,
            settings.topK,
            String(settings.topK),
            (v) => onSettingsChange({ ...settings, topK: v }),
            10,
            100,
            5,
          )}
        />
        <ListItem
          onClick={focusRowInput}
          innerChildren={sliderRow(
            `${idPrefix}-max-tags`,
            <span>{t("settings.maxTags")}</span>,
            settings.maxTags || 0,
            (settings.maxTags || 0) === 0
              ? t("settings.unlimited")
              : String(settings.maxTags),
            (v) => onSettingsChange({ ...settings, maxTags: v }),
            0,
            100,
            5,
          )}
        />
        <ListInput
          label={t("settings.whitelist")}
          type="text"
          value={settings.whitelist || ""}
          placeholder={t("settings.whitelistPlaceholder")}
          disabled={disabled}
          onClick={focusRowInput}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            onSettingsChange({ ...settings, whitelist: e.target.value })
          }
        />
        <ListInput
          label={t("settings.blacklist")}
          type="text"
          value={settings.blacklist || ""}
          placeholder={t("settings.blacklistPlaceholder")}
          disabled={disabled}
          onClick={focusRowInput}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            onSettingsChange({ ...settings, blacklist: e.target.value })
          }
        />
        <ListItem
          label
          title={t("settings.randomize")}
          media={
            <Shuffle
              className={`w-5 h-5 ${settings.randomize ? "text-primary dark:text-md-dark-primary" : "opacity-50"}`}
              aria-hidden="true"
            />
          }
          after={
            <Toggle
              component="div"
              checked={settings.randomize}
              disabled={disabled}
              onChange={() =>
                onSettingsChange({
                  ...settings,
                  randomize: !settings.randomize,
                })
              }
            />
          }
        />
        <ListItem
          label
          className={settings.booruFormat ? "opacity-40" : undefined}
          title={t("settings.removeUnderscores")}
          media={
            <Type
              className={`w-5 h-5 ${settings.removeUnderscores ? "text-primary dark:text-md-dark-primary" : "opacity-50"}`}
              aria-hidden="true"
            />
          }
          after={
            <Toggle
              component="div"
              checked={settings.removeUnderscores}
              disabled={disabled || settings.booruFormat}
              onChange={() =>
                onSettingsChange({
                  ...settings,
                  removeUnderscores: !settings.removeUnderscores,
                })
              }
            />
          }
        />
        <ListItem
          link={!disabled}
          linkComponent="div"
          chevron={false}
          className={disabled ? undefined : "cursor-pointer"}
          onClick={(e: React.MouseEvent<HTMLElement>) => {
            if (disabled) return;
            if ((e.target as HTMLElement).closest("button, label, input")) {
              return;
            }
            onSettingsChange({
              ...settings,
              booruFormat: !settings.booruFormat,
            });
          }}
          title={
            <span className="inline-flex items-center gap-1.5">
              <span>{t("settings.booruFormat")}</span>
              <InfoTip
                content={t("settings.booruFormatHint")}
                label={t("settings.booruFormat")}
              />
            </span>
          }
          media={
            <Space
              className={`w-5 h-5 ${settings.booruFormat ? "text-primary dark:text-md-dark-primary" : "opacity-50"}`}
              aria-hidden="true"
            />
          }
          after={
            <Toggle
              checked={settings.booruFormat}
              disabled={disabled}
              onChange={() =>
                onSettingsChange({
                  ...settings,
                  booruFormat: !settings.booruFormat,
                })
              }
            >
              <span className="sr-only">{t("settings.booruFormat")}</span>
            </Toggle>
          }
        />
        {isBatch && (
          <ListItem
            label
            className={settings.booruFormat ? "opacity-40" : undefined}
            title={
              <span className="inline-flex items-center gap-1.5">
                <span>{t("settings.includeRanks")}</span>
                <span className="text-xs font-normal text-md-light-on-surface-variant/70 dark:text-md-dark-on-surface-variant/70">
                  · {t("settings.batchOnly")}
                </span>
              </span>
            }
            media={
              <Hash
                className={`w-5 h-5 ${settings.includeRanks ? "text-primary dark:text-md-dark-primary" : "opacity-50"}`}
                aria-hidden="true"
              />
            }
            after={
              <Toggle
                component="div"
                checked={settings.includeRanks}
                disabled={disabled || settings.booruFormat}
                onChange={() =>
                  onSettingsChange({
                    ...settings,
                    includeRanks: !settings.includeRanks,
                  })
                }
              />
            }
          />
        )}
        <ListItem
          label
          className={settings.booruFormat ? "opacity-40" : undefined}
          title={t("settings.useEscape")}
          media={
            <Parentheses
              className={`w-5 h-5 ${settings.useEscape ? "text-primary dark:text-md-dark-primary" : "opacity-50"}`}
              aria-hidden="true"
            />
          }
          after={
            <Toggle
              component="div"
              checked={settings.useEscape}
              disabled={disabled || settings.booruFormat}
              onChange={() =>
                onSettingsChange({
                  ...settings,
                  useEscape: !settings.useEscape,
                })
              }
            />
          }
        />
      </List>
      <div className="flex justify-end px-4 pt-1">
        <button
          type="button"
          onClick={resetOutputValues}
          disabled={disabled}
          className="flex items-center gap-1 text-xs text-primary dark:text-md-dark-primary hover:underline disabled:opacity-30 disabled:no-underline disabled:cursor-default transition-opacity cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          {t("settings.resetValues")}
        </button>
      </div>

      {/* Thresholds */}
      <BlockTitle className="mt-3! mb-2!">
        {t("settings.thresholds")}
      </BlockTitle>
      <List strong inset className="m-0!">
        <ListItem
          label
          title={t("settings.advancedThresholds")}
          media={
            <Layers
              className={`w-5 h-5 ${isAdvanced ? "text-primary dark:text-md-dark-primary" : "opacity-50"}`}
              aria-hidden="true"
            />
          }
          after={
            <Toggle
              component="div"
              checked={isAdvanced}
              disabled={disabled}
              onChange={() => setIsAdvanced(!isAdvanced)}
            />
          }
        />
        {!isAdvanced ? (
          <ListItem
            onClick={focusRowInput}
            innerChildren={sliderRow(
              `${idPrefix}-threshold-general`,
              <span className="flex items-center gap-1.5">
                <Layers className="w-4 h-4" aria-hidden="true" />
                {t("settings.categories.general")}
              </span>,
              settings.thresholds.general,
              settings.thresholds.general.toFixed(2),
              updateOverallThreshold,
              0,
              0.95,
              0.05,
            )}
          />
        ) : (
          categories.map((cat) => (
            <ListItem
              key={cat.id}
              onClick={focusRowInput}
              innerChildren={sliderRow(
                `${idPrefix}-threshold-${cat.id}`,
                <span
                  className={`flex items-center gap-1.5 font-medium ${cat.color}`}
                >
                  {cat.icon}
                  {cat.label}
                </span>,
                settings.thresholds[cat.id],
                settings.thresholds[cat.id].toFixed(2),
                (v) => updateThreshold(cat.id, v),
                0,
                0.95,
                0.05,
              )}
            />
          ))
        )}
      </List>
      <div className="flex items-center justify-between gap-2 px-4 pt-1">
        <Checkbox
          checked={settings.ignoreModelThresholds}
          disabled={disabled}
          onChange={() =>
            onSettingsChange({
              ...settings,
              ignoreModelThresholds: !settings.ignoreModelThresholds,
            })
          }
          className="k-checkbox-sm gap-1.5 items-center text-xs text-md-light-on-surface-variant dark:text-md-dark-on-surface-variant hover:underline disabled:no-underline"
        >
          {t("settings.ignoreModelThresholds")}
        </Checkbox>
        <button
          type="button"
          onClick={resetThresholds}
          disabled={disabled}
          className="flex shrink-0 whitespace-nowrap items-center gap-1 text-xs text-primary dark:text-md-dark-primary hover:underline disabled:opacity-30 disabled:no-underline disabled:cursor-default transition-opacity cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          {t("settings.resetValues")}
        </button>
      </div>
    </div>
  );
};
