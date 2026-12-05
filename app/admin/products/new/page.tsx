/**
 * app/admin/products/new/page.tsx
 * หน้า Product Form สำหรับสร้างสินค้าใหม่พร้อม Variants
 */
import ProductForm from "../../../../components/admin/ProductForm";

export default function AdminNewProductPage() {
    return <ProductForm mode="create" />;
}
