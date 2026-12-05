/** types.ts — shared data types ทั้งแอป (อิงตาม Prisma schema & API ของ w_project_bn) */

export type Variant = {
    id: string;
    productId?: string;
    price: number | string;
    color: string;
    size: string;
    unit?: string;
    imageUrl?: string | null;
    sku?: string;
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
    inventory?: {
        quantity?: number
    };
    product?: {
        id?: string;
        name: string;
        description?: string | null;
        categoryId?: string;
        isActive?: boolean;
    };
};

export type Product = {
    id: string;
    name: string;
    description?: string | null;
    categoryId?: string;
    category?: Category | null;
    variants?: Variant[];
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
};

export type AdminProduct = Product & {
    categoryId: string;
    isActive: boolean;
    category?: Category | null;
    variants: Variant[];
};

export type CartItem = {
    id: string;
    cartId: string;
    variantId: string;
    quantity: number;
    createdAt?: string;
    updatedAt?: string;
    variant: Variant & {
        inventory?: {
            quantity?: number;
        } | null;
        product?: {
            id?: string;
            name: string;
            description?: string | null;
            isActive?: boolean;
        };
    };
};

export type CartItemResponse = {
    id: string;
    version: number;
    items: CartItem[];
};

export type CartMutationResponse = {
    cartItem: {
        id: string;
        cartId: string;
        variantId: string;
        quantity: number;
        createdAt: string;
        updatedAt: string;
    };
    cartVersion: number;
};

export type CartDeleteResponse = {
    message: string;
    cartVersion: number;
};

export type CartLine = {
    id: string; // cartItem.id (UUID จาก backend หรือ local-* กรณีไม่ได้ล็อกอิน)
    cartId?: string;
    variantId: string;
    variant: Variant;
    product: {
        name: string;
        description?: string | null;
        isActive?: boolean;
    };
    quantity: number;
    createdAt?: string;
    updatedAt?: string;
};

export type Category = {
    id: string;
    nameTh: string;
    nameEn: string;
    slug?: string;
    isActive?: boolean;
};

export type Address = {
    id: string;
    userId?: string;
    recipientName: string;
    phone: string;
    addressLine: string;
    district: string;
    province: string;
    postalCode: string;
    isDefault?: boolean;
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
};

export type CreateAddressInput = {
    recipientName: string;
    phone: string;
    addressLine: string;
    district: string;
    province: string;
    postalCode: string;
};

export type ShippingMethod = "STANDARD" | "EXPRESS";

export type OrderStatus =
    | "PENDING"
    | "PAID"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "DELIVERY_FAILED"
    | "RETURN";

export type PaymentStatus =
    | "PENDING"
    | "COMPLETED"
    | "FAILED"
    | "EXPIRED"
    | "PARTIALLY_REFUNDED"
    | "REFUNDED";

export type OrderItemSummary = {
    id: string;
    orderId?: string;
    variantId: string;
    productName: string;
    quantity: number;
    unitPrice: number | string;
    variant?: {
        sku?: string;
        imageUrl?: string | null;
        color?: string;
        size?: string;
    } | null;
};

export type OrderStatusLog = {
    id: string;
    orderId: string;
    fromStatus?: string | null;
    toStatus: string;
    changedBy?: string | null;
    createdAt: string;
};

export type Order = {
    id: string;
    userId: string;
    shippingName: string;
    shippingPhone: string;
    shippingAddressLine: string;
    shippingDistrict: string;
    shippingProvince: string;
    shippingPostalCode: string;
    courierName?: string | null;
    trackingNumber?: string | null;
    shippedAt?: string | null;
    shippingFee: number | string;
    shippingMethod: ShippingMethod;
    subtotalAmount: number | string;
    totalAmount: number | string;
    cancelledReason?: string | null;
    status: OrderStatus;
    expiresAt?: string | null;
    createdAt: string;
    updatedAt: string;
};

export type OrderSummary = {
    id: string;
    totalAmount: number | string;
    status: OrderStatus;
    createdAt?: string;
    expiresAt?: string | null;
    shippingMethod?: ShippingMethod;
    courierName?: string | null;
    trackingNumber?: string | null;
    cancelledReason?: string | null;
    items: OrderItemSummary[];
    payment?: Payment[];
};

export type OrderDetail = Order & {
    items: OrderItemSummary[];
    statusLogs: OrderStatusLog[];
    payment?: Payment[];
};

export type Payment = {
    id: string;
    orderId: string;
    status: PaymentStatus;
    method: string;
    amount: number | string;
    transactionRef?: string | null;
    paidAt?: string | null;
    createdAt: string;
};

export type CheckoutResponse = {
    order: Order;
    payment: Payment;
};

export type CheckoutStage = "cart" | "address" | "payment" | "done";
