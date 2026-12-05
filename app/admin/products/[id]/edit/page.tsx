/**
 * app/admin/products/[id]/edit/page.tsx
 * หน้า Product Form สำหรับแก้ไขรายละเอียดสินค้า, แก้ไข/เพิ่ม Variant และเปิด-ปิดสถานะ
 * โหลดข้อมูลจาก GET /api/product/admin/find-by-id/:id
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import ProductForm from "../../../../../components/admin/ProductForm";
import { AdminProduct } from "../../../../../lib/types";

export default function AdminEditProductPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const productId = params?.id;

    const [product, setProduct] = useState<AdminProduct | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!productId) return;
        let cancelled = false;

        async function fetchProduct() {
            setLoading(true);
            setError("");
            try {
                const { data } = await axios.get<AdminProduct>(
                    `/api/product/admin/find-by-id/${productId}`
                );
                if (!cancelled) {
                    setProduct(data);
                }
            } catch (err: any) {
                if (cancelled) return;
                const status = err?.response?.status;
                if (status === 401) {
                    router.replace("/login");
                    return;
                }
                if (status === 403) {
                    setError(
                        "บัญชีนี้ไม่มีสิทธิ์เข้าถึงระบบหลังบ้าน (เฉพาะบัญชี ADMIN เท่านั้น)"
                    );
                } else if (status === 404) {
                    setError("ไม่พบข้อมูลสินค้าที่ต้องการแก้ไข");
                } else {
                    setError(
                        err?.response?.data?.message ??
                            err?.message ??
                            "ไม่สามารถโหลดข้อมูลสินค้าได้"
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }

        void fetchProduct();
        return () => {
            cancelled = true;
        };
    }, [productId, router]);

    if (loading) {
        return (
            <div className="admin-form-page">
                <Link href="/admin/products" className="admin-back-link">
                    <ArrowLeftIcon /> กลับไปหน้ารายการสินค้า
                </Link>
                <div className="admin-table-empty" style={{ marginTop: 20 }}>
                    <p>กำลังโหลดข้อมูลสินค้าและ Variants…</p>
                </div>
            </div>
        );
    }

    if (error || !product) {
        return (
            <div className="admin-form-page">
                <Link href="/admin/products" className="admin-back-link">
                    <ArrowLeftIcon /> กลับไปหน้ารายการสินค้า
                </Link>
                <div className="admin-table-empty" style={{ marginTop: 20 }}>
                    <h3>ไม่สามารถเปิดหน้าแก้ไขสินค้าได้</h3>
                    <p>{error || "ไม่พบข้อมูลสินค้า"}</p>
                    <Link href="/admin/products" className="solid-button">
                        กลับไปหน้ารายการสินค้า
                    </Link>
                </div>
            </div>
        );
    }

    return <ProductForm mode="edit" initialProduct={product} />;
}
