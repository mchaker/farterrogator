import React, { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button, List, ListItem } from "konsta/react";
import { Languages, Check } from "lucide-react";

interface MenuPosition {
  top: number;
  right: number;
  maxHeight: number;
}

export const LanguageSelector: React.FC = () => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const triggerWrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPos(null);
      return;
    }

    const updatePosition = () => {
      const triggerEl = triggerWrapRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      const top = Math.max(8, rect.bottom + 8);
      const right = Math.max(8, window.innerWidth - rect.right);
      const maxHeight = Math.max(160, window.innerHeight - top - 16);
      setMenuPos({ top, right, maxHeight });
    };

    updatePosition();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        (target && triggerWrapRef.current?.contains(target)) ||
        (target && menuRef.current?.contains(target))
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerWrapRef.current?.querySelector("button")?.focus();
      }
    };

    const handleResize = () => setIsOpen(false);

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [isOpen]);

  const changeLanguage = (lng: string) => {
    i18n.changeLanguage(lng);
    setIsOpen(false);
  };

  const languages = [
    { code: "en", label: "English" },
    { code: "es", label: "Español" },
    { code: "divider", label: "" },
    { code: "de", label: "Deutsch" },
    { code: "zh-TW", label: "繁體中文" }, // Fántǐ Zhōngwén
    { code: "fr", label: "Français" },
    { code: "ko", label: "한국어" }, // Hanguk-eo
    { code: "hi", label: "हिन्दी" }, // Hindi
    { code: "it", label: "Italiano" },
    { code: "zh-CN", label: "简体中文" }, // Jiǎntǐ Zhōngwén
    { code: "ja", label: "日本語" }, // Nihongo
    { code: "pt", label: "Português" },
    { code: "ru", label: "Русский" }, // Russkiy
  ];

  const currentLang = i18n.language || "en";
  const displayLang = currentLang.startsWith("zh")
    ? currentLang
    : currentLang.split("-")[0];

  const dividerIndex = languages.findIndex((l) => l.code === "divider");
  const pinned = languages.slice(0, dividerIndex);
  const rest = languages.slice(dividerIndex + 1);

  const renderLang = (lang: { code: string; label: string }) => {
    const isActive = currentLang === lang.code;
    return (
      <ListItem
        key={lang.code}
        link
        linkComponent="button"
        linkProps={{
          type: "button",
          onClick: () => changeLanguage(lang.code),
          role: "menuitem",
          "aria-current": isActive ? "true" : undefined,
        }}
        chevron={false}
        title={lang.label}
        after={
          isActive ? (
            <Check className="w-4 h-4" aria-hidden="true" />
          ) : undefined
        }
        contentClassName={`w-full ${
          isActive
            ? "bg-md-light-secondary-container dark:bg-md-dark-secondary-container"
            : "hover:bg-black/5 dark:hover:bg-white/10"
        }`}
        colors={
          isActive
            ? {
                primaryTextMaterial:
                  "text-md-light-on-secondary-container dark:text-md-dark-on-secondary-container",
                secondaryTextMaterial:
                  "text-md-light-on-secondary-container dark:text-md-dark-on-secondary-container",
              }
            : undefined
        }
      />
    );
  };

  return (
    <div ref={triggerWrapRef}>
      <Button
        clear
        rounded
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center gap-2 px-3 py-1.5 text-sm font-medium uppercase ${
          isOpen
            ? "bg-md-light-primary/10 dark:bg-md-dark-primary/10 text-md-light-primary dark:text-md-dark-primary"
            : "text-stone-600 dark:text-stone-300"
        }`}
        title={t("common.changeLanguage")}
        aria-label={t("common.changeLanguage")}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <Languages className="w-4 h-4" aria-hidden="true" />
        {displayLang}
      </Button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              top: menuPos?.top ?? 0,
              right: menuPos?.right ?? 8,
              maxHeight: menuPos?.maxHeight ?? 360,
              visibility: menuPos ? "visible" : "hidden",
            }}
            className="fixed w-44 rounded-xl overflow-y-auto z-50 shadow-lg shadow-black/10 dark:shadow-black/30 bg-md-light-surface-2 dark:bg-md-dark-surface-2"
            role="menu"
            aria-orientation="vertical"
            aria-label={t("common.languageSelection")}
          >
            <List className="my-0!" dividers={false}>
              {pinned.map(renderLang)}
              {rest.map((lang, i) => (
                <React.Fragment key={lang.code}>
                  {i === 0 && (
                    <li
                      className="h-px bg-stone-200 dark:bg-stone-700 my-1"
                      role="separator"
                    />
                  )}
                  {renderLang(lang)}
                </React.Fragment>
              ))}
            </List>
          </div>,
          document.body,
        )}
    </div>
  );
};
