import React, { useEffect, useId, useRef, useState } from "react";
import { Button, Popover } from "konsta/react";
import { Info } from "lucide-react";

export interface InfoTipProps {
  content: React.ReactNode;
  label: string;
  className?: string;
}

export const InfoTip: React.FC<InfoTipProps> = ({
  content,
  label,
  className = "",
}) => {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const trigger = triggerRef.current;
    const stopRowRipple = (event: PointerEvent) => event.stopPropagation();
    trigger?.addEventListener("pointerdown", stopRowRipple);
    return () => trigger?.removeEventListener("pointerdown", stopRowRipple);
  }, []);

  useEffect(() => {
    if (!open) return;

    const close = () => setOpen(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        close();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && triggerRef.current?.contains(target)) {
        return;
      }
      close();
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("scroll", close, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <>
      <Button
        ref={triggerRef}
        clear
        inline
        small
        rounded
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={(e: React.MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`h-10! w-10! shrink-0 p-0! ${className}`.trim()}
      >
        <Info className="w-5 h-5" aria-hidden="true" />
      </Button>

      <Popover
        opened={open}
        target={triggerRef}
        backdrop={false}
        angle
        id={tooltipId}
        role="tooltip"
        aria-hidden={!open}
        className="z-50 w-80! max-w-[calc(100vw-2rem)]"
      >
        <div className="px-5 py-4 text-sm font-normal leading-6 text-start whitespace-normal break-words text-md-light-on-surface dark:text-md-dark-on-surface">
          {content}
        </div>
      </Popover>
    </>
  );
};
