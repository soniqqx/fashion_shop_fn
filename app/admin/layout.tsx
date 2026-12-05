/**
 * app/admin/layout.tsx
 * Layout กลางสำหรับทุกหน้าในฝั่ง Admin (/admin/*)
 */
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, ReactNode } from "react";
import {
    ArrowLeftOnRectangleIcon,
    ArrowTopRightOnSquareIcon,
    CubeIcon,
    ClipboardDocumentListIcon,
    Squares2X2Icon,
    SwatchIcon,
} from "@heroicons/react/24/outline";
import { clearToken, getToken } from "../../lib/auth";
import { useCart } from "../../context/CartContext";

const ADMIN_NAV_ITEMS = [
    {
        href: "/admin/products",
        label: "จัดการสินค้า (Products)",
        icon: CubeIcon,
    },
    {
        href: "/admin/variants",
        label: "ตัวเลือกสินค้า (Variants)",
        icon: SwatchIcon,
    },
    {
        href: "/admin/inventory",
        label: "คลังสินค้า (Inventory)",
        icon: Squares2X2Icon,
    },
    {
        href: "/admin/orders",
        label: "คำสั่งซื้อ (Orders)",
        icon: ClipboardDocumentListIcon,
    },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const { refreshCart } = useCart();
    const [checkedAuth, setCheckedAuth] = useState(false);

    useEffect(() => {
        if (!getToken()) {
            router.replace("/login");
            return;
        }
        setCheckedAuth(true);
    }, [router]);

    async function handleLogout() {
        clearToken();
        await refreshCart();
        router.replace("/login");
        router.refresh();
    }

    if (!checkedAuth) {
        return (
            <div className="admin-shell">
                <aside className="admin-sidebar">
                    <div className="admin-brand">
                        atelier<span>ADMIN</span>
                    </div>
                </aside>
                <main className="admin-content">
                    <p style={{ color: "var(--muted)", fontSize: 13 }}>
                        กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบ…
                    </p>
                </main>
            </div>
        );
    }

    return (
        <div className="admin-shell admin-shell-full">
            <aside className="admin-sidebar">
                <Link href="/admin/products" className="admin-brand">
                    atelier<span>ADMIN</span>
                </Link>

                <p>MANAGEMENT</p>

                <nav className="admin-nav" aria-label="เมนูผู้ดูแลระบบ">
                    {ADMIN_NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const isActive =
                            pathname === item.href || pathname.startsWith(`${item.href}/`);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`admin-nav-link ${isActive ? "current" : ""}`}
                            >
                                <Icon />
                                <span>{item.label}</span>
                            </Link>
                        );
                    })}
                </nav>

                <div className="admin-footer">
                    <Link href="/" className="admin-footer-link">
                        <ArrowTopRightOnSquareIcon />
                        <span>กลับไปหน้าร้านค้า</span>
                    </Link>
                    <button
                        type="button"
                        className="admin-footer-link"
                        onClick={() => void handleLogout()}
                    >
                        <ArrowLeftOnRectangleIcon />
                        <span>ออกจากระบบ</span>
                    </button>
                    <small>ATELIER BACKOFFICE</small>
                </div>
            </aside>

            <main className="admin-content">{children}</main>
        </div>
    );
}
