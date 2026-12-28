import { CheckIcon, ChevronDownIcon, EllipsisVertical } from "lucide-preact";
import { createContext } from "preact";
import { useContext, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { cn } from "./cn";
import { Portal } from "./portal";

/* Fuente de verdad de menús y selects: apertura/cierre, posicionamiento,
   animaciones, hover, disabled, check y roles ARIA. */
const MenuContext = createContext(null);

export function useMenuContext() {
  const ctx = useContext(MenuContext);
  if (!ctx) throw new Error("Los componentes de menú deben usarse dentro de <Menu>");
  return ctx;
}

export function Menu({
  value: valueProp,
  defaultValue = "",
  onValueChange,
  closeOnScroll = false,
  children,
}) {
  const [internal, setInternal] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const contentRef = useRef(null);
  const value = valueProp !== undefined ? valueProp : internal;

  function setValue(v) {
    if (valueProp === undefined) setInternal(v);
    onValueChange?.(v);
  }

  useEffect(() => {
    if (!open) return;
    function onDown(e) {
      if (triggerRef.current?.contains(e.target)) return;
      if (contentRef.current?.contains(e.target)) return;
      setOpen(false);
    }
    function onKey(e) {
      if (e.key === "Escape") setOpen(false);
    }
    function close() {
      setOpen(false);
    }
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    if (closeOnScroll) {
      window.addEventListener("tt:menu", close);
      window.addEventListener("scroll", close, true);
      window.addEventListener("resize", close);
    }
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      if (closeOnScroll) {
        window.removeEventListener("tt:menu", close);
        window.removeEventListener("scroll", close, true);
        window.removeEventListener("resize", close);
      }
    };
  }, [open, closeOnScroll]);

  const ctx = {
    open,
    setOpen,
    value,
    setValue,
    triggerRef,
    contentRef,
  };

  return <MenuContext.Provider value={ctx}>{children}</MenuContext.Provider>;
}

export function MenuTrigger({
  class: cls,
  className,
  children,
  onClick,
  ...props
}) {
  const ctx = useMenuContext();
  return (
    <button
      ref={ctx.triggerRef}
      {...props}
      type="button"
      aria-expanded={ctx.open}
      data-state={ctx.open ? "open" : "closed"}
      onClick={(e) => {
        onClick?.(e);
        ctx.setOpen(!ctx.open);
      }}
      class={cn(className, cls)}
    >
      {children}
    </button>
  );
}

export function MenuContent({
  portal = false,
  className,
  children,
  ...props
}) {
  const ctx = useMenuContext();
  const [present, setPresent] = useState(false);
  const [pos, setPos] = useState({ top: 0, right: 0 });

  useEffect(() => {
    if (ctx.open) setPresent(true);
  }, [ctx.open]);

  useLayoutEffect(() => {
    if (!portal || !ctx.open) return;
    const r = ctx.triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    setPos({
      top: Math.min(r.bottom + 6, window.innerHeight - 140),
      right: Math.max(8, window.innerWidth - r.right),
    });
  }, [portal, ctx.open]);

  if (!present) return null;

  const node = (
    <div
      ref={ctx.contentRef}
      {...props}
      data-state={ctx.open ? "open" : "closed"}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && !ctx.open) setPresent(false);
      }}
      style={portal ? { top: pos.top, right: pos.right } : undefined}
      class={cn(
        "max-h-64 overflow-auto rounded-md border border-border bg-popover p-1 text-popover-foreground",
        portal
          ? "fixed z-[60] w-52"
          : "absolute inset-x-0 top-full z-50 mt-1",
        ctx.open
          ? "animate-in fade-in-0 zoom-in-95"
          : "animate-out fade-out-0 zoom-out-95",
        className,
      )}
    >
      {children}
    </div>
  );

  return portal ? <Portal>{node}</Portal> : node;
}

export function MenuLabel({ children, className }) {
  return (
    <div
      role="option"
      aria-disabled="true"
      aria-selected="false"
      data-slot="select-label"
      class={cn(
        "flex w-full cursor-not-allowed select-none items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm text-muted-foreground",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  value,
  disabled = false,
  destructive = false,
  className,
  children,
  onClick,
}) {
  const ctx = useMenuContext();
  const selectable = value !== undefined;
  const checked = selectable && ctx.value === value;

  function handleClick(e) {
    if (disabled) return;
    if (selectable) {
      ctx.setValue(value);
      ctx.setOpen(false);
    } else {
      window.dispatchEvent(new CustomEvent("tt:menu"));
      ctx.setOpen(false);
    }
    onClick?.(e);
  }

  if (selectable) {
    return (
      <div
        role="option"
        aria-selected={checked}
        aria-disabled={disabled || undefined}
        data-slot="select-item"
        data-state={checked ? "checked" : "unchecked"}
        onClick={handleClick}
        class={cn(
          "relative flex w-full select-none items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden transition-colors",
          disabled
            ? "cursor-not-allowed text-muted-foreground"
            : "cursor-pointer hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0",
          checked && !disabled && "bg-accent/60",
          className,
        )}
      >
        <span class="absolute right-2 flex size-3.5 items-center justify-center">
          {checked && <CheckIcon class="size-4" />}
        </span>
        {children}
      </div>
    );
  }

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-disabled={disabled || undefined}
      onClick={handleClick}
      class={cn(
        "flex w-full select-none items-center gap-2 rounded-sm py-1.5 pr-2 pl-2 text-sm outline-hidden transition-colors [&_svg]:pointer-events-none [&_svg]:shrink-0",
        disabled
          ? "cursor-not-allowed text-muted-foreground"
          : destructive
            ? "cursor-pointer text-destructive hover:bg-accent active:bg-muted"
            : "cursor-pointer text-foreground hover:bg-accent hover:text-accent-foreground active:bg-muted",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ===== Select: control de formulario con valor y check ===== */

export function Select(props) {
  return (
    <div class="relative">
      <Menu {...props} />
    </div>
  );
}

export function SelectTrigger({ class: cls, className, children, ...props }) {
  return (
    <MenuTrigger
      role="combobox"
      data-slot="select-trigger"
      class={cn(
        "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none transition-all duration-200 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
        cls,
      )}
      {...props}
    >
      {children}
      <ChevronDownIcon class="size-4 opacity-50" />
    </MenuTrigger>
  );
}

export function SelectValue({ placeholder, children }) {
  const { value } = useMenuContext();
  /* Sin valor seleccionado se muestra el placeholder (actúa como label). */
  const shown = children ?? (value || "");
  return (
    <span
      data-slot="select-value"
      class={cn("truncate", !shown && "text-muted-foreground")}
    >
      {shown || placeholder}
    </span>
  );
}

export function SelectLabel({ children, className }) {
  return <MenuLabel className={className}>{children}</MenuLabel>;
}

export function SelectContent({ className, children }) {
  return (
    <MenuContent data-slot="select-content" role="listbox" className={className}>
      {children}
    </MenuContent>
  );
}

export function SelectItem({ value, className, children }) {
  return (
    <MenuItem value={value} className={className}>
      {children}
    </MenuItem>
  );
}

/* ===== DropdownMenu: menú de acciones en Portal ===== */

export function DropdownMenu({ label, triggerLabel, trigger, triggerClass, children }) {
  return (
    <Menu closeOnScroll>
      <MenuTrigger
        title={triggerLabel || "Opciones"}
        aria-label={triggerLabel || "Opciones"}
        aria-haspopup="menu"
        onClick={() => window.dispatchEvent(new CustomEvent("tt:menu"))}
        class={
          triggerClass ||
          "flex size-9 items-center justify-center rounded-md border border-border text-muted-foreground active:bg-muted hover:text-foreground"
        }
      >
        {trigger ?? <EllipsisVertical class="size-4" />}
      </MenuTrigger>
      <MenuContent portal role="menu" aria-label={label}>
        {children}
      </MenuContent>
    </Menu>
  );
}

export function DropdownMenuItem({
  onClick,
  destructive,
  disabled,
  children,
  className,
}) {
  return (
    <MenuItem
      destructive={destructive}
      disabled={disabled}
      onClick={onClick}
      className={className}
    >
      {children}
    </MenuItem>
  );
}
