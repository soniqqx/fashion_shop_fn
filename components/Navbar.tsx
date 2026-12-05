/**
 * components/Navbar.tsx
 * แถบนำทางหลักของร้าน
 */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBagIcon, Bars3Icon, XMarkIcon } from "@heroicons/react/24/outline";
import { useCart } from "../context/CartContext";
import { clearToken } from "../lib/auth";
import { useState } from "react";

interface NavbarProps {
    isLoggedIn: boolean;
}

export default function Navbar({ isLoggedIn }: NavbarProps) {
    const { cartCount, setCartOpen, refreshCart } = useCart();
    const router = useRouter();
    const [menuOpen, setMenuOpen] = useState(false);

    async function handleLogout() {
        clearToken();
        await refreshCart();
        router.push("/login");
        router.refresh();
    }

    return (
        <header className="topbar">
            {/* Wordmark */}
            <Link href="/" className="wordmark">
                atelier<span>—</span>
            </Link>
            {/* Desktop nav */}
            <nav className="desktop-nav">
                <Link href="/">หน้าร้าน</Link>
                <Link href="/products">สินค้าทั้งหมด</Link>
                <Link href="/cart">ตะกร้าสินค้า</Link>
                <Link href="/orders">คำสั่งซื้อของฉัน</Link>
            </nav>
            {/* Actions */}
            <div className="header-actions">
                {isLoggedIn ? (
                    <button className="text-button" onClick={() => void handleLogout()}>
                        ออกจากระบบ
                    </button>
                ) : (
                    <Link href="/login" className="text-button">
                        เข้าสู่ระบบ
                    </Link>
                )}
                {/* Cart icon */}
                <button
                    id="cart-toggle-btn"
                    className="bag-button"
                    onClick={() => setCartOpen(true)}
                    aria-label="เปิดตะกร้าสินค้า"
                >
                    <ShoppingBagIcon />
                    {cartCount > 0 && <span>{cartCount}</span>}
                </button>
                {/* Mobile hamburger */}
                <button
                    className="hamburger"
                    aria-label="เมนู"
                    onClick={() => setMenuOpen((o) => !o)}
                >
                    {menuOpen ? <XMarkIcon /> : <Bars3Icon />}
                </button>
            </div>
            {/* Mobile menu */}
            {menuOpen && (
                <nav className="mobile-nav">
                    <Link href="/" onClick={() => setMenuOpen(false)}>
                        หน้าร้าน
                    </Link>
                    <Link href="/products" onClick={() => setMenuOpen(false)}>
                        สินค้าทั้งหมด
                    </Link>
                    <Link href="/cart" onClick={() => setMenuOpen(false)}>
                        ตะกร้าสินค้า
                    </Link>
                    <Link href="/orders" onClick={() => setMenuOpen(false)}>
                        คำสั่งซื้อของฉัน
                    </Link>
                    {isLoggedIn ? (
                        <button
                            onClick={() => {
                                void handleLogout();
                                setMenuOpen(false);
                            }}
                        >
                            ออกจากระบบ
                        </button>
                    ) : (
                        <Link href="/login" onClick={() => setMenuOpen(false)}>
                            เข้าสู่ระบบ
                        </Link>
                    )}
                </nav>
            )}
        </header>
    );
}
