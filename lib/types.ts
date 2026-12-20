export interface VariantDto {
  id: string;
  sku: string;
  barcode: string;
  size: string;
  color: string;
  mrp: string;
  sellingPrice: string;
  effectivePrice?: string;
  promoName?: string | null;
  currentStock: number;
  lowStockThreshold: number;
  product?: ProductDto;
}

export interface ProductDto {
  id: string;
  name: string;
  category: string;
  brand: string;
  styleCode: string;
  hsnCode: string;
  baseMrp: string;
  basePrice: string;
  taxRateOverride: number | null;
  isActive: boolean;
  variants?: VariantDto[];
}

export interface OrderItemDto {
  id: string;
  variantId: string;
  quantity: number;
  returnedQty: number;
  unitMrp: string;
  unitPrice: string;
  discountAmount: string;
  taxRate: number;
  taxAmount: string;
  lineTotal: string;
  variant: VariantDto;
}

export interface PaymentDto {
  id: string;
  method: "CASH" | "UPI" | "CARD" | "STORE_CREDIT";
  amount: string;
  referenceId: string | null;
}

export interface OrderDto {
  id: string;
  invoiceNumber: string;
  status: "COMPLETED" | "HELD" | "RETURNED" | "EXCHANGED" | "VOIDED";
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  grandTotal: string;
  note: string | null;
  parentOrderId: string | null;
  createdAt: string;
  customer?: { name: string | null; phone: string } | null;
  items: OrderItemDto[];
  payments: PaymentDto[];
}

export interface SettingsDto {
  storeName: string;
  gstin: string;
  address: string;
  phone: string;
  upiId: string;
  returnWindowDays: number;
  managerDiscountCap: number;
  deadStockDays: number;
  apparelGstThreshold: number;
  gstLowRate: number;
  gstHighRate: number;
  receiptFooter: string;
}

export interface CustomerDto {
  id: string;
  name: string | null;
  phone: string;
  storeCreditBalance: string;
  loyaltyPoints: number;
  orders?: { id: string; invoiceNumber: string; grandTotal: string; status: string; createdAt: string }[];
}
