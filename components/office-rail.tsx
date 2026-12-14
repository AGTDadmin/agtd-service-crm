"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/actions";

export type OfficeLink = {
  href: string;
  label: string;
  icon: string;
  current: boolean;
};

function NavIcon({ name }: { name: string }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "nav-icon",
    "aria-hidden": true as const,
  };
  if (name === "dashboard")
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  if (name === "clients" || name === "employees")
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19c.6-3 2.7-4.5 5.5-4.5S14 16 14.5 19" />
        <circle cx="17" cy="9" r="2.2" />
        <path d="M16 14.6c2.2.3 3.8 1.6 4.5 4.4" />
      </svg>
    );
  if (name === "agreements")
    return (
      <svg {...common}>
        <rect x="6" y="3" width="12" height="18" rx="2" />
        <path d="M9 8h6M9 12h6M9 16h4" />
      </svg>
    );
  if (name === "quotes")
    return (
      <svg {...common}>
        <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
    );
  if (name === "invoices" || name === "payroll")
    return (
      <svg {...common}>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  if (name === "schedules" || name === "settings")
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16" />
      </svg>
    );
  if (name === "help")
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M9.2 9.2a2.8 2.8 0 1 1 3.6 2.7c-.8.3-1.3.9-1.3 1.7V15" />
        <path d="M12 17.5h.01" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5l3 2" />
    </svg>
  );
}

function MenuGlyph({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="nav-icon" aria-hidden="true">
      {open ? (
        <path d="M6 6l12 12M18 6L6 18" />
      ) : (
        <path d="M4 7h16M4 12h16M4 17h16" />
      )}
    </svg>
  );
}

export function OfficeRail({
  name,
  showLogo,
  links,
}: {
  name: string;
  showLogo: boolean;
  links: OfficeLink[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [pathname]);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 780px)");
    const apply = () => setMobile(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <aside className="rail">
      <div className="rail-bar">
        <div className="identity">
          {showLogo && (
            <span className="logo-mark rounded-full overflow-hidden">
              <img className="rounded-full object-cover" src="/api/logo" alt="" />
            </span>
          )}
          <strong>{name}</strong>
        </div>
        <button
          type="button"
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="office-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((value) => !value)}
        >
          <MenuGlyph open={open} />
          <span>Menu</span>
        </button>
      </div>
      <div
        id="office-menu"
        className={open ? "rail-menu open" : "rail-menu"}
        inert={mobile && !open ? true : undefined}
      >
        <div className="rail-menu-inner">
          <div className="rail-menu-body">
            <nav>
              {links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  aria-current={link.current ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <NavIcon name={link.icon} />
                  <span>{link.label}</span>
                </a>
              ))}
            </nav>
            <footer>
              <small>
                Profit and loss, accountant exports, and the client portal come later.
              </small>
              <form action={signOut}>
                <button>Sign out</button>
              </form>
            </footer>
          </div>
        </div>
      </div>
    </aside>
  );
}
