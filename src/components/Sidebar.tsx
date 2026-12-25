"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  Building2,
  ClipboardList,
  FolderKanban,
  HardHat,
  LayoutDashboard,
  Menu,
  Receipt,
  Settings,
  ShoppingCart,
  Truck,
  Users,
  Wallet,
  X,
  Gavel,
  FileText,
  FileStack,
  Tractor,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV: {
  title: string;
  items: { href: string; label: string; icon: React.ElementType }[];
}[] = [
  {
    title: "Overview",
    items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }],
  },
  {
    title: "Projects",
    items: [
      { href: "/projects", label: "Projects / Sites", icon: FolderKanban },
      { href: "/boq", label: "BOQ & Estimates", icon: ClipboardList },
      { href: "/tenders", label: "Tenders Participate", icon: Gavel },
      { href: "/quotations", label: "Quotations", icon: FileText },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/inventory", label: "Material Inventory", icon: Boxes },
      { href: "/labour", label: "Labour & Wages", icon: HardHat },
    ],
  },
  {
    title: "Accounts",
    items: [
      { href: "/billing", label: "Client Billing", icon: Receipt },
      { href: "/purchases", label: "Vendor Bills", icon: ShoppingCart },
      { href: "/expenses", label: "Site Expenses", icon: Wallet },
      { href: "/expenses/equipment", label: "JCB / Equipment", icon: Tractor },
      { href: "/documents", label: "Challans & GST bills", icon: FileStack },
      { href: "/reports", label: "Reports & GST", icon: BarChart3 },
    ],
  },
  {
    title: "Masters",
    items: [
      { href: "/clients", label: "Clients", icon: Building2 },
      { href: "/vendors", label: "Vendors & Subcontractors", icon: Truck },
      { href: "/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function Sidebar({
  company,
  footer,
}: {
  company: string;
  footer: React.ReactNode;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const active = (href: string) =>
    href === "/"
      ? path === "/"
      : href === "/expenses"
        ? path === href
        : path === href || path.startsWith(href + "/");

  const body = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
          <HardHat className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-bold leading-tight text-white">
            BuildPro
          </div>
          <div className="truncate text-xs text-slate-400">{company}</div>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV.map((g) => (
          <div key={g.title}>
            <div className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              {g.title}
            </div>
            <ul className="space-y-0.5">
              {g.items.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition",
                      active(href)
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px] shrink-0" />
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-slate-800 p-3">{footer}</div>
    </div>
  );

  return (
    <>
      <div className="no-print sticky top-0 z-30 flex items-center justify-between bg-slate-900 px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2 text-white">
          <HardHat className="h-5 w-5 text-amber-400" />{" "}
          <span className="font-bold">BuildPro</span>
        </div>
        <button
          aria-label="Open menu"
          onClick={() => setOpen(true)}
          className="rounded-md p-1.5 text-slate-200 hover:bg-slate-800"
        >
          <Menu className="h-6 w-6" />
        </button>
      </div>

      {open && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <button
          aria-label="Close menu"
          onClick={() => setOpen(false)}
          className="absolute right-3 top-4 rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
        {body}
      </aside>
    </>
  );
}
