import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Info } from "lucide-react";

export interface InfoTipProps {
  content: React.ReactNode;
  label: string;
  className?: string;
}

interface TipPosition {
  top: number;
  left: number;
}

export const InfoTip: React.FC<InfoTipProps> = ({
  content,
  label,
  className = "",
}) => {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [position, setPosition] = useState<TipPosition | null>(null);

  const isOpen = hovered || focused || pinned;

  useLayoutEffect(() => {
    if (!isOpen) {
      setPosition(null);
      return;
    }

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const tip = tooltipRef.current;
      if (!trigger || !tip) return;

      const rect = trigger.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      const tipWidth = tipRect.width || 256;
      const tipHeight = tipRect.height || 36;

      let top = rect.top - tipHeight - 8;
      if (top < 8) {
        top = rect.bottom + 8;
      }
      top = Math.max(8, Math.min(top, window.innerHeight - tipHeight - 8));

      const centeredLeft = rect.left + rect.width / 2 - tipWidth / 2;
      const left = Math.max(
        8,
        Math.min(centeredLeft, window.innerWidth - tipWidth - 8),
      );

      setPosition({ top, left });
    };

    updatePosition();
  }, [isOpen, content]);

  useEffect(() => {
    if (!isOpen) return;

    const closeAll = () => {
      setHovered(false);
      setFocused(false);
      setPinned(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeAll();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        (target && triggerRef.current?.contains(target)) ||
        (target && tooltipRef.current?.contains(target))
      ) {
        return;
      }
      closeAll();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("scroll", closeAll, true);
    window.addEventListener("resize", closeAll);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", closeAll, true);
      window.removeEventListener("resize", closeAll);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pinned) {
            setPinned(false);
            setHovered(false);
            setFocused(false);
          } else {
            setPinned(true);
          }
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false);
          if (!tooltipRef.current?.contains(e.relatedTarget as Node | null)) {
            setPinned(false);
          }
        }}
        className={`inline-flex items-center justify-center rounded-full p-0.5 text-md-light-on-surface-variant/70 dark:text-md-dark-on-surface-variant/70 hover:text-md-light-on-surface dark:hover:text-md-dark-on-surface focus-visible:outline-2 focus-visible:outline-primary transition-colors cursor-pointer ${className}`.trim()}
      >
        <Info className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              visibility: position ? "visible" : "hidden",
            }}
            className="fixed z-50 pointer-events-none max-w-64 rounded-lg px-2.5 py-1.5 text-xs leading-snug shadow-lg bg-stone-900 text-stone-100 dark:bg-stone-100 dark:text-stone-900"
          >
            {content}
          </div>,
          document.body,
        )}
    </>
  );
};
