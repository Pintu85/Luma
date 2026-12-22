import { apiRequest } from '@/services/apiClient';
import { readApiSession } from '@/services/authService';

// ---------------------------------------------------------------- Connection and sync

export interface ShopifyStore {
  id: string;
  businessId: string;
  shopDomain: string;
  storeName: string;
  storeEmail: string | null;
  currencyCode: string;
  ianaTimezone: string | null;
  status: string;
  tokenType: string;
  accessTokenExpiresAtUtc: string | null;
  grantedScopes: string[];
  missingScopes: string[];
  connectedAtUtc: string | null;
  lastSyncedAtUtc: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  webhookRegistered: boolean;
  webhookError: string | null;
  lowStockThreshold: number;
  createdAtUtc: string;
  updatedAtUtc: string;
}

export interface ShopifyStatus {
  configured: boolean;
  connected: boolean;
  status: string | null;
  store: ShopifyStore | null;
  requiredScopes: string[];
}

export interface ShopifySyncJob {
  id: string;
  type: string;
  status: string;
  triggeredBy: string | null;
  productsSynced: number;
  ordersSynced: number;
  customersSynced: number;
  inventoryItemsSynced: number;
  message: string | null;
  errorMessage: string | null;
  createdAtUtc: string;
  startedAtUtc: string | null;
  completedAtUtc: string | null;
}

export interface ShopifySyncLog {
  id: string;
  step: string;
  status: string;
  message: string | null;
  itemsProcessed: number;
  createdAtUtc: string;
  completedAtUtc: string | null;
}

export interface ShopifySyncStatus {
  businessId: string;
  storeStatus: string | null;
  lastSyncedAtUtc: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
  latestJob: ShopifySyncJob | null;
  recentJobs: ShopifySyncJob[];
  recentLogs: ShopifySyncLog[];
}

// ---------------------------------------------------------------- Products

export interface ShopifyProductImage {
  id: string;
  url: string;
  altText: string | null;
}

export interface ShopifySelectedOption {
  name: string;
  value: string;
}

export interface ShopifyVariant {
  id: string;
  shopifyVariantId: string;
  title: string;
  sku: string;
  price: number;
  compareAtPrice: number | null;
  inventoryItemId: string | null;
  inventoryQuantity: number;
  availableForSale: boolean;
  tracked: boolean;
  selectedOptions: ShopifySelectedOption[];
  imageUrl: string | null;
}

export interface ShopifyProduct {
  id: string;
  shopifyProductId: string;
  title: string;
  handle: string;
  descriptionHtml: string;
  descriptionText: string;
  productType: string;
  category: string;
  vendor: string;
  status: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  featuredImageUrl: string | null;
  images: ShopifyProductImage[];
  totalInventory: number;
  price: number;
  compareAtPrice: number | null;
  sku: string;
  variants: ShopifyVariant[];
  shopifyCreatedAtUtc: string | null;
  shopifyUpdatedAtUtc: string | null;
  syncedAtUtc: string;
}

export interface ShopifyProductList {
  items: ShopifyProduct[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  categories: string[];
  currencyCode: string;
}

export interface ShopifyProductVariantInput {
  shopifyVariantId?: string | null;
  title?: string | null;
  sku?: string | null;
  price: number;
  compareAtPrice?: number | null;
}

export interface ShopifyProductRequest {
  businessId: string;
  title: string;
  descriptionHtml?: string | null;
  productType?: string | null;
  vendor?: string | null;
  status?: string | null;
  tags?: string[] | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  imageUrls?: string[] | null;
  variants?: ShopifyProductVariantInput[] | null;
}

// ---------------------------------------------------------------- Inventory

export interface ShopifyInventoryRow {
  id: string;
  productId: string;
  productTitle: string;
  variantId: string;
  variantTitle: string;
  shopifyVariantId: string;
  sku: string;
  imageUrl: string | null;
  shopifyInventoryItemId: string;
  shopifyLocationId: string;
  locationName: string;
  available: number;
  onHand: number | null;
  committed: number | null;
  incoming: number | null;
  tracked: boolean;
  lowStockThreshold: number;
  stockStatus: string;
  updatedAtUtc: string;
}

export interface ShopifyLocation {
  id: string;
  name: string;
}

export interface ShopifyInventoryList {
  items: ShopifyInventoryRow[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  locations: ShopifyLocation[];
  lowStockThreshold: number;
  lastSyncedAtUtc: string | null;
  lowStockCount: number;
  outOfStockCount: number;
}

// ---------------------------------------------------------------- Orders

export interface ShopifyOrderItem {
  id: string;
  shopifyLineItemId: string;
  title: string;
  productShopifyId: string | null;
  productTitle: string | null;
  variantTitle: string | null;
  sku: string | null;
  quantity: number;
  originalUnitPrice: number;
  discountedTotal: number;
  refundedQuantity: number;
  refundableQuantity: number;
  imageUrl: string | null;
}

export interface ShopifyRefundedItem {
  lineItemId: string;
  title: string | null;
  quantity: number;
}

export interface ShopifyRefund {
  id: string;
  shopifyRefundId: string;
  totalRefunded: number;
  note: string | null;
  createdAtUtc: string;
  items: ShopifyRefundedItem[];
}

export interface ShopifyFulfillment {
  id: string;
  shopifyFulfillmentId: string;
  status: string;
  trackingCompany: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  createdAtUtc: string | null;
  updatedAtUtc: string | null;
}

export interface ShopifyTransaction {
  id: string;
  kind: string;
  status: string;
  gateway: string | null;
  amount: number;
  processedAtUtc: string | null;
}

export interface ShopifyAddress {
  name: string | null;
  company: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  province: string | null;
  provinceCode: string | null;
  country: string | null;
  countryCode: string | null;
  zip: string | null;
  phone: string | null;
}

export interface ShopifyOrderSummary {
  id: string;
  shopifyOrderId: string;
  orderNumber: string;
  customerShopifyId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  orderDateUtc: string;
  totalPrice: number;
  totalRefunded: number;
  currencyCode: string;
  displayFinancialStatus: string;
  displayFulfillmentStatus: string;
  itemCount: number;
  totalQuantity: number;
  updatedAtUtc: string;
}

export interface ShopifyOrderDetail {
  id: string;
  shopifyOrderId: string;
  orderNumber: string;
  customerShopifyId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  orderDateUtc: string;
  updatedAtUtc: string | null;
  processedAtUtc: string | null;
  cancelledAtUtc: string | null;
  closedAtUtc: string | null;
  testOrder: boolean;
  currencyCode: string;
  totalPrice: number;
  currentTotalPrice: number;
  subtotalPrice: number;
  totalDiscount: number;
  totalShipping: number;
  totalRefunded: number;
  totalTax: number;
  displayFinancialStatus: string;
  displayFulfillmentStatus: string;
  note: string | null;
  tags: string[];
  items: ShopifyOrderItem[];
  refunds: ShopifyRefund[];
  fulfillments: ShopifyFulfillment[];
  transactions: ShopifyTransaction[];
  shippingAddress: ShopifyAddress | null;
  billingAddress: ShopifyAddress | null;
  canCancel: boolean;
  canRefund: boolean;
  canFulfill: boolean;
}

export interface ShopifyOrderList {
  items: ShopifyOrderSummary[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  financialStatuses: string[];
  fulfillmentStatuses: string[];
}

export interface ShopifyOrderActionResponse {
  confirmed: boolean;
  message: string;
  order: ShopifyOrderDetail;
}

// ---------------------------------------------------------------- Customers

export interface ShopifyCustomer {
  id: string;
  shopifyCustomerId: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  numberOfOrders: number;
  totalSpent: number;
  currencyCode: string;
  lastOrderAtUtc: string | null;
  state: string;
  isRepeatCustomer: boolean;
  isHighValue: boolean;
  isInactive: boolean;
  isNew: boolean;
  createdAtUtc: string | null;
  updatedAtUtc: string | null;
}

export interface ShopifyCustomerSegments {
  all: number;
  repeat: number;
  highValue: number;
  inactive: number;
  new: number;
  highValueThreshold: number;
  inactiveDays: number;
}

export interface ShopifyCustomerList {
  items: ShopifyCustomer[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  segments: ShopifyCustomerSegments;
  contactDataAvailable: boolean;
  contactDataNote: string | null;
}

export interface ShopifyCustomerDetail {
  customer: ShopifyCustomer;
  recentOrders: ShopifyOrderSummary[];
  contactDataAvailable: boolean;
  contactDataNote: string | null;
}

// ---------------------------------------------------------------- Analytics

export interface ShopifyAnalyticsKpis {
  grossSales: number;
  discounts: number;
  refunds: number;
  returns: number | null;
  netSales: number;
  totalSales: number;
  totalOrders: number;
  averageOrderValue: number;
  totalCustomers: number;
  repeatCustomerRate: number;
  shipping: number;
  taxes: number;
  unitsSold: number;
  cancelledOrders: number;
  unknownCustomerOrders: number;
}

export interface ShopifyAnalyticsComparison {
  totalSalesChangePercent: number | null;
  netSalesChangePercent: number | null;
  ordersChangePercent: number | null;
  aovChangePercent: number | null;
}

export interface ShopifySalesPoint {
  dateUtc: string;
  totalSales: number;
  netSales: number;
  orders: number;
  refunds: number;
}

export interface ShopifyRefundPoint {
  dateUtc: string;
  amount: number;
  count: number;
}

export interface ShopifyWeekdaySales {
  day: string;
  totalSales: number;
  netSales: number;
  orders: number;
}

export interface ShopifyProductPerformance {
  productShopifyId: string | null;
  title: string;
  sku: string | null;
  category: string;
  unitsSold: number;
  revenue: number;
  orders: number;
  currentInventory: number | null;
}

export interface ShopifyCategoryPerformance {
  category: string;
  unitsSold: number;
  revenue: number;
  orders: number;
}

export interface ShopifyCustomerMetrics {
  totalCustomers: number;
  newCustomers: number;
  repeatCustomers: number;
  repeatCustomerRate: number;
  ordersFromKnownCustomers: number;
  guestOrders: number;
  customerDataAvailable: boolean;
  note: string | null;
}

export interface ShopifyNewVsRepeatPoint {
  dateUtc: string;
  newCustomers: number;
  repeatCustomers: number;
}

export interface ShopifyCustomerSegmentSummary {
  segment: string;
  customers: number;
  totalSpent: number;
}

export interface ShopifyAnalyticsOverview {
  fromUtc: string;
  toUtc: string;
  currencyCode: string;
  storeName: string;
  shopDomain: string;
  lastSyncedAtUtc: string | null;
  dataAvailable: boolean;
  notes: string[];
  kpis: ShopifyAnalyticsKpis;
  previousPeriod: ShopifyAnalyticsKpis;
  comparison: ShopifyAnalyticsComparison;
  salesOverTime: ShopifySalesPoint[];
  refundTrend: ShopifyRefundPoint[];
  salesByDayOfWeek: ShopifyWeekdaySales[];
  topProducts: ShopifyProductPerformance[];
  topCategories: ShopifyCategoryPerformance[];
  recentOrders: ShopifyOrderSummary[];
  lowStockProducts: ShopifyInventoryRow[];
  customerMetrics: ShopifyCustomerMetrics;
}

export interface ShopifySalesAnalytics {
  fromUtc: string;
  toUtc: string;
  currencyCode: string;
  kpis: ShopifyAnalyticsKpis;
  salesOverTime: ShopifySalesPoint[];
  salesByDayOfWeek: ShopifyWeekdaySales[];
  refundTrend: ShopifyRefundPoint[];
  notes: string[];
}

export interface ShopifyProductAnalytics {
  fromUtc: string;
  toUtc: string;
  currencyCode: string;
  topProducts: ShopifyProductPerformance[];
  slowMovers: ShopifyProductPerformance[];
  decliningProducts: ShopifyProductPerformance[];
  categories: ShopifyCategoryPerformance[];
  notes: string[];
}

export interface ShopifyCustomerAnalytics {
  fromUtc: string;
  toUtc: string;
  currencyCode: string;
  metrics: ShopifyCustomerMetrics;
  newVsRepeatOverTime: ShopifyNewVsRepeatPoint[];
  segments: ShopifyCustomerSegmentSummary[];
  notes: string[];
}

// ---------------------------------------------------------------- AI

export interface ShopifyProductAiResponse {
  productId: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  captions: string[];
  hashtags: string[];
  campaignIdeas: string[];
  credits: number;
  provider: string;
  model: string;
}

export interface ShopifyMarketingAiResponse {
  focus: string;
  fromUtc: string;
  toUtc: string;
  contextSummary: string;
  reply: string;
  credits: number;
  provider: string;
  model: string;
}

// ---------------------------------------------------------------- Client

function tokenOrThrow(): string {
  const session = readApiSession();
  if (!session) throw new Error('Your session has ended. Sign in again.');
  return session.token;
}

function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function getShopifyStatus(businessId: string): Promise<ShopifyStatus> {
  return apiRequest(`/api/integrations/shopify/status${qs({ businessId })}`, { token: tokenOrThrow() });
}

export function getShopifyConnectUrl(
  businessId: string,
  shop: string,
): Promise<{ url: string; redirectUri: string; shopDomain: string }> {
  return apiRequest(`/api/integrations/shopify/connect${qs({ businessId, shop })}`, { token: tokenOrThrow() });
}

export function disconnectShopify(businessId: string): Promise<void> {
  return apiRequest(`/api/integrations/shopify/disconnect${qs({ businessId })}`, {
    method: 'DELETE',
    token: tokenOrThrow(),
  });
}

export function updateShopifySettings(businessId: string, lowStockThreshold: number): Promise<ShopifyStore> {
  return apiRequest('/api/integrations/shopify/settings', {
    method: 'PUT',
    token: tokenOrThrow(),
    body: { businessId, lowStockThreshold },
  });
}

export function startShopifySync(businessId: string, type: 'full' | 'incremental' = 'full'): Promise<ShopifySyncJob> {
  return apiRequest('/api/shopify/sync', {
    method: 'POST',
    token: tokenOrThrow(),
    body: { businessId, type },
  });
}

export function getShopifySyncStatus(businessId: string): Promise<ShopifySyncStatus> {
  return apiRequest(`/api/shopify/sync/status${qs({ businessId })}`, { token: tokenOrThrow() });
}

export function listShopifyProducts(
  businessId: string,
  params: { search?: string; status?: string; category?: string; page?: number; pageSize?: number } = {},
): Promise<ShopifyProductList> {
  return apiRequest(`/api/shopify/products${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function getShopifyProduct(id: string, businessId: string): Promise<ShopifyProduct> {
  return apiRequest(`/api/shopify/products/${id}${qs({ businessId })}`, { token: tokenOrThrow() });
}

export function createShopifyProduct(request: ShopifyProductRequest): Promise<ShopifyProduct> {
  return apiRequest('/api/shopify/products', { method: 'POST', token: tokenOrThrow(), body: request });
}

export function updateShopifyProduct(id: string, request: ShopifyProductRequest): Promise<ShopifyProduct> {
  return apiRequest(`/api/shopify/products/${id}`, { method: 'PUT', token: tokenOrThrow(), body: request });
}

export function updateShopifyProductInventory(
  productId: string,
  body: { businessId: string; inventoryLevelId: string; availableQuantity: number },
): Promise<{ items: ShopifyInventoryRow[]; message: string }> {
  return apiRequest(`/api/shopify/products/${productId}/inventory`, { method: 'POST', token: tokenOrThrow(), body });
}

export function syncShopifyProducts(businessId: string): Promise<ShopifySyncJob> {
  return apiRequest(`/api/shopify/products/sync${qs({ businessId })}`, { method: 'POST', token: tokenOrThrow() });
}

export function listShopifyInventory(
  businessId: string,
  params: { search?: string; status?: string; locationId?: string; page?: number; pageSize?: number } = {},
): Promise<ShopifyInventoryList> {
  return apiRequest(`/api/shopify/inventory${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function listShopifyLowStock(businessId: string): Promise<ShopifyInventoryRow[]> {
  return apiRequest(`/api/shopify/inventory/low-stock${qs({ businessId })}`, { token: tokenOrThrow() });
}

export function listShopifyOrders(
  businessId: string,
  params: {
    search?: string;
    from?: string;
    to?: string;
    paymentStatus?: string;
    fulfillmentStatus?: string;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<ShopifyOrderList> {
  return apiRequest(`/api/shopify/orders${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function getShopifyOrder(id: string, businessId: string): Promise<ShopifyOrderDetail> {
  return apiRequest(`/api/shopify/orders/${id}${qs({ businessId })}`, { token: tokenOrThrow() });
}

export function cancelShopifyOrder(
  id: string,
  body: { businessId: string; reason?: string; restock: boolean; notifyCustomer: boolean; refund: boolean; staffNote?: string },
): Promise<ShopifyOrderActionResponse> {
  return apiRequest(`/api/shopify/orders/${id}/cancel`, { method: 'POST', token: tokenOrThrow(), body });
}

export function refundShopifyOrder(
  id: string,
  body: { businessId: string; items?: Array<{ orderItemId: string; quantity: number }>; note?: string; notifyCustomer: boolean },
): Promise<ShopifyOrderActionResponse> {
  return apiRequest(`/api/shopify/orders/${id}/refund`, { method: 'POST', token: tokenOrThrow(), body });
}

export function fulfillShopifyOrder(
  id: string,
  body: {
    businessId: string;
    trackingCompany?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    notifyCustomer: boolean;
  },
): Promise<ShopifyOrderActionResponse> {
  return apiRequest(`/api/shopify/orders/${id}/fulfill`, { method: 'POST', token: tokenOrThrow(), body });
}

export function listShopifyCustomers(
  businessId: string,
  params: { search?: string; segment?: string; page?: number; pageSize?: number } = {},
): Promise<ShopifyCustomerList> {
  return apiRequest(`/api/shopify/customers${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function getShopifyCustomer(id: string, businessId: string): Promise<ShopifyCustomerDetail> {
  return apiRequest(`/api/shopify/customers/${id}${qs({ businessId })}`, { token: tokenOrThrow() });
}

export type AnalyticsRangeParams = { preset?: string; from?: string; to?: string };

export function getShopifyAnalyticsOverview(
  businessId: string,
  params: AnalyticsRangeParams = {},
): Promise<ShopifyAnalyticsOverview> {
  return apiRequest(`/api/shopify/analytics/overview${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function getShopifySalesAnalytics(
  businessId: string,
  params: AnalyticsRangeParams = {},
): Promise<ShopifySalesAnalytics> {
  return apiRequest(`/api/shopify/analytics/sales${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function getShopifyProductAnalytics(
  businessId: string,
  params: AnalyticsRangeParams = {},
): Promise<ShopifyProductAnalytics> {
  return apiRequest(`/api/shopify/analytics/products${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function getShopifyCustomerAnalytics(
  businessId: string,
  params: AnalyticsRangeParams = {},
): Promise<ShopifyCustomerAnalytics> {
  return apiRequest(`/api/shopify/analytics/customers${qs({ businessId, ...params })}`, { token: tokenOrThrow() });
}

export function generateShopifyProductCopy(businessId: string, productId: string): Promise<ShopifyProductAiResponse> {
  return apiRequest('/api/shopify/ai/product', {
    method: 'POST',
    token: tokenOrThrow(),
    body: { businessId, productId },
  });
}

export function generateShopifyMarketingAdvice(
  businessId: string,
  focus: string,
  days = 30,
): Promise<ShopifyMarketingAiResponse> {
  return apiRequest('/api/shopify/ai/marketing', {
    method: 'POST',
    token: tokenOrThrow(),
    body: { businessId, focus, days },
  });
}

export function formatShopifyMoney(value: number | null | undefined, currency: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency || ''}`.trim();
  }
}
