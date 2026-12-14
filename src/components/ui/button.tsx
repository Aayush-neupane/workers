import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 rounded-pill font-medium transition-[transform,background-color,border-color] duration-[var(--motion-fast)] [@media(hover:hover)]:hover:enabled:-translate-y-px active:enabled:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-brand-700 text-brick-300 hover:enabled:bg-brand-900",
  secondary: "border border-control-line bg-surface text-ink hover:enabled:border-ink",
  ghost: "text-ink underline underline-offset-4",
  danger: "bg-danger text-white hover:enabled:opacity-90",
};

const sizes: Record<ButtonSize, string> = {
  md: "min-h-12 px-6 text-body",
  sm: "min-h-11 px-4 text-body-sm",
};

/** Class names for links that must look like buttons. */
export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md"): string {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({ variant = "primary", size = "md", className = "", ...props }: ButtonProps) {
  return (
    <button
      type={props.type ?? "button"}
      className={`${buttonClasses(variant, size)} ${className}`}
      {...props}
    />
  );
}
