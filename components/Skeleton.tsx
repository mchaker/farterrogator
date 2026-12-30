import React from "react";

export interface SkeletonProps {
  className?: string;
  rounded?: "none" | "sm" | "md" | "lg" | "full";
}

const ROUNDED_CLASSES: Record<NonNullable<SkeletonProps["rounded"]>, string> = {
  none: "rounded-none",
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  full: "rounded-full",
};

export const Skeleton: React.FC<SkeletonProps> = ({
  className = "",
  rounded = "md",
}) => (
  <span
    aria-hidden="true"
    className={`block bg-md-light-surface-4 dark:bg-md-dark-surface-4 animate-pulse motion-reduce:animate-none ${ROUNDED_CLASSES[rounded]} ${className}`.trim()}
  />
);
