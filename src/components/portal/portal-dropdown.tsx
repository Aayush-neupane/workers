"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Header dropdown: Escape/outside-click dismissal, one open at a time. */
export function PortalDropdown({
  id,
  trigger,
  triggerLabel,
  triggerClassName,
  children,
}: {
  id: string;
  trigger: ReactNode;
  triggerLabel: string;
  triggerClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onOther = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("portal-dropdown-open", onOther);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("portal-dropdown-open", onOther);
    };
  }, [open, id]);

  return (
    <div ref={rootRef} className="group relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={triggerLabel}
        onClick={() => {
          setOpen((value) => {
            if (!value) {
              document.dispatchEvent(new CustomEvent("portal-dropdown-open", { detail: id }));
            }
            return !value;
          });
        }}
        className={triggerClassName}
      >
        {trigger}
        {open ? (
          <span className="sr-only">(open)</span>
        ) : null}
      </button>
      {open ? (
        <div role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
