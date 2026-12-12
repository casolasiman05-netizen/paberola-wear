'use client';

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import type {
  AppUser,
  Branch,
  Customer,
  InventoryItem,
  Order,
  PaymentLog,
  Product,
  ProductImage,
  PurchaseOrder,
  RoleId,
  Supplier,
} from '@/lib/types';
import { AccountSettingsCard, PortalShell, type NavItem, type PortalNotification } from './PortalShell';
import { formatBranchName } from '@/lib/branches';
import { formatCompactCurrency, formatCurrency, formatNumber } from '@/lib/format';
import { readImageFile } from '@/lib/image-upload';
import { downloadCsv } from '@/lib/csv-export';

interface ManagerPortalProps {
  user: AppUser;
  branches: Branch[];
  products: Product[];
  inventory: InventoryItem[];
  orders: Order[];
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
  users: AppUser[];
  paymentLogs: PaymentLog[];
  customers?: Customer[];
}

export function ManagerPortalClient({
  user,
  branches,
  products,
  inventory,
  orders,
  purchaseOrders,
  suppliers,
  users,
  paymentLogs,
  customers = [],
}: ManagerPortalProps) {
  const router = useRouter();
  const [tab, setTab] = useState('dashboard');
  const [toast, setToast] = useState('');
  const [reportType, setReportType] = useState<'orders' | 'inventory' | 'pos' | 'sales'>('orders');

  // Interactive Analytics Filters
  const [anaBranch, setAnaBranch] = useState('All');
  const [anaChannel, setAnaChannel] = useState('All');
  const [anaPayment, setAnaPayment] = useState('All');
  const [anaProvider, setAnaProvider] = useState<'All' | 'Cash' | 'GCash' | 'Maya' | 'QR Ph'>('All');
  const [anaCategory, setAnaCategory] = useState('All');
  const [anaRange, setAnaRange] = useState<'all' | '2026' | '2025' | '2024' | '30d' | '7d'>('all');
  const [trendMode, setTrendMode] = useState<'monthly' | 'quarterly' | 'daily'>('quarterly');
  const [trendMetric, setTrendMetric] = useState<'revenue' | 'orders'>('revenue');
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);
  const [pinnedPointIdx, setPinnedPointIdx] = useState<number | null>(null);
  const [barMode, setBarMode] = useState<'category' | 'year' | 'branch'>('category');
  const [activeBarIdx, setActiveBarIdx] = useState<number | null>(null);
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);
  const [topSortBy, setTopSortBy] = useState<'revenue' | 'units'>('revenue');
  const [topLimit, setTopLimit] = useState<5 | 10>(5);

  // Analytics Customizable Widget Visibility (persisted in localStorage, hydration-safe)
  type AnalyticsWidgetKey = 'kpis' | 'trend' | 'payment' | 'breakdown' | 'topProducts' | 'lowStock';
  const savedWidgetsRaw = useSyncExternalStore(
    (onStoreChange) => {
      const handler = () => onStoreChange();
      window.addEventListener('celeste-ana-widgets', handler);
      window.addEventListener('storage', handler);
      return () => {
        window.removeEventListener('celeste-ana-widgets', handler);
        window.removeEventListener('storage', handler);
      };
    },
    () => {
      try {
        return window.localStorage.getItem('celeste_analytics_widgets_v1');
      } catch {
        return null;
      }
    },
    () => null
  );
  const anaWidgets = useMemo<Record<AnalyticsWidgetKey, boolean>>(() => {
    const defaults: Record<AnalyticsWidgetKey, boolean> = {
      kpis: true,
      trend: true,
      payment: true,
      breakdown: true,
      topProducts: true,
      lowStock: true,
    };
    if (!savedWidgetsRaw) return defaults;
    try {
      const parsed = JSON.parse(savedWidgetsRaw) as Partial<Record<AnalyticsWidgetKey, boolean>>;
      return { ...defaults, ...parsed };
    } catch {
      return defaults;
    }
  }, [savedWidgetsRaw]);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const customizeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!customizeOpen) return;
    const onDown = (e: MouseEvent) => {
      if (customizeRef.current && !customizeRef.current.contains(e.target as Node)) {
        setCustomizeOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [customizeOpen]);

  const updateAnaWidgets = (next: Record<AnalyticsWidgetKey, boolean>) => {
    try {
      window.localStorage.setItem('celeste_analytics_widgets_v1', JSON.stringify(next));
      window.dispatchEvent(new Event('celeste-ana-widgets'));
    } catch {
      // ignore storage errors
    }
  };

  const toggleAnaWidget = (key: AnalyticsWidgetKey) => {
    updateAnaWidgets({ ...anaWidgets, [key]: !anaWidgets[key] });
  };

  const applyAnaPreset = (preset: 'all' | 'executive' | 'sales' | 'operations') => {
    const presets: Record<typeof preset, Record<AnalyticsWidgetKey, boolean>> = {
      all: { kpis: true, trend: true, payment: true, breakdown: true, topProducts: true, lowStock: true },
      executive: { kpis: true, trend: true, payment: false, breakdown: true, topProducts: false, lowStock: false },
      sales: { kpis: true, trend: false, payment: true, breakdown: true, topProducts: true, lowStock: false },
      operations: { kpis: true, trend: false, payment: false, breakdown: false, topProducts: true, lowStock: true },
    };
    updateAnaWidgets(presets[preset]);
  };

  const visibleWidgetCount = Object.values(anaWidgets).filter(Boolean).length;

  // Orders filter, detail & cancel modal
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [orderChannelFilter, setOrderChannelFilter] = useState('All');
  const [orderYearFilter, setOrderYearFilter] = useState('All');
  const [orderDateFilter, setOrderDateFilter] = useState('');
  const [viewOrderTarget, setViewOrderTarget] = useState<Order | null>(null);
  const [cancelOrderTarget, setCancelOrderTarget] = useState<Order | null>(null);

  // Products filter, modal & inactive confirm
  const [prodSearch, setProdSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('All');
  const [prodStatusFilter, setProdStatusFilter] = useState('All');
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pCat, setPCat] = useState('Tops');
  const [pBranch, setPBranch] = useState('BRN-001');
  const [pReorder, setPReorder] = useState('5');
  const [pStock, setPStock] = useState('10');
  const [pDesc, setPDesc] = useState('');
  const [pColors, setPColors] = useState('Cream, Espresso');
  const [pGallery, setPGallery] = useState<ProductImage[]>([]);
  const [pImageErr, setPImageErr] = useState('');
  const [inactiveTarget, setInactiveTarget] = useState<Product | null>(null);

  // Inventory filter & adjust modal
  const [invSearch, setInvSearch] = useState('');
  const [invBranchFilter, setInvBranchFilter] = useState('All');
  const [invAlertFilter, setInvAlertFilter] = useState('All');
  const [adjustInvTarget, setAdjustInvTarget] = useState<InventoryItem | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('5');
  const [adjustNotes, setAdjustNotes] = useState('');

  // PO filter & modal
  const [poSearch, setPoSearch] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState('All');
  const [poDateFilter, setPoDateFilter] = useState('');
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poSup, setPoSup] = useState(suppliers[0]?.supplier_id || '');
  const [poBranch, setPoBranch] = useState('BRN-001');
  const [poProduct, setPoProduct] = useState(products[0]?.product_id || '');
  const [poQty, setPoQty] = useState('20');
  const [poCost, setPoCost] = useState('450');
  const [poStatus, setPoStatus] = useState('Ordered');

  // Supplier filter & modal (add/edit)
  const [supSearch, setSupSearch] = useState('');
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [supName, setSupName] = useState('');
  const [supContact, setSupContact] = useState('');

  // Users filter, add & access modal (name read-only on edit!)
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('All');
  const [userStatusFilter, setUserStatusFilter] = useState('All');
  const [editUserTarget, setEditUserTarget] = useState<AppUser | null>(null);
  const [uRole, setURole] = useState<RoleId>('ROL-003');
  const [uBranch, setUBranch] = useState<string>('BRN-001');
  const [uStatus, setUStatus] = useState<'Active' | 'Inactive'>('Active');
  const [addUserModalOpen, setAddUserModalOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('Password123!');
  const [newUserRole, setNewUserRole] = useState<RoleId>('ROL-003');
  const [newUserBranch, setNewUserBranch] = useState<string>('BRN-001');
  const [newUserContact, setNewUserContact] = useState('');
  const [addUserErr, setAddUserErr] = useState('');
  const [addUserBusy, setAddUserBusy] = useState(false);

  async function createNewUser(e: React.FormEvent) {
    e.preventDefault();
    setAddUserErr('');
    setAddUserBusy(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: newUserName.trim(),
          email: newUserEmail.trim(),
          password: newUserPassword,
          role_id: newUserRole,
          branch_id: newUserRole === 'ROL-003' || newUserRole === 'ROL-004' ? newUserBranch : null,
          contact_no: newUserContact.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddUserErr(data.error || 'Could not create user.');
        return;
      }
      setAddUserModalOpen(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('Password123!');
      setNewUserContact('');
      notify(`User ${data.user?.user_id || ''} created`);
    } finally {
      setAddUserBusy(false);
    }
  }

  // Payment logs filter
  const [logSearch, setLogSearch] = useState('');
  const [logStatusFilter, setLogStatusFilter] = useState('All');
  const [logDateFilter, setLogDateFilter] = useState('');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2400);
    router.refresh();
  };

  const lowStockItems = inventory.filter((i) => i.quantity <= i.reorder_level);
  const pendingOrdersCount = orders.filter((o) => o.status === 'Pending').length;

  // Helper to match non-range filters
  const matchesCoreFilters = (
    o: Order,
    opts?: { ignoreBranch?: boolean; ignoreProvider?: boolean; ignoreRange?: boolean }
  ) => {
    if (!opts?.ignoreBranch && anaBranch !== 'All' && o.branch_id !== anaBranch) return false;
    if (anaChannel !== 'All' && o.channel !== anaChannel) return false;
    if (anaPayment !== 'All' && o.payment_method !== anaPayment) return false;
    if (!opts?.ignoreProvider && anaProvider !== 'All') {
      if (anaProvider === 'Cash' && o.payment_method !== 'Cash') return false;
      if (anaProvider !== 'Cash' && (o.payment_method !== 'E-wallet' || o.ewallet_provider !== anaProvider)) return false;
    }
    if (!opts?.ignoreRange && anaRange !== 'all') {
      const createdDate = new Date(o.created_at);
      const createdMs = createdDate.getTime();
      const diffDays = (nowMs - createdMs) / 86400000;
      if (anaRange === '7d' && diffDays > 7) return false;
      if (anaRange === '30d' && diffDays > 30) return false;
      if ((anaRange === '2026' || anaRange === '2025' || anaRange === '2024') && createdDate.getFullYear() !== Number(anaRange)) {
        return false;
      }
    }
    return true;
  };

  // Filtered Analytics Dataset
  const nowMs = new Date().getTime();
  const analyticsOrders = orders.filter((o) => matchesCoreFilters(o));
  const anaCompleted = analyticsOrders.filter((o) => o.status === 'Completed');
  const anaPending = analyticsOrders.filter((o) => o.status === 'Pending').length;
  const anaCancelled = analyticsOrders.filter((o) => o.status === 'Cancelled').length;
  const totalRevenue = anaCompleted.reduce((s, o) => s + o.total_amount, 0);
  const avgOrderValue = anaCompleted.length > 0 ? totalRevenue / anaCompleted.length : 0;
  const anaLowStock = lowStockItems.filter((i) => anaBranch === 'All' || i.branch_id === anaBranch);

  // YoY Revenue Comparison (computed from real 3-year data)
  const completedIgnoringRange = orders.filter((o) => o.status === 'Completed' && matchesCoreFilters(o, { ignoreRange: true }));
  const revByYear = new Map<number, number>();
  for (const o of completedIgnoringRange) {
    const yr = new Date(o.created_at).getFullYear();
    revByYear.set(yr, (revByYear.get(yr) || 0) + o.total_amount);
  }
  const yoyComparison = (() => {
    if (anaRange === '2026' || anaRange === '2025') {
      const curYr = Number(anaRange);
      const prevYr = curYr - 1;
      const curRev = revByYear.get(curYr) || 0;
      const prevRev = revByYear.get(prevYr) || 0;
      if (prevRev > 0) {
        return { pct: ((curRev - prevRev) / prevRev) * 100, label: `vs ${prevYr}` };
      }
    } else if (anaRange === 'all') {
      const r24 = revByYear.get(2024) || 0;
      const r26 = revByYear.get(2026) || 0;
      if (r24 > 0 && r26 > 0) {
        return { pct: ((r26 - r24) / r24) * 100, label: '2024 → 2026' };
      }
    }
    return null;
  })();

  const hasActiveAnaFilters =
    anaBranch !== 'All' ||
    anaChannel !== 'All' ||
    anaPayment !== 'All' ||
    anaProvider !== 'All' ||
    anaCategory !== 'All' ||
    anaRange !== 'all';

  const resetAnaFilters = () => {
    setAnaBranch('All');
    setAnaChannel('All');
    setAnaPayment('All');
    setAnaProvider('All');
    setAnaCategory('All');
    setAnaRange('all');
    setPinnedPointIdx(null);
    setHoveredPointIdx(null);
  };

  const navItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'analytics', label: 'Analytics', icon: 'logs' },
    { id: 'orders', label: 'Orders', icon: 'orders', badge: pendingOrdersCount },
    { id: 'products', label: 'Products', icon: 'products' },
    { id: 'inventory', label: 'Inventory', icon: 'inventory', badge: lowStockItems.length },
    { id: 'pos', label: 'Purchase Orders', icon: 'po', section: 'Supply' },
    { id: 'suppliers', label: 'Suppliers', icon: 'suppliers', section: 'Supply' },
    { id: 'users', label: 'Users', icon: 'users', section: 'Admin' },
    { id: 'logs', label: 'Payment Logs', icon: 'logs', section: 'Admin' },
  ];

  const notifications: PortalNotification[] = [
    ...lowStockItems.map((i) => ({
      id: `low-${i.inventory_id}`,
      title: `Low stock · ${i.product_id}`,
      detail: `${formatBranchName(i.branch_id, branches)} has ${i.quantity} left (reorder at ${i.reorder_level})`,
      tone: 'warn' as const,
    })),
    ...orders
      .filter((o) => o.status === 'Pending')
      .map((o) => ({
        id: `ord-${o.order_id}`,
        title: `Pending order · ${o.order_id}`,
        detail: `${o.channel} · ${formatCurrency(o.total_amount)} (${o.payment_method})`,
        tone: 'info' as const,
      })),
  ];

  function handleDownloadReport() {
    const stamp = new Date().toISOString().slice(0, 10);
    if (reportType === 'orders') {
      downloadCsv(
        `celeste-orders-${stamp}.csv`,
        ['Order ID', 'Branch', 'Channel', 'Payment Method', 'E-wallet', 'Total (PHP)', 'Status', 'Created At'],
        analyticsOrders.map((o) => [o.order_id, o.branch_id, o.channel, o.payment_method, o.ewallet_provider || '', o.total_amount.toFixed(2), o.status, o.created_at])
      );
    } else if (reportType === 'inventory') {
      downloadCsv(
        `celeste-inventory-${stamp}.csv`,
        ['Inventory ID', 'Branch', 'Product ID', 'Product Name', 'Available', 'Reserved', 'Reorder Level', 'Alert'],
        inventory
          .filter((i) => anaBranch === 'All' || i.branch_id === anaBranch)
          .map((i) => {
            const prod = products.find((p) => p.product_id === i.product_id);
            return [i.inventory_id, i.branch_id, i.product_id, prod?.name || '', i.quantity, i.reserved_qty, i.reorder_level, i.quantity <= i.reorder_level ? 'Low Stock' : 'Healthy'];
          })
      );
    } else if (reportType === 'pos') {
      downloadCsv(
        `celeste-purchase-orders-${stamp}.csv`,
        ['PO ID', 'Branch', 'Supplier', 'Product', 'Quantity', 'Total Cost (PHP)', 'Status', 'Created At'],
        purchaseOrders
          .filter((p) => anaBranch === 'All' || p.branch_id === anaBranch)
          .map((p) => [p.po_id, p.branch_id, p.supplier_id, p.product_id, p.quantity, p.total_cost.toFixed(2), p.status, p.created_at])
      );
    } else {
      downloadCsv(
        `celeste-sales-summary-${stamp}.csv`,
        ['Branch ID', 'Branch Name', 'Completed Orders', 'Revenue (PHP)'],
        branches
          .filter((b) => anaBranch === 'All' || b.branch_id === anaBranch)
          .map((b) => {
            const brOrders = anaCompleted.filter((o) => o.branch_id === b.branch_id);
            return [b.branch_id, b.branch_name, brOrders.length, brOrders.reduce((s, o) => s + o.total_amount, 0).toFixed(2)];
          })
      );
    }
    notify('Filtered report downloaded');
  }

  const onlineCount = analyticsOrders.filter((o) => o.channel === 'Online').length;
  const posCount = analyticsOrders.filter((o) => o.channel === 'POS').length;
  const channelSum = Math.max(onlineCount + posCount, 1);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const trendPoints = (() => {
    if (trendMode === 'daily') {
      return Array.from({ length: 7 }, (_, idx) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - idx));
        const dayKey = d.toISOString().slice(0, 10);
        const dayOrders = anaCompleted.filter((o) => o.created_at.slice(0, 10) === dayKey);
        return {
          label: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' }),
          shortLabel: d.toLocaleDateString(undefined, { weekday: 'short' }),
          value: dayOrders.reduce((s, o) => s + o.total_amount, 0),
          orders: dayOrders.length,
        };
      });
    }

    if (trendMode === 'quarterly') {
      const targetYears =
        anaRange === '2024' || anaRange === '2025' || anaRange === '2026'
          ? [Number(anaRange)]
          : [2024, 2025, 2026];
      const buckets: { key: string; label: string; shortLabel: string; value: number; orders: number }[] = [];
      for (const yr of targetYears) {
        for (let q = 1; q <= 4; q++) {
          buckets.push({
            key: `${yr}-Q${q}`,
            label: `Q${q} ${yr}`,
            shortLabel: targetYears.length > 1 ? `Q${q} '${String(yr).slice(2)}` : `Q${q}`,
            value: 0,
            orders: 0,
          });
        }
      }
      const bucketMap = new Map(buckets.map((b) => [b.key, b]));
      for (const o of anaCompleted) {
        const d = new Date(o.created_at);
        const q = Math.floor(d.getMonth() / 3) + 1;
        const b = bucketMap.get(`${d.getFullYear()}-Q${q}`);
        if (b) {
          b.value += o.total_amount;
          b.orders += 1;
        }
      }
      return buckets;
    }

    // Monthly (12 months for selected year, or latest 12 months for All / 30D / 7D)
    const targetYear =
      anaRange === '2024' || anaRange === '2025' || anaRange === '2026'
        ? Number(anaRange)
        : 2026;
    const buckets = monthNames.map((m, idx) => ({
      monthIdx: idx,
      label: `${m} ${targetYear}`,
      shortLabel: m,
      value: 0,
      orders: 0,
    }));
    for (const o of anaCompleted) {
      const d = new Date(o.created_at);
      if (d.getFullYear() === targetYear) {
        const b = buckets[d.getMonth()];
        if (b) {
          b.value += o.total_amount;
          b.orders += 1;
        }
      }
    }
    return buckets;
  })();

  const maxTrend = Math.max(
    ...trendPoints.map((t) => (trendMetric === 'revenue' ? t.value : t.orders)),
    1
  );
  const svgCoords = trendPoints.map((pt, i) => {
    const metricVal = trendMetric === 'revenue' ? pt.value : pt.orders;
    const x = 66 + (i * 794) / Math.max(trendPoints.length - 1, 1);
    const y = 175 - (metricVal / maxTrend) * 140;
    return { ...pt, metricVal, x, y };
  });
  const polylinePts = svgCoords.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPts = `66,180 ${polylinePts} 860,180`;
  const effectivePointIdx = hoveredPointIdx ?? pinnedPointIdx;
  const activePoint =
    effectivePointIdx !== null && svgCoords[effectivePointIdx]
      ? svgCoords[effectivePointIdx]
      : svgCoords[svgCoords.length - 1];

  const categorySalesMap = new Map<string, { revenue: number; onlineRevenue: number; posRevenue: number; units: number }>();
  for (const ord of anaCompleted) {
    for (const item of ord.items || []) {
      const prod = products.find((p) => p.product_id === item.product_id);
      const cat = prod?.category || 'Other';
      const cur = categorySalesMap.get(cat) || { revenue: 0, onlineRevenue: 0, posRevenue: 0, units: 0 };
      categorySalesMap.set(cat, {
        revenue: cur.revenue + item.line_total,
        onlineRevenue: cur.onlineRevenue + (ord.channel === 'Online' ? item.line_total : 0),
        posRevenue: cur.posRevenue + (ord.channel === 'POS' ? item.line_total : 0),
        units: cur.units + item.quantity,
      });
    }
  }

  const completedIgnoringBranch = orders.filter((o) => o.status === 'Completed' && matchesCoreFilters(o, { ignoreBranch: true }));
  const barData = (() => {
    if (barMode === 'category') {
      return Array.from(categorySalesMap.entries())
        .map(([label, stats]) => ({
          key: label,
          label,
          value: stats.revenue,
          onlineValue: stats.onlineRevenue,
          posValue: stats.posRevenue,
          meta: `${formatNumber(stats.units)} units`,
          isSelected: anaCategory === label,
        }))
        .sort((a, b) => b.value - a.value);
    }
    if (barMode === 'year') {
      return [2024, 2025, 2026].map((yr) => {
        const yrOrders = completedIgnoringRange.filter((o) => new Date(o.created_at).getFullYear() === yr);
        const onlineValue = yrOrders.filter((o) => o.channel === 'Online').reduce((s, o) => s + o.total_amount, 0);
        const posValue = yrOrders.filter((o) => o.channel === 'POS').reduce((s, o) => s + o.total_amount, 0);
        return {
          key: String(yr),
          label: String(yr),
          value: onlineValue + posValue,
          onlineValue,
          posValue,
          meta: `${formatNumber(yrOrders.length)} orders`,
          isSelected: anaRange === String(yr),
        };
      });
    }
    return branches.map((b) => {
      const brOrders = completedIgnoringBranch.filter((o) => o.branch_id === b.branch_id);
      const onlineValue = brOrders.filter((o) => o.channel === 'Online').reduce((s, o) => s + o.total_amount, 0);
      const posValue = brOrders.filter((o) => o.channel === 'POS').reduce((s, o) => s + o.total_amount, 0);
      return {
        key: b.branch_id,
        label: formatBranchName(b.branch_id, branches),
        value: onlineValue + posValue,
        onlineValue,
        posValue,
        meta: `${formatNumber(brOrders.length)} orders`,
        isSelected: anaBranch === b.branch_id,
      };
    });
  })();
  const maxBar = Math.max(...barData.map((b) => b.value), 1);
  const barTotalValue = barData.reduce((s, b) => s + b.value, 0);

  // Top Selling Products (computed from filtered completed orders + optional category cross-filter)
  const productSalesMap = new Map<string, { name: string; category: string; units: number; revenue: number }>();
  for (const ord of anaCompleted) {
    for (const item of ord.items || []) {
      const prod = products.find((p) => p.product_id === item.product_id);
      const cat = prod?.category || 'Apparel';
      if (anaCategory !== 'All' && cat !== anaCategory) continue;
      const cur = productSalesMap.get(item.product_id) || {
        name: item.product_name,
        category: cat,
        units: 0,
        revenue: 0,
      };
      productSalesMap.set(item.product_id, {
        ...cur,
        units: cur.units + item.quantity,
        revenue: cur.revenue + item.line_total,
      });
    }
  }
  const topProducts = Array.from(productSalesMap.entries())
    .map(([productId, stats]) => ({ productId, ...stats }))
    .sort((a, b) => (topSortBy === 'revenue' ? b.revenue - a.revenue : b.units - a.units))
    .slice(0, topLimit);
  const maxTopProdMetric = Math.max(...topProducts.map((p) => (topSortBy === 'revenue' ? p.revenue : p.units)), 1);

  // Fulfillment & Inventory Health metrics
  const scopedInv = inventory.filter((i) => anaBranch === 'All' || i.branch_id === anaBranch);
  const totalOnHand = scopedInv.reduce((s, i) => s + i.quantity, 0);
  const totalReserved = scopedInv.reduce((s, i) => s + i.reserved_qty, 0);
  const cancelRate = analyticsOrders.length > 0 ? Math.round((anaCancelled / analyticsOrders.length) * 100) : 0;
  const onlineFiltered = analyticsOrders.filter((o) => o.channel === 'Online' && o.status !== 'Cancelled');
  const fulfillmentCounts = {
    Placed: onlineFiltered.filter((o) => o.fulfillment_status === 'Placed').length,
    Confirmed: onlineFiltered.filter((o) => o.fulfillment_status === 'Confirmed').length,
    Packed: onlineFiltered.filter((o) => o.fulfillment_status === 'Packed').length,
    Delivered: onlineFiltered.filter((o) => o.fulfillment_status === 'Delivered').length,
  };

  // Payment & E-wallet Provider Donut Data (ignores anaProvider so all slices remain clickable)
  const completedForDonut = orders.filter((o) => o.status === 'Completed' && matchesCoreFilters(o, { ignoreProvider: true }));
  const providerSlicesRaw = [
    { label: 'Cash' as const, color: '#c4733a', orders: completedForDonut.filter((o) => o.payment_method === 'Cash') },
    { label: 'GCash' as const, color: '#3b82f6', orders: completedForDonut.filter((o) => o.payment_method === 'E-wallet' && o.ewallet_provider === 'GCash') },
    { label: 'Maya' as const, color: '#22c55e', orders: completedForDonut.filter((o) => o.payment_method === 'E-wallet' && o.ewallet_provider === 'Maya') },
    { label: 'QR Ph' as const, color: '#f59e0b', orders: completedForDonut.filter((o) => o.payment_method === 'E-wallet' && o.ewallet_provider === 'QR Ph') },
  ]
    .map((s) => ({
      label: s.label,
      color: s.color,
      count: s.orders.length,
      value: s.orders.reduce((sum, o) => sum + o.total_amount, 0),
    }))
    .filter((s) => s.value > 0);

  const donutTotal = providerSlicesRaw.reduce((s, x) => s + x.value, 0);
  const donutRadius = 56;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSlices = providerSlicesRaw.reduce<
    { label: 'Cash' | 'GCash' | 'Maya' | 'QR Ph'; color: string; count: number; value: number; pct: number; dashArray: string; dashOffset: number }[]
  >((acc, slice) => {
    const prevSum = acc.reduce((s, x) => s + x.value, 0);
    const pct = donutTotal > 0 ? (slice.value / donutTotal) * 100 : 0;
    const segLen = donutTotal > 0 ? (slice.value / donutTotal) * donutCircumference : 0;
    const offset = donutTotal > 0 ? -(prevSum / donutTotal) * donutCircumference : 0;
    acc.push({
      ...slice,
      pct: Math.round(pct),
      dashArray: `${segLen} ${donutCircumference}`,
      dashOffset: offset,
    });
    return acc;
  }, []);
  const activeDonut =
    hoveredDonutIdx !== null
      ? donutSlices[hoveredDonutIdx]
      : donutSlices.find((s) => s.label === anaProvider) || donutSlices[0] || null;

  function openAddProduct() {
    setEditingProduct(null);
    setPName('');
    setPPrice('');
    setPCat('Tops');
    setPBranch('BRN-001');
    setPReorder('5');
    setPStock('10');
    setPDesc('');
    setPColors('Cream, Espresso');
    setPGallery([]);
    setPImageErr('');
    setProductModalOpen(true);
  }

  function openEditProduct(p: Product) {
    setEditingProduct(p);
    setPName(p.name);
    setPPrice(String(p.price));
    setPCat(p.category);
    setPBranch(p.branch_id || 'BRN-001');
    setPReorder(String(p.reorder_level));
    setPDesc(p.description || '');
    const colorList = p.colors && p.colors.length > 0 ? p.colors : ['Cream', 'Espresso'];
    setPColors(colorList.join(', '));
    setPGallery(
      p.gallery && p.gallery.length > 0
        ? p.gallery
        : p.image_url
        ? [{ url: p.image_url, color: colorList[0] }]
        : []
    );
    setPImageErr('');
    setProductModalOpen(true);
  }

  async function handleProductImage(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setPImageErr('');
    const colorOpts = pColors.split(',').map((c) => c.trim()).filter(Boolean);
    try {
      const added: ProductImage[] = [];
      for (const file of files) {
        const dataUrl = await readImageFile(file);
        added.push({ url: dataUrl, color: colorOpts[0] || 'Default' });
      }
      setPGallery((prev) => [...prev, ...added]);
    } catch (error) {
      setPImageErr(error instanceof Error ? error.message : 'Invalid image.');
    }
    e.target.value = '';
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    const parsedColors = pColors.split(',').map((c) => c.trim()).filter(Boolean);
    if (editingProduct) {
      const res = await fetch(`/api/products/${editingProduct.product_id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pName,
          price: Number(pPrice),
          category: pCat,
          reorder_level: Number(pReorder),
          description: pDesc,
          colors: parsedColors,
          gallery: pGallery,
          image_url: pGallery[0]?.url || null,
        }),
      });
      if (res.ok) {
        setProductModalOpen(false);
        notify('Product updated');
      }
    } else {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: pName,
          price: Number(pPrice),
          category: pCat,
          branch_id: pBranch,
          reorder_level: Number(pReorder),
          initial_stock: Number(pStock),
          description: pDesc,
          colors: parsedColors,
          gallery: pGallery,
          image_url: pGallery[0]?.url || null,
          status: 'Active',
        }),
      });
      if (res.ok) {
        setProductModalOpen(false);
        notify('Product created');
      }
    }
  }

  async function toggleProductStatus(p: Product) {
    const nextStatus = p.status === 'Active' ? 'Inactive' : 'Active';
    const res = await fetch(`/api/products/${p.product_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setInactiveTarget(null);
      notify(`Product set to ${nextStatus}`);
    }
  }

  async function cancelOrder() {
    if (!cancelOrderTarget) return;
    const res = await fetch(`/api/orders/${cancelOrderTarget.order_id}/cancel`, { method: 'POST' });
    if (res.ok) {
      setCancelOrderTarget(null);
      notify('Order cancelled and stock released');
    }
  }

  async function submitInventoryAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustInvTarget) return;
    const res = await fetch('/api/inventory/adjust', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        branch_id: adjustInvTarget.branch_id,
        product_id: adjustInvTarget.product_id,
        quantity_delta: Number(adjustDelta),
        movement_type: 'ADJUSTMENT',
        notes: adjustNotes,
      }),
    });
    if (res.ok) {
      setAdjustInvTarget(null);
      setAdjustNotes('');
      notify('Stock updated');
    }
  }

  async function createPO(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/purchase-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        supplier_id: poSup,
        branch_id: poBranch,
        product_id: poProduct,
        quantity: Number(poQty),
        unit_cost: Number(poCost),
        status: poStatus,
      }),
    });
    if (res.ok) {
      setPoModalOpen(false);
      notify('Purchase order created');
    }
  }

  async function saveSupplier(e: React.FormEvent) {
    e.preventDefault();
    if (editingSupplier) {
      const res = await fetch('/api/suppliers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplier_id: editingSupplier.supplier_id,
          supplier_name: supName,
          contact_info: supContact,
        }),
      });
      if (res.ok) {
        setSupModalOpen(false);
        setEditingSupplier(null);
        setSupName('');
        setSupContact('');
        notify('Supplier updated');
      }
    } else {
      const res = await fetch('/api/suppliers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplier_name: supName, contact_info: supContact }),
      });
      if (res.ok) {
        setSupModalOpen(false);
        setSupName('');
        setSupContact('');
        notify('Supplier added');
      }
    }
  }

  async function advancePoStatus(po: PurchaseOrder, nextStatus: string) {
    const res = await fetch(`/api/purchase-orders/${po.po_id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) notify(`PO ${po.po_id} moved to ${nextStatus}`);
  }

  async function toggleSupplierStatus(s: Supplier) {
    const nextStatus = s.status === 'Active' ? 'Inactive' : 'Active';
    const res = await fetch('/api/suppliers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supplier_id: s.supplier_id, status: nextStatus }),
    });
    if (res.ok) notify(`Supplier set ${nextStatus}`);
  }

  async function saveUserAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!editUserTarget) return;
    const res = await fetch('/api/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: editUserTarget.user_id,
        role_id: uRole,
        branch_id: uBranch || null,
        status: uStatus,
      }),
    });
    if (res.ok) {
      setEditUserTarget(null);
      notify('User access updated');
    }
  }

  const orderYears = Array.from(new Set(orders.map((o) => String(new Date(o.created_at).getFullYear())))).sort((a, b) => Number(b) - Number(a));
  const filteredOrders = orders.filter((o) => {
    const matchStatus = orderStatusFilter === 'All' || o.status === orderStatusFilter;
    const matchChannel = orderChannelFilter === 'All' || o.channel === orderChannelFilter;
    const matchYear = orderYearFilter === 'All' || String(new Date(o.created_at).getFullYear()) === orderYearFilter;
    const matchDate = !orderDateFilter || new Date(o.created_at).toLocaleDateString('en-CA') === orderDateFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchSearch =
      !q ||
      o.order_id.toLowerCase().includes(q) ||
      o.branch_id.toLowerCase().includes(q) ||
      formatBranchName(o.branch_id, branches).toLowerCase().includes(q);
    return matchStatus && matchChannel && matchYear && matchDate && matchSearch;
  });

  const filteredProducts = products.filter((p) => {
    const matchCat = prodCatFilter === 'All' || p.category === prodCatFilter;
    const matchSt = prodStatusFilter === 'All' || p.status === prodStatusFilter;
    const matchQ =
      !prodSearch.trim() ||
      p.name.toLowerCase().includes(prodSearch.toLowerCase()) ||
      p.product_id.toLowerCase().includes(prodSearch.toLowerCase());
    return matchCat && matchSt && matchQ;
  });

  const filteredInventory = inventory.filter((inv) => {
    const prod = products.find((p) => p.product_id === inv.product_id);
    const isLow = inv.quantity <= inv.reorder_level;
    const matchBranch = invBranchFilter === 'All' || inv.branch_id === invBranchFilter;
    const matchAlert =
      invAlertFilter === 'All' ||
      (invAlertFilter === 'Low' && isLow) ||
      (invAlertFilter === 'Healthy' && !isLow);
    const matchQ =
      !invSearch.trim() ||
      inv.product_id.toLowerCase().includes(invSearch.toLowerCase()) ||
      (prod?.name || '').toLowerCase().includes(invSearch.toLowerCase());
    return matchBranch && matchAlert && matchQ;
  });

  const filteredPOs = purchaseOrders.filter((po) => {
    const matchSt = poStatusFilter === 'All' || po.status === poStatusFilter;
    const matchDate = !poDateFilter || new Date(po.created_at).toLocaleDateString('en-CA') === poDateFilter;
    const matchQ =
      !poSearch.trim() ||
      po.po_id.toLowerCase().includes(poSearch.toLowerCase()) ||
      po.supplier_id.toLowerCase().includes(poSearch.toLowerCase()) ||
      po.product_id.toLowerCase().includes(poSearch.toLowerCase());
    return matchSt && matchDate && matchQ;
  });

  const filteredSuppliers = suppliers.filter(
    (s) =>
      !supSearch.trim() ||
      s.supplier_name.toLowerCase().includes(supSearch.toLowerCase()) ||
      s.supplier_id.toLowerCase().includes(supSearch.toLowerCase())
  );

  const filteredUsers = users.filter((u) => {
    const matchRole = userRoleFilter === 'All' || u.role_id === userRoleFilter;
    const matchSt = userStatusFilter === 'All' || u.status === userStatusFilter;
    const matchQ =
      !userSearch.trim() ||
      u.full_name.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.user_id.toLowerCase().includes(userSearch.toLowerCase());
    return matchRole && matchSt && matchQ;
  });

  const filteredLogs = paymentLogs.filter((l) => {
    const matchSt = logStatusFilter === 'All' || l.status === logStatusFilter;
    const matchDate = !logDateFilter || new Date(l.created_at).toLocaleDateString('en-CA') === logDateFilter;
    const matchQ =
      !logSearch.trim() ||
      l.order_id.toLowerCase().includes(logSearch.toLowerCase()) ||
      l.payment_reference.toLowerCase().includes(logSearch.toLowerCase());
    return matchSt && matchDate && matchQ;
  });

  const badgeClass = (st: string) => {
    if (st === 'Completed' || st === 'Active' || st === 'Received') return 'b-ok';
    if (st === 'Pending') return 'b-warn';
    if (st === 'Cancelled' || st === 'Inactive') return 'b-bad';
    if (st === 'Approved' || st === 'Ordered') return 'b-info';
    return 'b-mute';
  };

  return (
    <PortalShell
      user={user}
      portalTitle="Org Manager"
      navItems={navItems}
      activeTab={tab}
      onTabChange={setTab}
      notifications={notifications}
    >
      {tab === 'dashboard' && (
        <>
          <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div className="page-head">
              <h1>Overview</h1>
              <p>Org-wide sales and analytics for Talisay Main &amp; Bacolod Branches</p>
            </div>
            <div className="btn-row">
              <select
                className="input"
                style={{ width: 200, height: 38 }}
                value={reportType}
                onChange={(e) => setReportType(e.target.value as 'orders' | 'inventory' | 'pos' | 'sales')}
                aria-label="Report type"
              >
                <option value="orders">Orders Report (CSV)</option>
                <option value="inventory">Inventory Report (CSV)</option>
                <option value="pos">Purchase Orders (CSV)</option>
                <option value="sales">Branch Sales Summary (CSV)</option>
              </select>
              <button className="btn btn-primary" onClick={handleDownloadReport}>
                Download report
              </button>
            </div>
          </div>
          {/* Uncrowded Overview Filter Bar */}
          <section className="card" style={{ padding: '14px 18px' }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', gap: 16 }}>
              <div className="btn-row" style={{ gap: 12 }}>
                <div className="seg" role="group" aria-label="Filter by branch">
                  {[
                    { id: 'All', label: 'All branches' },
                    ...branches.map((b) => ({
                      id: b.branch_id,
                      label: formatBranchName(b.branch_id, branches).replace(' Branch', ''),
                    })),
                  ].map((opt) => (
                    <button key={opt.id} type="button" className={anaBranch === opt.id ? 'on' : ''} onClick={() => setAnaBranch(opt.id)}>
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Filter by date range">
                  {[
                    { id: 'all', label: 'All 3Y' },
                    { id: '2026', label: '2026' },
                    { id: '2025', label: '2025' },
                    { id: '2024', label: '2024' },
                    { id: '30d', label: '30D' },
                    { id: '7d', label: '7D' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={anaRange === r.id ? 'on' : ''}
                      onClick={() => {
                        setAnaRange(r.id as 'all' | '2026' | '2025' | '2024' | '30d' | '7d');
                        setPinnedPointIdx(null);
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                {anaChannel !== 'All' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAnaChannel('All')}>
                    Channel: {anaChannel} ✕
                  </button>
                )}
                {anaPayment !== 'All' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAnaPayment('All')}>
                    Pay: {anaPayment} ✕
                  </button>
                )}
                {anaProvider !== 'All' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAnaProvider('All')}>
                    Provider: {anaProvider} ✕
                  </button>
                )}
                {hasActiveAnaFilters && (
                  <button className="btn btn-ghost btn-sm" onClick={resetAnaFilters}>
                    Reset
                  </button>
                )}
              </div>
              <span className="sub">
                {formatNumber(analyticsOrders.length)} orders · {formatNumber(anaCompleted.length)} completed · {cancelRate}% cancel rate
              </span>
            </div>
          </section>

          <section className="grid-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
            <div className="card stat hero">
              <div className="sub">Total revenue (Completed)</div>
              <div className="val">{formatCurrency(totalRevenue)}</div>
              <span className="delta">
                {formatNumber(anaCompleted.length)} completed orders
                {yoyComparison && (
                  <span style={{ marginLeft: 8, fontWeight: 800 }}>
                    · {yoyComparison.pct >= 0 ? '+' : ''}{yoyComparison.pct.toFixed(1)}% {yoyComparison.label}
                  </span>
                )}
              </span>
            </div>
            <div className="card stat">
              <div className="sub">Filtered orders</div>
              <div className="val">{formatNumber(analyticsOrders.length)}</div>
              <span className="delta" style={{ color: 'var(--muted)' }}>
                {formatNumber(anaPending)} pending · {formatNumber(anaCancelled)} cancelled
              </span>
            </div>
            <div className="card stat">
              <div className="sub">Avg. order value</div>
              <div className="val">{formatCurrency(avgOrderValue)}</div>
              <span className="delta">Completed orders</span>
            </div>
            <div className="card stat">
              <div className="sub">Low-stock alerts</div>
              <div className="val">{formatNumber(anaLowStock.length)}</div>
              <span className="delta" style={{ color: 'var(--warn)' }}>
                {anaLowStock.length > 0 ? 'Needs restock' : 'All healthy'}
              </span>
            </div>
          </section>

          <section className="card">
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3>{trendMetric === 'revenue' ? 'Revenue trend' : 'Order volume trend'} ({trendMode === 'quarterly' ? 'Quarterly' : trendMode === 'monthly' ? 'Monthly' : '7 Days'})</h3>
                <p className="sub">Hover to preview · Click any point to pin exact figures &amp; period delta</p>
              </div>
              <div className="btn-row" style={{ gap: 8 }}>
                <div className="seg" role="group" aria-label="Chart metric">
                  <button type="button" className={trendMetric === 'revenue' ? 'on' : ''} onClick={() => setTrendMetric('revenue')}>
                    Revenue (₱)
                  </button>
                  <button type="button" className={trendMetric === 'orders' ? 'on' : ''} onClick={() => setTrendMetric('orders')}>
                    Orders (#)
                  </button>
                </div>
                <div className="seg" role="group" aria-label="Trend granularity">
                  <button
                    type="button"
                    className={trendMode === 'quarterly' ? 'on' : ''}
                    onClick={() => { setTrendMode('quarterly'); setHoveredPointIdx(null); setPinnedPointIdx(null); }}
                  >
                    Quarterly
                  </button>
                  <button
                    type="button"
                    className={trendMode === 'monthly' ? 'on' : ''}
                    onClick={() => { setTrendMode('monthly'); setHoveredPointIdx(null); setPinnedPointIdx(null); }}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    className={trendMode === 'daily' ? 'on' : ''}
                    onClick={() => { setTrendMode('daily'); setHoveredPointIdx(null); setPinnedPointIdx(null); }}
                  >
                    7 Days
                  </button>
                </div>
              </div>
            </div>

            <div className="chart-stage" onMouseLeave={() => setHoveredPointIdx(null)}>
              {effectivePointIdx !== null && svgCoords[effectivePointIdx] && (() => {
                const pt = svgCoords[effectivePointIdx];
                const prev = effectivePointIdx > 0 ? svgCoords[effectivePointIdx - 1] : null;
                const prevMetric = prev ? prev.metricVal : 0;
                const deltaPct = prev && prevMetric > 0 ? Math.round(((pt.metricVal - prevMetric) / prevMetric) * 100) : null;
                const ptAov = pt.orders > 0 ? pt.value / pt.orders : 0;
                return (
                  <div
                    className="chart-tip"
                    style={{
                      left: `${Math.min(86, Math.max(14, (pt.x / 900) * 100))}%`,
                      top: `${Math.max(16, (pt.y / 215) * 100 - 4)}%`,
                    }}
                  >
                    <div style={{ fontWeight: 800, marginBottom: 2 }}>
                      {pt.label} · {formatCurrency(pt.value)}
                    </div>
                    <div style={{ color: 'var(--muted)' }}>
                      {formatNumber(pt.orders)} orders · AOV {formatCurrency(ptAov)}
                      {deltaPct !== null && (
                        <span style={{ marginLeft: 6, color: deltaPct >= 0 ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 }}>
                          {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              <svg viewBox="0 0 900 215" style={{ width: '100%', height: 245, marginTop: 12 }}>
                <defs>
                  <linearGradient id="celesteLineFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {[
                  { y: 35, ratio: 1 },
                  { y: 70, ratio: 0.75 },
                  { y: 105, ratio: 0.5 },
                  { y: 140, ratio: 0.25 },
                  { y: 175, ratio: 0 },
                ].map(({ y, ratio }) => {
                  const tickVal = maxTrend * ratio;
                  const tickText = trendMetric === 'revenue' ? formatCompactCurrency(tickVal) : formatNumber(Math.round(tickVal));
                  return (
                    <g key={y}>
                      <line x1="60" y1={y} x2="868" y2={y} stroke="var(--line)" strokeDasharray="3 3" />
                      <text x="54" y={y + 4} textAnchor="end" fill="var(--muted)" fontSize="10.5">
                        {tickText}
                      </text>
                    </g>
                  );
                })}
                {activePoint && (
                  <line x1={activePoint.x} y1="24" x2={activePoint.x} y2="180" stroke="var(--accent)" strokeOpacity="0.4" strokeDasharray="4 3" />
                )}
                <polygon points={areaPts} fill="url(#celesteLineFill)" />
                <polyline fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={polylinePts} />
                {svgCoords.map((pt, i) => {
                  const isActive = effectivePointIdx === i || (effectivePointIdx === null && i === svgCoords.length - 1);
                  const isPinned = pinnedPointIdx === i;
                  return (
                    <g
                      key={pt.label}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredPointIdx(i)}
                      onClick={() => setPinnedPointIdx(pinnedPointIdx === i ? null : i)}
                    >
                      <circle cx={pt.x} cy={pt.y} r="16" fill="transparent" />
                      {isPinned && (
                        <circle cx={pt.x} cy={pt.y} r="11" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeOpacity="0.55" />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 7.5 : 5}
                        fill="var(--accent)"
                        stroke="var(--panel)"
                        strokeWidth="2"
                      />
                      <text x={pt.x} y="202" textAnchor="middle" fill={isActive ? 'var(--text)' : 'var(--muted)'} fontWeight={isActive ? 700 : 400} fontSize="11.5">
                        {pt.shortLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {activePoint && (
              <div className="highlight-strip">
                <span>
                  {pinnedPointIdx !== null ? 'Pinned' : 'Selected'}: <b>{activePoint.label}</b>
                </span>
                <span>Revenue: <b>{formatCurrency(activePoint.value)}</b></span>
                <span>Orders: <b>{formatNumber(activePoint.orders)}</b></span>
                <span>AOV: <b>{formatCurrency(activePoint.orders > 0 ? activePoint.value / activePoint.orders : 0)}</b></span>
                {pinnedPointIdx !== null && (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', padding: '2px 8px' }} onClick={() => setPinnedPointIdx(null)}>
                    Unpin
                  </button>
                )}
              </div>
            )}
          </section>

          <section className="grid-2">
            <div className="card">
              <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div>
                  <h3>Branch performance</h3>
                  <p className="sub">Click a branch row to filter</p>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab('analytics')}>
                  Deep analytics →
                </button>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Branch</th><th>Orders</th><th>Revenue</th></tr>
                  </thead>
                  <tbody>
                    {branches.map((b) => {
                      const brOrders = anaCompleted.filter((o) => o.branch_id === b.branch_id);
                      const brRev = brOrders.reduce((s, o) => s + o.total_amount, 0);
                      return (
                        <tr
                          key={b.branch_id}
                          style={{ cursor: 'pointer', background: anaBranch === b.branch_id ? 'var(--accent-soft)' : undefined }}
                          onClick={() => setAnaBranch(anaBranch === b.branch_id ? 'All' : b.branch_id)}
                        >
                          <td>{formatBranchName(b.branch_id, branches)}</td>
                          <td>{formatNumber(brOrders.length)}</td>
                          <td>{formatCurrency(brRev)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card">
              <h3>Fulfillment &amp; inventory health</h3>
              <p className="sub mb">Online order pipeline &amp; stock commitment</p>
              <div className="grid-2" style={{ gap: 10, marginBottom: 14 }}>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--panel-2)', border: '1px solid var(--line)' }}>
                  <div className="sub">Units on hand</div>
                  <div style={{ fontSize: 20, fontWeight: 800 }}>{formatNumber(totalOnHand)}</div>
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--panel-2)', border: '1px solid var(--line)' }}>
                  <div className="sub">Reserved (Pending E-wallet)</div>
                  <div style={{ fontSize: 20, fontWeight: 800 }}>{formatNumber(totalReserved)}</div>
                </div>
              </div>
              <div className="highlight-strip" style={{ marginTop: 0 }}>
                <span>Placed: <b>{formatNumber(fulfillmentCounts.Placed)}</b></span>
                <span>Confirmed: <b>{formatNumber(fulfillmentCounts.Confirmed)}</b></span>
                <span>Packed: <b>{formatNumber(fulfillmentCounts.Packed)}</b></span>
                <span>Delivered: <b>{formatNumber(fulfillmentCounts.Delivered)}</b></span>
              </div>
            </div>
          </section>
        </>
      )}

      {tab === 'analytics' && (
        <>
          <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div className="page-head">
              <h1>Analytics &amp; reports</h1>
              <p>Interactive 3-year sales exploration, customizable widgets, and cross-filtered charts</p>
            </div>
            <div className="btn-row" style={{ position: 'relative' }}>
              <div ref={customizeRef} style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ height: 38 }}
                  onClick={() => setCustomizeOpen((v) => !v)}
                  aria-expanded={customizeOpen}
                >
                  Customize ({visibleWidgetCount}/6) ▾
                </button>
                {customizeOpen && (
                  <div
                    className="card"
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 'calc(100% + 8px)',
                      width: 300,
                      padding: 16,
                      zIndex: 40,
                      boxShadow: '0 18px 40px rgba(0,0,0,0.22)',
                      display: 'grid',
                      gap: 12,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 13 }}>Display widgets</strong>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '2px 8px' }}
                        onClick={() => applyAnaPreset('all')}
                      >
                        Reset all
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'executive', label: 'Executive' },
                          { id: 'sales', label: 'Sales' },
                          { id: 'operations', label: 'Operations' },
                        ] as const
                      ).map((pr) => (
                        <button
                          key={pr.id}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: 11, padding: '4px 9px' }}
                          onClick={() => applyAnaPreset(pr.id)}
                        >
                          {pr.label}
                        </button>
                      ))}
                    </div>
                    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 10, display: 'grid', gap: 8 }}>
                      {(
                        [
                          { key: 'kpis', label: 'KPI Summary Cards' },
                          { key: 'trend', label: 'Revenue & Orders Trend' },
                          { key: 'payment', label: 'Payment & E-wallet Mix' },
                          { key: 'breakdown', label: 'Sales Breakdown (Online vs POS)' },
                          { key: 'topProducts', label: 'Top Selling Products' },
                          { key: 'lowStock', label: 'Low-Stock & Reorder Risk' },
                        ] as const
                      ).map((w) => (
                        <label
                          key={w.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            fontSize: 13,
                            cursor: 'pointer',
                            padding: '4px 6px',
                            borderRadius: 6,
                            background: anaWidgets[w.key] ? 'var(--panel-2)' : 'transparent',
                          }}
                        >
                          <span>{w.label}</span>
                          <input
                            type="checkbox"
                            checked={anaWidgets[w.key]}
                            onChange={() => toggleAnaWidget(w.key)}
                            style={{ accentColor: 'var(--accent)', width: 15, height: 15, cursor: 'pointer' }}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <select
                className="input"
                style={{ width: 200, height: 38 }}
                value={reportType}
                onChange={(e) => setReportType(e.target.value as 'orders' | 'inventory' | 'pos' | 'sales')}
                aria-label="Report type"
              >
                <option value="orders">Orders Report (CSV)</option>
                <option value="inventory">Inventory Report (CSV)</option>
                <option value="pos">Purchase Orders (CSV)</option>
                <option value="sales">Branch Sales Summary (CSV)</option>
              </select>
              <button className="btn btn-primary" onClick={handleDownloadReport}>
                Download report
              </button>
            </div>
          </div>

          <section className="card" style={{ padding: '14px 18px' }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', gap: 12 }}>
              <div className="btn-row" style={{ gap: 10 }}>
                <div className="seg" role="group" aria-label="Filter by branch">
                  {[
                    { id: 'All', label: 'All branches' },
                    ...branches.map((b) => ({
                      id: b.branch_id,
                      label: formatBranchName(b.branch_id, branches).replace(' Branch', ''),
                    })),
                  ].map((opt) => (
                    <button key={opt.id} type="button" className={anaBranch === opt.id ? 'on' : ''} onClick={() => setAnaBranch(opt.id)}>
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Filter by channel">
                  {['All', 'Online', 'POS'].map((ch) => (
                    <button key={ch} type="button" className={anaChannel === ch ? 'on' : ''} onClick={() => setAnaChannel(ch)}>
                      {ch === 'All' ? 'All channels' : ch}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Filter by payment">
                  {['All', 'Cash', 'E-wallet'].map((pm) => (
                    <button key={pm} type="button" className={anaPayment === pm ? 'on' : ''} onClick={() => setAnaPayment(pm)}>
                      {pm === 'All' ? 'All pay' : pm}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Filter by date range">
                  {[
                    { id: 'all', label: 'All 3Y' },
                    { id: '2026', label: '2026' },
                    { id: '2025', label: '2025' },
                    { id: '2024', label: '2024' },
                    { id: '30d', label: '30D' },
                    { id: '7d', label: '7D' },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={anaRange === r.id ? 'on' : ''}
                      onClick={() => {
                        setAnaRange(r.id as 'all' | '2026' | '2025' | '2024' | '30d' | '7d');
                        setPinnedPointIdx(null);
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                {anaProvider !== 'All' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAnaProvider('All')}>
                    Provider: {anaProvider} ✕
                  </button>
                )}
                {anaCategory !== 'All' && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAnaCategory('All')}>
                    Category: {anaCategory} ✕
                  </button>
                )}
                {hasActiveAnaFilters && (
                  <button className="btn btn-ghost btn-sm" onClick={resetAnaFilters}>
                    Reset all
                  </button>
                )}
              </div>
              <span className="sub">
                {formatNumber(analyticsOrders.length)} orders · {formatNumber(anaCompleted.length)} completed
              </span>
            </div>
          </section>

          {visibleWidgetCount === 0 && (
            <section className="card" style={{ textAlign: 'center', padding: '40px 24px' }}>
              <h3 style={{ marginBottom: 6 }}>No analytics widgets selected</h3>
              <p className="sub mb">Use Customize above or restore the default layout to view your charts.</p>
              <button type="button" className="btn btn-primary" onClick={() => applyAnaPreset('all')}>
                Restore all widgets
              </button>
            </section>
          )}

          {anaWidgets.kpis && (
            <section className="grid-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
              <div className="card stat hero">
                <div className="sub">Net revenue (Completed)</div>
                <div className="val">{formatCurrency(totalRevenue)}</div>
                <span className="delta">
                  {formatNumber(anaCompleted.length)} completed orders
                  {yoyComparison && (
                    <span style={{ marginLeft: 8, fontWeight: 800 }}>
                      · {yoyComparison.pct >= 0 ? '+' : ''}{yoyComparison.pct.toFixed(1)}% {yoyComparison.label}
                    </span>
                  )}
                </span>
              </div>
              <div className="card stat">
                <div className="sub">Channel split</div>
                <div className="val">{formatNumber(onlineCount)} / {formatNumber(posCount)}</div>
                <span className="delta" style={{ color: 'var(--muted)' }}>
                  Online ({Math.round((onlineCount / channelSum) * 100)}%) · POS ({Math.round((posCount / channelSum) * 100)}%)
                </span>
              </div>
              <div className="card stat">
                <div className="sub">Avg. order value</div>
                <div className="val">{formatCurrency(avgOrderValue)}</div>
                <span className="delta">Per completed order</span>
              </div>
              <div className="card stat">
                <div className="sub">Cancellation rate</div>
                <div className="val">{cancelRate}%</div>
                <span className="delta" style={{ color: cancelRate > 20 ? 'var(--bad)' : 'var(--muted)' }}>
                  {formatNumber(anaCancelled)} cancelled orders
                </span>
              </div>
            </section>
          )}

          {anaWidgets.trend && (
            <section className="card">
              <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div>
                  <h3>{trendMetric === 'revenue' ? 'Revenue trend' : 'Order volume trend'} ({trendMode === 'quarterly' ? 'Quarterly' : trendMode === 'monthly' ? 'Monthly' : '7 Days'})</h3>
                  <p className="sub">Hover to preview · Click any point to pin exact figures &amp; period delta</p>
                </div>
                <div className="btn-row" style={{ gap: 8 }}>
                  <div className="seg" role="group" aria-label="Chart metric">
                    <button type="button" className={trendMetric === 'revenue' ? 'on' : ''} onClick={() => setTrendMetric('revenue')}>
                      Revenue (₱)
                    </button>
                    <button type="button" className={trendMetric === 'orders' ? 'on' : ''} onClick={() => setTrendMetric('orders')}>
                      Orders (#)
                    </button>
                  </div>
                  <div className="seg" role="group" aria-label="Trend granularity">
                    <button
                      type="button"
                      className={trendMode === 'quarterly' ? 'on' : ''}
                      onClick={() => { setTrendMode('quarterly'); setHoveredPointIdx(null); setPinnedPointIdx(null); }}
                    >
                      Quarterly
                    </button>
                    <button
                      type="button"
                      className={trendMode === 'monthly' ? 'on' : ''}
                      onClick={() => { setTrendMode('monthly'); setHoveredPointIdx(null); setPinnedPointIdx(null); }}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      className={trendMode === 'daily' ? 'on' : ''}
                      onClick={() => { setTrendMode('daily'); setHoveredPointIdx(null); setPinnedPointIdx(null); }}
                    >
                      7 Days
                    </button>
                  </div>
                </div>
              </div>

              <div className="chart-stage" onMouseLeave={() => setHoveredPointIdx(null)}>
                {effectivePointIdx !== null && svgCoords[effectivePointIdx] && (() => {
                  const pt = svgCoords[effectivePointIdx];
                  const prev = effectivePointIdx > 0 ? svgCoords[effectivePointIdx - 1] : null;
                  const prevMetric = prev ? prev.metricVal : 0;
                  const deltaPct = prev && prevMetric > 0 ? Math.round(((pt.metricVal - prevMetric) / prevMetric) * 100) : null;
                  const ptAov = pt.orders > 0 ? pt.value / pt.orders : 0;
                  return (
                    <div
                      className="chart-tip"
                      style={{
                        left: `${Math.min(86, Math.max(14, (pt.x / 900) * 100))}%`,
                        top: `${Math.max(16, (pt.y / 215) * 100 - 4)}%`,
                      }}
                    >
                      <div style={{ fontWeight: 800, marginBottom: 2 }}>
                        {pt.label} · {formatCurrency(pt.value)}
                      </div>
                      <div style={{ color: 'var(--muted)' }}>
                        {formatNumber(pt.orders)} orders · AOV {formatCurrency(ptAov)}
                        {deltaPct !== null && (
                          <span style={{ marginLeft: 6, color: deltaPct >= 0 ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 }}>
                            {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <svg viewBox="0 0 900 215" style={{ width: '100%', height: 245, marginTop: 12 }}>
                  <defs>
                    <linearGradient id="celesteLineFillAna" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[
                    { y: 35, ratio: 1 },
                    { y: 70, ratio: 0.75 },
                    { y: 105, ratio: 0.5 },
                    { y: 140, ratio: 0.25 },
                    { y: 175, ratio: 0 },
                  ].map(({ y, ratio }) => {
                    const tickVal = maxTrend * ratio;
                    const tickText = trendMetric === 'revenue' ? formatCompactCurrency(tickVal) : formatNumber(Math.round(tickVal));
                    return (
                      <g key={y}>
                        <line x1="60" y1={y} x2="868" y2={y} stroke="var(--line)" strokeDasharray="3 3" />
                        <text x="54" y={y + 4} textAnchor="end" fill="var(--muted)" fontSize="10.5">
                          {tickText}
                        </text>
                      </g>
                    );
                  })}
                  {activePoint && (
                    <line x1={activePoint.x} y1="24" x2={activePoint.x} y2="180" stroke="var(--accent)" strokeOpacity="0.4" strokeDasharray="4 3" />
                  )}
                  <polygon points={areaPts} fill="url(#celesteLineFillAna)" />
                  <polyline fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" points={polylinePts} />
                  {svgCoords.map((pt, i) => {
                    const isActive = effectivePointIdx === i || (effectivePointIdx === null && i === svgCoords.length - 1);
                    const isPinned = pinnedPointIdx === i;
                    return (
                      <g
                        key={pt.label}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoveredPointIdx(i)}
                        onClick={() => setPinnedPointIdx(pinnedPointIdx === i ? null : i)}
                      >
                        <circle cx={pt.x} cy={pt.y} r="16" fill="transparent" />
                        {isPinned && (
                          <circle cx={pt.x} cy={pt.y} r="11" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeOpacity="0.55" />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isActive ? 7.5 : 5}
                          fill="var(--accent)"
                          stroke="var(--panel)"
                          strokeWidth="2"
                        />
                        <text x={pt.x} y="202" textAnchor="middle" fill={isActive ? 'var(--text)' : 'var(--muted)'} fontWeight={isActive ? 700 : 400} fontSize="11.5">
                          {pt.shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {activePoint && (
                <div className="highlight-strip">
                  <span>
                    {pinnedPointIdx !== null ? 'Pinned' : 'Selected'}: <b>{activePoint.label}</b>
                  </span>
                  <span>Revenue: <b>{formatCurrency(activePoint.value)}</b></span>
                  <span>Orders: <b>{formatNumber(activePoint.orders)}</b></span>
                  <span>AOV: <b>{formatCurrency(activePoint.orders > 0 ? activePoint.value / activePoint.orders : 0)}</b></span>
                  {pinnedPointIdx !== null && (
                    <button type="button" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', padding: '2px 8px' }} onClick={() => setPinnedPointIdx(null)}>
                      Unpin
                    </button>
                  )}
                </div>
              )}
            </section>
          )}

          {(anaWidgets.payment || anaWidgets.breakdown) && (
            <section
              className="grid-2"
              style={{
                gridTemplateColumns: anaWidgets.payment && anaWidgets.breakdown ? '1fr 1.35fr' : '1fr',
                alignItems: 'stretch',
              }}
            >
              {/* Donut Chart: Payment & E-wallet Provider Mix */}
              {anaWidgets.payment && (
                <div className="card">
                  <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <h3>Payment &amp; E-wallet mix</h3>
                      <p className="sub mb">Click any slice or row to cross-filter analytics</p>
                    </div>
                    {anaProvider !== 'All' && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAnaProvider('All')}>
                        Clear
                      </button>
                    )}
                  </div>
                  {donutSlices.length === 0 ? (
                    <p className="sub">No completed payments match the active filters.</p>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
                      <div className="chart-stage" style={{ width: 156, height: 156, flexShrink: 0 }} onMouseLeave={() => setHoveredDonutIdx(null)}>
                        <svg viewBox="0 0 140 140" style={{ width: 156, height: 156, transform: 'rotate(-90deg)' }}>
                          {donutSlices.map((sl, i) => {
                            const isSelected = anaProvider === sl.label;
                            const isDimmed = anaProvider !== 'All' && !isSelected;
                            return (
                              <circle
                                key={sl.label}
                                cx="70"
                                cy="70"
                                r={donutRadius}
                                fill="transparent"
                                stroke={sl.color}
                                strokeOpacity={isDimmed ? 0.3 : 1}
                                strokeWidth={hoveredDonutIdx === i || isSelected ? 22 : 18}
                                strokeDasharray={sl.dashArray}
                                strokeDashoffset={sl.dashOffset}
                                style={{ cursor: 'pointer', transition: 'stroke-width 0.15s, stroke-opacity 0.15s' }}
                                onMouseEnter={() => setHoveredDonutIdx(i)}
                                onClick={() => setAnaProvider(anaProvider === sl.label ? 'All' : sl.label)}
                              />
                            );
                          })}
                        </svg>
                        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}>
                          <div>
                            <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 700 }}>{activeDonut?.label}</div>
                            <div style={{ fontSize: 16, fontWeight: 800 }}>{activeDonut?.pct}%</div>
                          </div>
                        </div>
                      </div>
                      <div style={{ flex: 1, minWidth: 180, display: 'grid', gap: 8 }}>
                        {donutSlices.map((sl, i) => {
                          const isSelected = anaProvider === sl.label;
                          return (
                            <div
                              key={sl.label}
                              onMouseEnter={() => setHoveredDonutIdx(i)}
                              onClick={() => setAnaProvider(isSelected ? 'All' : sl.label)}
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                fontSize: 13,
                                padding: '6px 8px',
                                borderRadius: 6,
                                cursor: 'pointer',
                                border: isSelected ? '1px solid var(--accent)' : '1px solid transparent',
                                background: isSelected ? 'var(--accent-soft)' : hoveredDonutIdx === i ? 'var(--panel-2)' : 'transparent',
                              }}
                            >
                              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <i style={{ width: 10, height: 10, borderRadius: '50%', background: sl.color, display: 'inline-block' }} />
                                {sl.label} ({formatNumber(sl.count)})
                              </span>
                              <b>{formatCurrency(sl.value)}</b>
                            </div>
                          );
                        })}
                        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted)' }}>
                          <span>Online: <b>{formatNumber(onlineCount)}</b> ({Math.round((onlineCount / channelSum) * 100)}%)</span>
                          <span>POS: <b>{formatNumber(posCount)}</b> ({Math.round((posCount / channelSum) * 100)}%)</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Stacked Horizontal Ranked Breakdown: Online vs POS by Category / Year / Branch */}
              {anaWidgets.breakdown && (
                <div className="card">
                  <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                    <div>
                      <h3>
                        {barMode === 'category' ? 'Sales by category' : barMode === 'year' ? 'Sales by year (3Y)' : 'Sales by branch'}
                      </h3>
                      <p className="sub">
                        {barMode === 'category'
                          ? 'Click a row to filter Top SKUs · Stacked Online vs POS'
                          : barMode === 'year'
                          ? 'Click a year to slice all charts · Stacked Online vs POS'
                          : 'Click a branch to filter · Stacked Online vs POS'}
                      </p>
                    </div>
                    <div className="seg" role="group" aria-label="Sales breakdown mode">
                      <button
                        type="button"
                        className={barMode === 'category' ? 'on' : ''}
                        onClick={() => { setBarMode('category'); setActiveBarIdx(null); }}
                      >
                        Category
                      </button>
                      <button
                        type="button"
                        className={barMode === 'year' ? 'on' : ''}
                        onClick={() => { setBarMode('year'); setActiveBarIdx(null); }}
                      >
                        Yearly
                      </button>
                      <button
                        type="button"
                        className={barMode === 'branch' ? 'on' : ''}
                        onClick={() => { setBarMode('branch'); setActiveBarIdx(null); }}
                      >
                        Branch
                      </button>
                    </div>
                  </div>

                  {/* Channel Legend */}
                  <div style={{ display: 'flex', gap: 16, fontSize: 11.5, color: 'var(--muted)', margin: '10px 0 12px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--accent)', display: 'inline-block' }} />
                      Online
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i style={{ width: 10, height: 10, borderRadius: 3, background: '#7c5338', display: 'inline-block' }} />
                      In-Store POS
                    </span>
                  </div>

                  {barData.length === 0 ? (
                    <p className="sub" style={{ marginTop: 24 }}>No completed sales match the current filters.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: 10 }} onMouseLeave={() => setActiveBarIdx(null)}>
                      {barData.map((b, i) => {
                        const totalWidthPct = Math.max(4, (b.value / maxBar) * 100);
                        const onlineShareOfRow = b.value > 0 ? (b.onlineValue / b.value) * 100 : 0;
                        const posShareOfRow = b.value > 0 ? (b.posValue / b.value) * 100 : 0;
                        const shareOfTotal = barTotalValue > 0 ? Math.round((b.value / barTotalValue) * 100) : 0;
                        const isHovered = activeBarIdx === i;
                        const isDimmed = activeBarIdx !== null && !isHovered && !b.isSelected;
                        return (
                          <div
                            key={b.key}
                            role="button"
                            tabIndex={0}
                            onMouseEnter={() => setActiveBarIdx(i)}
                            onClick={() => {
                              if (barMode === 'category') {
                                setAnaCategory(anaCategory === b.key ? 'All' : b.key);
                              } else if (barMode === 'year') {
                                setAnaRange(anaRange === b.key ? 'all' : (b.key as '2024' | '2025' | '2026'));
                              } else {
                                setAnaBranch(anaBranch === b.key ? 'All' : b.key);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                if (barMode === 'category') {
                                  setAnaCategory(anaCategory === b.key ? 'All' : b.key);
                                } else if (barMode === 'year') {
                                  setAnaRange(anaRange === b.key ? 'all' : (b.key as '2024' | '2025' | '2026'));
                                } else {
                                  setAnaBranch(anaBranch === b.key ? 'All' : b.key);
                                }
                              }
                            }}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 10,
                              cursor: 'pointer',
                              border: b.isSelected ? '1px solid var(--accent)' : '1px solid transparent',
                              background: b.isSelected ? 'var(--accent-soft)' : isHovered ? 'var(--panel-2)' : 'transparent',
                              opacity: isDimmed ? 0.55 : 1,
                              transition: 'background 0.15s, opacity 0.15s, border-color 0.15s',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 6 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <span
                                  style={{
                                    width: 20,
                                    height: 20,
                                    borderRadius: 6,
                                    display: 'grid',
                                    placeItems: 'center',
                                    fontSize: 11,
                                    fontWeight: 700,
                                    background: b.isSelected ? 'var(--accent)' : 'var(--panel-2)',
                                    color: b.isSelected ? '#fff' : 'var(--muted)',
                                    flexShrink: 0,
                                  }}
                                >
                                  {i + 1}
                                </span>
                                <span style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {b.label}
                                </span>
                                <span className="sub" style={{ fontSize: 11.5 }}>{b.meta}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexShrink: 0 }}>
                                <b style={{ fontSize: 13.5 }}>{formatCurrency(b.value)}</b>
                                <span
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 700,
                                    padding: '1px 6px',
                                    borderRadius: 99,
                                    background: 'var(--panel-2)',
                                    color: 'var(--muted)',
                                  }}
                                >
                                  {shareOfTotal}%
                                </span>
                              </div>
                            </div>
                            <div
                              style={{
                                width: '100%',
                                height: 10,
                                borderRadius: 99,
                                background: 'var(--panel-2)',
                                overflow: 'hidden',
                              }}
                            >
                              <div
                                style={{
                                  width: `${totalWidthPct}%`,
                                  height: '100%',
                                  display: 'flex',
                                  borderRadius: 99,
                                  overflow: 'hidden',
                                  transition: 'width 0.35s cubic-bezier(.22,1,.36,1)',
                                }}
                              >
                                <div
                                  style={{
                                    width: `${onlineShareOfRow}%`,
                                    background: 'linear-gradient(90deg, var(--accent), #d6854d)',
                                  }}
                                  title={`Online: ${formatCurrency(b.onlineValue)}`}
                                />
                                <div
                                  style={{
                                    width: `${posShareOfRow}%`,
                                    background: '#7c5338',
                                  }}
                                  title={`In-Store POS: ${formatCurrency(b.posValue)}`}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {(() => {
                        const sel =
                          activeBarIdx !== null
                            ? barData[activeBarIdx]
                            : barData.find((b) => b.isSelected) || barData[0];
                        if (!sel) return null;
                        const share = barTotalValue > 0 ? Math.round((sel.value / barTotalValue) * 100) : 0;
                        return (
                          <div className="highlight-strip" style={{ marginTop: 4 }}>
                            <span><b>{sel.label}</b> ({share}%)</span>
                            <span>Online: <b>{formatCurrency(sel.onlineValue)}</b></span>
                            <span>POS: <b>{formatCurrency(sel.posValue)}</b></span>
                            <span>Total: <b>{formatCurrency(sel.value)}</b></span>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {(anaWidgets.topProducts || anaWidgets.lowStock) && (
            <section
              className="grid-2"
              style={{
                gridTemplateColumns: anaWidgets.topProducts && anaWidgets.lowStock ? undefined : '1fr',
              }}
            >
              {anaWidgets.topProducts && (
                <div className="card">
                  <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                    <div>
                      <h3>
                        Top selling products{anaCategory !== 'All' ? ` · ${anaCategory}` : ''}
                      </h3>
                      <p className="sub">Best-performing SKUs with remaining stock</p>
                    </div>
                    <div className="btn-row" style={{ gap: 6 }}>
                      <div className="seg" role="group" aria-label="Sort top products">
                        <button type="button" className={topSortBy === 'revenue' ? 'on' : ''} onClick={() => setTopSortBy('revenue')}>
                          Revenue
                        </button>
                        <button type="button" className={topSortBy === 'units' ? 'on' : ''} onClick={() => setTopSortBy('units')}>
                          Units
                        </button>
                      </div>
                      <div className="seg" role="group" aria-label="Top product count">
                        <button type="button" className={topLimit === 5 ? 'on' : ''} onClick={() => setTopLimit(5)}>
                          Top 5
                        </button>
                        <button type="button" className={topLimit === 10 ? 'on' : ''} onClick={() => setTopLimit(10)}>
                          Top 10
                        </button>
                      </div>
                    </div>
                  </div>
                  {topProducts.length === 0 ? (
                    <p className="sub">No completed product sales in this filter.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: 12 }}>
                      {topProducts.map((tp) => {
                        const stockLeft = inventory
                          .filter((i) => i.product_id === tp.productId && (anaBranch === 'All' || i.branch_id === anaBranch))
                          .reduce((s, i) => s + i.quantity, 0);
                        const pctWidth = Math.round(((topSortBy === 'revenue' ? tp.revenue : tp.units) / maxTopProdMetric) * 100);
                        return (
                          <div key={tp.productId}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                              <span>
                                <b>{tp.name}</b>{' '}
                                <span className="sub">
                                  ({formatNumber(tp.units)} sold · {formatNumber(stockLeft)} left)
                                </span>
                              </span>
                              <b>{formatCurrency(tp.revenue)}</b>
                            </div>
                            <div className="mix-track">
                              <div className="mix-fill" style={{ width: `${pctWidth}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {anaWidgets.lowStock && (
                <div className="card">
                  <h3>Low-stock &amp; reorder risk</h3>
                  <p className="sub mb">Items at or below reorder threshold</p>
                  {anaLowStock.length === 0 ? (
                    <p className="sub">All inventory items are above reorder levels.</p>
                  ) : (
                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr><th>Branch</th><th>Product</th><th>Stock / Reorder</th><th></th></tr>
                        </thead>
                        <tbody>
                          {anaLowStock.map((inv) => {
                            const prod = products.find((p) => p.product_id === inv.product_id);
                            return (
                              <tr key={inv.inventory_id}>
                                <td>{formatBranchName(inv.branch_id, branches)}</td>
                                <td>{prod?.name || inv.product_id}</td>
                                <td><span className="badge b-warn">{inv.quantity} / {inv.reorder_level}</span></td>
                                <td>
                                  <button
                                    className="btn btn-primary btn-sm"
                                    onClick={() => {
                                      setPoBranch(inv.branch_id);
                                      setPoProduct(inv.product_id);
                                      setPoQty(String(Math.max(10, inv.reorder_level * 2)));
                                      setPoStatus('Ordered');
                                      setPoModalOpen(true);
                                    }}
                                  >
                                    Create PO
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {tab === 'orders' && (
        <section className="card">
          <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3>All orders</h3>
                <p className="sub">Org Manager can inspect and cancel orders org-wide</p>
              </div>
              <div className="btn-row" style={{ gap: 8 }}>
                <input
                  className="input"
                  style={{ width: 180, height: 34 }}
                  placeholder="Search orders..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />
                <input
                  type="date"
                  className="input"
                  style={{ width: 150, height: 34 }}
                  value={orderDateFilter}
                  onChange={(e) => setOrderDateFilter(e.target.value)}
                  aria-label="Filter orders by date"
                />
                {orderDateFilter && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOrderDateFilter('')}>
                    ✕
                  </button>
                )}
              </div>
            </div>
            <div className="btn-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <div className="btn-row" style={{ gap: 8 }}>
                <div className="seg" role="group" aria-label="Filter year">
                  {['All', ...orderYears].map((yr) => (
                    <button key={yr} type="button" className={orderYearFilter === yr ? 'on' : ''} onClick={() => setOrderYearFilter(yr)}>
                      {yr === 'All' ? 'All years' : yr}
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Filter channel">
                  {['All', 'Online', 'POS'].map((ch) => (
                    <button key={ch} type="button" className={orderChannelFilter === ch ? 'on' : ''} onClick={() => setOrderChannelFilter(ch)}>
                      {ch}
                    </button>
                  ))}
                </div>
              </div>
              <div className="seg" role="group" aria-label="Filter status">
                {['All', 'Pending', 'Completed', 'Cancelled'].map((st) => (
                  <button key={st} type="button" className={orderStatusFilter === st ? 'on' : ''} onClick={() => setOrderStatusFilter(st)}>
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Order ID</th><th>Branch</th><th>Channel</th><th>Payment</th><th>Date</th><th>Total</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {filteredOrders.map((o) => (
                  <tr key={o.order_id}>
                    <td>{o.order_id}</td>
                    <td>{formatBranchName(o.branch_id, branches)}</td>
                    <td>{o.channel}</td>
                    <td>{o.payment_method}{o.ewallet_provider ? ` (${o.ewallet_provider})` : ''}</td>
                    <td>{new Date(o.created_at).toLocaleDateString()}</td>
                    <td>{formatCurrency(o.total_amount)}</td>
                    <td><span className={`badge ${badgeClass(o.status)}`}>{o.status}</span></td>
                    <td>
                      <div className="btn-row">
                        <button className="btn btn-secondary btn-sm" onClick={() => setViewOrderTarget(o)}>
                          Details
                        </button>
                        {o.status !== 'Cancelled' && (
                          <button className="btn btn-danger btn-sm" onClick={() => setCancelOrderTarget(o)}>
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'products' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>Products</h3>
              <p className="sub">All products with images · Soft-delete only (Active / Inactive)</p>
            </div>
            <div className="btn-row">
              <input
                className="input"
                style={{ width: 180, height: 34 }}
                placeholder="Search products..."
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
              />
              <select
                className="input"
                style={{ width: 135, height: 34 }}
                value={prodCatFilter}
                onChange={(e) => setProdCatFilter(e.target.value)}
              >
                <option value="All">All categories</option>
                <option>Tops</option><option>Bottoms</option><option>Dresses</option><option>Blazers</option><option>Bags</option><option>Accessories</option><option>Shoes</option>
              </select>
              <div className="seg" role="group" aria-label="Filter product status">
                {['All', 'Active', 'Inactive'].map((st) => (
                  <button key={st} type="button" className={prodStatusFilter === st ? 'on' : ''} onClick={() => setProdStatusFilter(st)}>
                    {st}
                  </button>
                ))}
              </div>
              <button className="btn btn-primary btn-sm" onClick={openAddProduct}>+ Add product</button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Product</th><th>ID</th><th>Category</th><th>Branch</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {filteredProducts.map((p) => {
                  const inv = inventory.find((i) => i.product_id === p.product_id);
                  return (
                    <tr key={p.product_id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              style={{ width: 42, height: 52, objectFit: 'cover', borderRadius: 6, border: '1px solid var(--line)', flexShrink: 0 }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 42,
                                height: 52,
                                borderRadius: 6,
                                background: 'var(--panel-2)',
                                border: '1px solid var(--line)',
                                display: 'grid',
                                placeItems: 'center',
                                fontSize: 11,
                                fontWeight: 700,
                                color: 'var(--muted)',
                                flexShrink: 0,
                              }}
                            >
                              {p.category.slice(0, 3).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div style={{ fontWeight: 700 }}>{p.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--muted)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {p.description || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>{p.product_id}</td>
                      <td>{p.category}</td>
                      <td>{p.branch_id ? formatBranchName(p.branch_id, branches) : 'All'}</td>
                      <td>{formatCurrency(p.price)}</td>
                      <td>{formatNumber(inv?.quantity ?? 0)}</td>
                      <td><span className={`badge ${badgeClass(p.status)}`}>{p.status}</span></td>
                      <td>
                        <div className="btn-row">
                          <button className="btn btn-secondary btn-sm" onClick={() => openEditProduct(p)}>Edit</button>
                          {p.status === 'Active' ? (
                            <button className="btn btn-danger btn-sm" onClick={() => setInactiveTarget(p)}>Set inactive</button>
                          ) : (
                            <button className="btn btn-success btn-sm" onClick={() => toggleProductStatus(p)}>Reactivate</button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'inventory' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>Inventory &amp; low-stock alerts</h3>
              <p className="sub">Stock levels across Talisay (Main) Branch and Bacolod Branch</p>
            </div>
            <div className="btn-row">
              <input
                className="input"
                style={{ width: 180, height: 34 }}
                placeholder="Search stock..."
                value={invSearch}
                onChange={(e) => setInvSearch(e.target.value)}
              />
              <div className="seg" role="group" aria-label="Filter branch">
                {[{ id: 'All', label: 'All' }, ...branches.map((b) => ({ id: b.branch_id, label: b.branch_id }))].map((b) => (
                  <button key={b.id} type="button" className={invBranchFilter === b.id ? 'on' : ''} onClick={() => setInvBranchFilter(b.id)}>
                    {b.label}
                  </button>
                ))}
              </div>
              <div className="seg" role="group" aria-label="Filter stock alert">
                {[
                  { id: 'All', label: 'All' },
                  { id: 'Low', label: 'Low stock' },
                  { id: 'Healthy', label: 'Healthy' },
                ].map((opt) => (
                  <button key={opt.id} type="button" className={invAlertFilter === opt.id ? 'on' : ''} onClick={() => setInvAlertFilter(opt.id)}>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Branch</th><th>Product</th><th>Available</th><th>Reserved</th><th>Reorder level</th><th>Alert</th><th></th></tr>
              </thead>
              <tbody>
                {filteredInventory.map((inv) => {
                  const prod = products.find((p) => p.product_id === inv.product_id);
                  const isLow = inv.quantity <= inv.reorder_level;
                  return (
                    <tr key={inv.inventory_id}>
                      <td>{formatBranchName(inv.branch_id, branches)}</td>
                      <td>{inv.product_id} · {prod?.name}</td>
                      <td>{inv.quantity}</td>
                      <td>{inv.reserved_qty}</td>
                      <td>{inv.reorder_level}</td>
                      <td>
                        <span className={`badge ${isLow ? 'b-warn' : 'b-ok'}`}>
                          {isLow ? 'Low stock' : 'Healthy'}
                        </span>
                      </td>
                      <td>
                        <div className="btn-row">
                          <button className="btn btn-secondary btn-sm" onClick={() => setAdjustInvTarget(inv)}>
                            Adjust stock
                          </button>
                          {isLow && (
                            <button
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setPoBranch(inv.branch_id);
                                setPoProduct(inv.product_id);
                                setPoQty(String(Math.max(10, inv.reorder_level * 2)));
                                setPoStatus('Ordered');
                                setPoModalOpen(true);
                              }}
                            >
                              Create PO
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'pos' && (
        <section className="card">
          <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3>Purchase orders</h3>
                <p className="sub">Allowed statuses: Draft, Pending, Approved, Ordered, Received</p>
              </div>
              <div className="btn-row" style={{ gap: 8 }}>
                <input
                  className="input"
                  style={{ width: 170, height: 34 }}
                  placeholder="Search PO..."
                  value={poSearch}
                  onChange={(e) => setPoSearch(e.target.value)}
                />
                <input
                  type="date"
                  className="input"
                  style={{ width: 150, height: 34 }}
                  value={poDateFilter}
                  onChange={(e) => setPoDateFilter(e.target.value)}
                  aria-label="Filter purchase orders by date"
                />
                {poDateFilter && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPoDateFilter('')}>
                    ✕
                  </button>
                )}
                <button className="btn btn-primary btn-sm" onClick={() => setPoModalOpen(true)}>+ New PO</button>
              </div>
            </div>
            <div className="btn-row">
              <div className="seg" role="group" aria-label="Filter PO status">
                {['All', 'Draft', 'Pending', 'Approved', 'Ordered', 'Received'].map((st) => (
                  <button key={st} type="button" className={poStatusFilter === st ? 'on' : ''} onClick={() => setPoStatusFilter(st)}>
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>PO ID</th><th>Branch</th><th>Supplier</th><th>Product</th><th>Qty</th><th>Total cost</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {filteredPOs.map((po) => (
                  <tr key={po.po_id}>
                    <td>{po.po_id}</td>
                    <td>{formatBranchName(po.branch_id, branches)}</td>
                    <td>{po.supplier_id}</td>
                    <td>{po.product_id}</td>
                    <td>{formatNumber(po.quantity)}</td>
                    <td>{formatCurrency(po.total_cost)}</td>
                    <td><span className={`badge ${badgeClass(po.status)}`}>{po.status}</span></td>
                    <td>
                      {po.status === 'Draft' && (
                        <button className="btn btn-secondary btn-sm" onClick={() => advancePoStatus(po, 'Pending')}>Submit</button>
                      )}
                      {po.status === 'Pending' && (
                        <button className="btn btn-secondary btn-sm" onClick={() => advancePoStatus(po, 'Approved')}>Approve</button>
                      )}
                      {po.status === 'Approved' && (
                        <button className="btn btn-primary btn-sm" onClick={() => advancePoStatus(po, 'Ordered')}>Mark Ordered</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'suppliers' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>Suppliers</h3>
              <p className="sub">Manage clothing suppliers</p>
            </div>
            <div className="btn-row">
              <input
                className="input"
                style={{ width: 180, height: 34 }}
                placeholder="Search suppliers..."
                value={supSearch}
                onChange={(e) => setSupSearch(e.target.value)}
              />
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setEditingSupplier(null);
                  setSupName('');
                  setSupContact('');
                  setSupModalOpen(true);
                }}
              >
                + Add supplier
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Supplier ID</th><th>Name</th><th>Contact</th><th>Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {filteredSuppliers.map((s) => (
                  <tr key={s.supplier_id}>
                    <td>{s.supplier_id}</td>
                    <td>{s.supplier_name}</td>
                    <td>{s.contact_info || '—'}</td>
                    <td><span className={`badge ${badgeClass(s.status)}`}>{s.status}</span></td>
                    <td>
                      <div className="btn-row">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setEditingSupplier(s);
                            setSupName(s.supplier_name);
                            setSupContact(s.contact_info || '');
                            setSupModalOpen(true);
                          }}
                        >
                          Edit
                        </button>
                        <button className="btn btn-secondary btn-sm" onClick={() => toggleSupplierStatus(s)}>
                          {s.status === 'Active' ? 'Set inactive' : 'Reactivate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'users' && (
        <section className="card">
          <div className="btn-row mb" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>User access</h3>
              <p className="sub">Org Manager edits role, branch and status only. Full name is read-only.</p>
            </div>
            <div className="btn-row">
              <input
                className="input"
                style={{ width: 170, height: 34 }}
                placeholder="Search users..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
              <select
                className="input"
                style={{ width: 125, height: 34 }}
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value)}
              >
                <option value="All">All roles</option>
                <option value="ROL-002">ROL-002</option>
                <option value="ROL-003">ROL-003</option>
                <option value="ROL-004">ROL-004</option>
                <option value="ROL-005">ROL-005</option>
                <option value="ROL-006">ROL-006</option>
              </select>
              <div className="seg" role="group" aria-label="Filter user status">
                {['All', 'Active', 'Inactive'].map((st) => (
                  <button key={st} type="button" className={userStatusFilter === st ? 'on' : ''} onClick={() => setUserStatusFilter(st)}>
                    {st}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setAddUserErr('');
                  setAddUserModalOpen(true);
                }}
              >
                + Add user
              </button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>User ID</th><th>Full name</th><th>Email</th><th>Role</th><th>Branch</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u.user_id}>
                    <td>{u.user_id}</td>
                    <td>{u.full_name}</td>
                    <td>{u.email}</td>
                    <td>{u.role_id}</td>
                    <td>{u.branch_id ? formatBranchName(u.branch_id, branches) : 'Org-wide'}</td>
                    <td><span className={`badge ${badgeClass(u.status)}`}>{u.status}</span></td>
                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setEditUserTarget(u);
                          setURole(u.role_id);
                          setUBranch(u.branch_id || '');
                          setUStatus(u.status);
                        }}
                      >
                        Edit access
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'logs' && (
        <section className="card">
          <div style={{ display: 'grid', gap: 10, marginBottom: 14 }}>
            <div className="btn-row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h3>Payment logs</h3>
                <p className="sub">Read-only E-wallet &amp; Cash transaction log</p>
              </div>
              <div className="btn-row" style={{ gap: 8 }}>
                <input
                  className="input"
                  style={{ width: 180, height: 34 }}
                  placeholder="Search order or ref..."
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                />
                <input
                  type="date"
                  className="input"
                  style={{ width: 150, height: 34 }}
                  value={logDateFilter}
                  onChange={(e) => setLogDateFilter(e.target.value)}
                  aria-label="Filter payment logs by date"
                />
                {logDateFilter && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setLogDateFilter('')}>
                    ✕
                  </button>
                )}
              </div>
            </div>
            <div className="btn-row">
              <div className="seg" role="group" aria-label="Filter log status">
                {['All', 'Completed', 'Pending', 'Cancelled'].map((st) => (
                  <button key={st} type="button" className={logStatusFilter === st ? 'on' : ''} onClick={() => setLogStatusFilter(st)}>
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Log ID</th><th>Order ID</th><th>Reference</th><th>Event</th><th>Status</th><th>Date</th></tr>
              </thead>
              <tbody>
                {filteredLogs.map((l) => (
                  <tr key={l.log_id}>
                    <td>{l.log_id}</td>
                    <td>{l.order_id}</td>
                    <td>{l.payment_reference}</td>
                    <td>{l.event_type}</td>
                    <td><span className={`badge ${badgeClass(l.status)}`}>{l.status}</span></td>
                    <td>{new Date(l.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'account' && (
        <AccountSettingsCard user={user} onSaved={() => notify('Profile updated')} />
      )}

      {/* Product Add/Edit Modal */}
      {productModalOpen && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={saveProduct}>
            <div className="modal-head">
              <h3>{editingProduct ? `Edit ${editingProduct.product_id}` : 'Add product'}</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setProductModalOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label>Product name <span className="req">*</span></label>
                  <input className="input" required value={pName} onChange={(e) => setPName(e.target.value)} />
                </div>
                <div className="field">
                  <label>Price <span className="req">*</span></label>
                  <div className="prefix"><span>₱</span><input className="input" type="number" min="0" step="0.01" required value={pPrice} onChange={(e) => setPPrice(e.target.value)} /></div>
                </div>
                <div className="field">
                  <label>Category <span className="req">*</span></label>
                  <select className="input" value={pCat} onChange={(e) => setPCat(e.target.value)}>
                    <option>Tops</option><option>Bottoms</option><option>Dresses</option><option>Blazers</option><option>Bags</option><option>Accessories</option><option>Shoes</option>
                  </select>
                </div>
                <div className="field">
                  <label>Reorder level <span className="req">*</span></label>
                  <input className="input" type="number" min="0" required value={pReorder} onChange={(e) => setPReorder(e.target.value)} />
                </div>
                {!editingProduct && (
                  <>
                    <div className="field">
                      <label>Branch <span className="req">*</span></label>
                      <select className="input" value={pBranch} onChange={(e) => setPBranch(e.target.value)}>
                        {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.branch_id} · {b.branch_name}</option>)}
                      </select>
                    </div>
                    <div className="field full">
                      <label>Initial stock</label>
                      <input className="input" type="number" min="0" value={pStock} onChange={(e) => setPStock(e.target.value)} />
                    </div>
                  </>
                )}
                <div className="field full">
                  <label>Color variations (comma-separated)</label>
                  <input
                    className="input"
                    placeholder="e.g. Cream, Espresso, Sand"
                    value={pColors}
                    onChange={(e) => setPColors(e.target.value)}
                  />
                </div>
                <div className="field full">
                  <label>Description</label>
                  <textarea className="input" value={pDesc} onChange={(e) => setPDesc(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Product images ({pGallery.length} uploaded · label each by color)</label>
                  <label className="upload">
                    Drop images here or click to add · JPG, PNG, or WebP, max 2 MB each (supports 2+ images)
                    <input type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={handleProductImage} />
                  </label>
                  {pGallery.length > 0 && (
                    <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
                      {pGallery.map((img, idx) => {
                        const colorChoices = pColors.split(',').map((c) => c.trim()).filter(Boolean);
                        return (
                          <div
                            key={`${img.url.slice(0, 24)}-${idx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              padding: 8,
                              borderRadius: 8,
                              background: 'var(--panel-2)',
                              border: '1px solid var(--line)',
                            }}
                          >
                            <img
                              src={img.url}
                              alt={img.color || `Image ${idx + 1}`}
                              style={{ width: 46, height: 58, objectFit: 'cover', borderRadius: 6 }}
                            />
                            <select
                              className="input"
                              style={{ flex: 1, height: 34 }}
                              value={img.color || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setPGallery((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, color: val || undefined } : item))
                                );
                              }}
                              aria-label="Image color variation"
                            >
                              <option value="">Default / All colors</option>
                              {colorChoices.map((c) => (
                                <option key={c} value={c}>{c}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setPGallery((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              Remove
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {pImageErr && <span style={{ color: 'var(--bad)', fontSize: 12 }}>{pImageErr}</span>}
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setProductModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save product</button>
            </div>
          </form>
        </div>
      )}

      {/* Set Inactive Confirm */}
      {inactiveTarget && (
        <div className="overlay open" role="alertdialog" aria-modal="true">
          <div className="modal sm">
            <div className="modal-body">
              <h3>Set {inactiveTarget.name} inactive?</h3>
              <p className="sub" style={{ marginTop: 6 }}>
                It’s hidden from the storefront. History is kept and you can reactivate it anytime.
              </p>
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setInactiveTarget(null)}>Cancel</button>
              <button className="btn btn-danger" onClick={() => toggleProductStatus(inactiveTarget)}>Set inactive</button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Order Confirm */}
      {cancelOrderTarget && (
        <div className="overlay open" role="alertdialog" aria-modal="true">
          <div className="modal sm">
            <div className="modal-body">
              <h3>Cancel order {cancelOrderTarget.order_id}?</h3>
              <p className="sub" style={{ marginTop: 6 }}>
                The order moves to Cancelled and its stock is released. This can’t be undone.
              </p>
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary" onClick={() => setCancelOrderTarget(null)}>Keep order</button>
              <button className="btn btn-danger" onClick={cancelOrder}>Cancel order</button>
            </div>
          </div>
        </div>
      )}

      {/* Inventory Adjust Modal */}
      {adjustInvTarget && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal sm" onSubmit={submitInventoryAdjust}>
            <div className="modal-head">
              <h3>Adjust stock · {adjustInvTarget.product_id}</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setAdjustInvTarget(null)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label>Quantity change (e.g. 10 or -2) <span className="req">*</span></label>
                  <input className="input" type="number" required value={adjustDelta} onChange={(e) => setAdjustDelta(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Notes</label>
                  <input className="input" placeholder="Restock or audit adjustment" value={adjustNotes} onChange={(e) => setAdjustNotes(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setAdjustInvTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Apply adjustment</button>
            </div>
          </form>
        </div>
      )}

      {/* New PO Modal */}
      {poModalOpen && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={createPO}>
            <div className="modal-head">
              <h3>New purchase order</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setPoModalOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Supplier <span className="req">*</span></label>
                  <select className="input" value={poSup} onChange={(e) => setPoSup(e.target.value)}>
                    {suppliers.filter((s) => s.status === 'Active').map((s) => (
                      <option key={s.supplier_id} value={s.supplier_id}>{s.supplier_id} · {s.supplier_name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Receiving branch <span className="req">*</span></label>
                  <select className="input" value={poBranch} onChange={(e) => setPoBranch(e.target.value)}>
                    {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.branch_id}</option>)}
                  </select>
                </div>
                <div className="field full">
                  <label>Product <span className="req">*</span></label>
                  <select className="input" value={poProduct} onChange={(e) => setPoProduct(e.target.value)}>
                    {products.map((p) => <option key={p.product_id} value={p.product_id}>{p.product_id} · {p.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Quantity <span className="req">*</span></label>
                  <input className="input" type="number" min="1" required value={poQty} onChange={(e) => setPoQty(e.target.value)} />
                </div>
                <div className="field">
                  <label>Unit cost</label>
                  <div className="prefix"><span>₱</span><input className="input" type="number" min="0" value={poCost} onChange={(e) => setPoCost(e.target.value)} /></div>
                </div>
                <div className="field full">
                  <label>Status</label>
                  <select className="input" value={poStatus} onChange={(e) => setPoStatus(e.target.value)}>
                    <option>Draft</option><option>Pending</option><option>Approved</option><option>Ordered</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setPoModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Create PO</button>
            </div>
          </form>
        </div>
      )}

      {/* Order Inspector Drawer */}
      {viewOrderTarget && (
        <>
          <div className="inspector-backdrop" onClick={() => setViewOrderTarget(null)} aria-hidden="true" />
          <aside className="inspector-drawer" role="dialog" aria-modal="true" aria-label={`Order ${viewOrderTarget.order_id}`}>
            <div className="modal-head">
              <h3>Order {viewOrderTarget.order_id}</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setViewOrderTarget(null)}>✕</button>
            </div>
            <div className="modal-body" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
                <span>Branch: <b>{formatBranchName(viewOrderTarget.branch_id, branches)}</b> · {viewOrderTarget.channel}</span>
                <span className={`badge ${badgeClass(viewOrderTarget.status)}`}>{viewOrderTarget.status}</span>
              </div>
              <div style={{ fontSize: 13, color: 'var(--muted)' }}>
                Payment: <b>{viewOrderTarget.payment_method}</b>{viewOrderTarget.ewallet_provider ? ` (${viewOrderTarget.ewallet_provider})` : ''} · Fulfillment: <b>{viewOrderTarget.fulfillment_status}</b>
              </div>
              {(() => {
                const cust = customers.find((c) => c.customer_id === viewOrderTarget.customer_id);
                const addr = viewOrderTarget.shipping_address;
                const recipientName = addr?.full_name || cust?.full_name || viewOrderTarget.customer_id;
                const recipientPhone = addr?.contact_no || cust?.contact_no || null;
                return (
                  <div style={{ padding: 12, borderRadius: 8, background: 'var(--panel-2)', fontSize: 12.5, border: '1px solid var(--line)', display: 'grid', gap: 3 }}>
                    <div style={{ fontWeight: 700, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--muted)' }}>
                      Customer &amp; Delivery
                    </div>
                    <div>
                      <b>{recipientName}</b>
                      {recipientPhone ? ` · ${recipientPhone}` : ''}
                    </div>
                    {cust?.email && <div style={{ color: 'var(--muted)' }}>{cust.email}</div>}
                    {addr && (
                      <div>
                        {addr.street_address}
                        {addr.barangay ? `, Brgy. ${addr.barangay}` : ''}
                        {addr.city ? `, ${addr.city}` : ''}
                        {addr.province ? `, ${addr.province}` : ''}
                        {addr.postal_code ? ` ${addr.postal_code}` : ''}
                      </div>
                    )}
                  </div>
                );
              })()}
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Item</th><th>Size</th><th>Qty</th><th>Line total</th></tr>
                  </thead>
                  <tbody>
                    {(viewOrderTarget.items || []).map((it) => (
                      <tr key={it.order_item_id}>
                        <td>{it.product_name}</td>
                        <td>{it.size || '—'}</td>
                        <td>{it.quantity}</td>
                        <td>{formatCurrency(it.line_total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: 16, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
                <span>Total</span>
                <span>{formatCurrency(viewOrderTarget.total_amount)}</span>
              </div>
            </div>
            <div className="modal-foot">
              {viewOrderTarget.status !== 'Cancelled' && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    const target = viewOrderTarget;
                    setViewOrderTarget(null);
                    setCancelOrderTarget(target);
                  }}
                >
                  Cancel order
                </button>
              )}
              <button type="button" className="btn btn-primary" onClick={() => setViewOrderTarget(null)}>Close</button>
            </div>
          </aside>
          <section className="grid-2">
            <div className="card">
              <h3>Top selling products</h3>
              <p className="sub mb">Best-performing SKUs in the active filter</p>
              {topProducts.length === 0 ? (
                <p className="sub">No completed product sales in this filter.</p>
              ) : (
                <div style={{ display: 'grid', gap: 12 }}>
                  {topProducts.map((tp) => (
                    <div key={tp.productId}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                        <span><b>{tp.name}</b> <span className="sub">({formatNumber(tp.units)} sold)</span></span>
                        <b>{formatCurrency(tp.revenue)}</b>
                      </div>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round(((topSortBy === 'revenue' ? tp.revenue : tp.units) / maxTopProdMetric) * 100)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card">
              <h3>Fulfillment &amp; inventory health</h3>
              <p className="sub mb">Online order pipeline &amp; stock commitment</p>
              <div className="grid-2" style={{ gap: 10, marginBottom: 14 }}>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--panel-2)', border: '1px solid var(--line)' }}>
                  <div className="sub">Units on hand</div>
                  <div style={{ fontSize: 20, fontWeight: 800 }}>{totalOnHand}</div>
                </div>
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--panel-2)', border: '1px solid var(--line)' }}>
                  <div className="sub">Reserved (Pending E-wallet)</div>
                  <div style={{ fontSize: 20, fontWeight: 800 }}>{totalReserved}</div>
                </div>
              </div>
              <div className="highlight-strip" style={{ marginTop: 0 }}>
                <span>Placed: <b>{fulfillmentCounts.Placed}</b></span>
                <span>Confirmed: <b>{fulfillmentCounts.Confirmed}</b></span>
                <span>Packed: <b>{fulfillmentCounts.Packed}</b></span>
                <span>Delivered: <b>{fulfillmentCounts.Delivered}</b></span>
              </div>
            </div>
          </section>
        </>
      )}

      {/* Add/Edit Supplier Modal */}
      {supModalOpen && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal sm" onSubmit={saveSupplier}>
            <div className="modal-head">
              <h3>{editingSupplier ? `Edit ${editingSupplier.supplier_id}` : 'Add supplier'}</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setSupModalOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label>Supplier name <span className="req">*</span></label>
                  <input className="input" required value={supName} onChange={(e) => setSupName(e.target.value)} />
                </div>
                <div className="field full">
                  <label>Contact info</label>
                  <input className="input" value={supContact} onChange={(e) => setSupContact(e.target.value)} />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setSupModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save supplier</button>
            </div>
          </form>
        </div>
      )}

      {/* Edit User Access Modal (full_name READ-ONLY) */}
      {editUserTarget && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={saveUserAccess}>
            <div className="modal-head">
              <h3>User access · {editUserTarget.user_id}</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setEditUserTarget(null)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field full">
                  <label>Full name</label>
                  <input className="input" value={editUserTarget.full_name} readOnly />
                  <span className="hint">Only the user can change their own name.</span>
                </div>
                <div className="field">
                  <label>Role <span className="req">*</span></label>
                  <select className="input" value={uRole} onChange={(e) => setURole(e.target.value as RoleId)}>
                    <option value="ROL-002">ROL-002 · Org Manager</option>
                    <option value="ROL-003">ROL-003 · Staff</option>
                    <option value="ROL-004">ROL-004 · Cashier</option>
                    <option value="ROL-005">ROL-005 · Supplier</option>
                    <option value="ROL-006">ROL-006 · Customer</option>
                  </select>
                </div>
                <div className="field">
                  <label>Branch</label>
                  <select className="input" value={uBranch} onChange={(e) => setUBranch(e.target.value)}>
                    <option value="">Org-wide</option>
                    {branches.map((b) => (
                      <option key={b.branch_id} value={b.branch_id}>
                        {formatBranchName(b.branch_id, branches)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Status <span className="req">*</span></label>
                  <select className="input" value={uStatus} onChange={(e) => setUStatus(e.target.value as 'Active' | 'Inactive')}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div className="field">
                  <label>Email</label>
                  <input className="input" value={editUserTarget.email} readOnly />
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setEditUserTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save access</button>
            </div>
          </form>
        </div>
      )}

      {/* Add User Modal (Creates Supabase Auth + public.users) */}
      {addUserModalOpen && (
        <div className="overlay open" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={createNewUser}>
            <div className="modal-head">
              <h3>Add new user</h3>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setAddUserModalOpen(false)}>✕</button>
            </div>
            <div className="modal-body">
              {addUserErr && (
                <div style={{ padding: '10px 12px', marginBottom: 12, borderRadius: 8, border: '1px solid var(--bad)', color: 'var(--bad)', fontSize: 13 }}>
                  {addUserErr}
                </div>
              )}
              <div className="form-grid">
                <div className="field full">
                  <label>Full name <span className="req">*</span></label>
                  <input
                    className="input"
                    required
                    placeholder="e.g. Carlos Mendoza"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Email <span className="req">*</span></label>
                  <input
                    className="input"
                    type="email"
                    required
                    placeholder="user@paberolawear.com"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Temporary password <span className="req">*</span></label>
                  <input
                    className="input"
                    type="text"
                    required
                    minLength={8}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label>Role <span className="req">*</span></label>
                  <select className="input" value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as RoleId)}>
                    <option value="ROL-003">ROL-003 · Staff</option>
                    <option value="ROL-004">ROL-004 · Cashier</option>
                    <option value="ROL-005">ROL-005 · Supplier</option>
                    <option value="ROL-002">ROL-002 · Org Manager</option>
                    <option value="ROL-006">ROL-006 · Customer</option>
                  </select>
                </div>
                {(newUserRole === 'ROL-003' || newUserRole === 'ROL-004') ? (
                  <div className="field">
                    <label>Branch <span className="req">*</span></label>
                    <select className="input" value={newUserBranch} onChange={(e) => setNewUserBranch(e.target.value)}>
                      {branches.map((b) => (
                        <option key={b.branch_id} value={b.branch_id}>
                          {formatBranchName(b.branch_id, branches)}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="field">
                    <label>Contact number</label>
                    <input
                      className="input"
                      placeholder="0917..."
                      value={newUserContact}
                      onChange={(e) => setNewUserContact(e.target.value)}
                    />
                  </div>
                )}
              </div>
            </div>
            <div className="modal-foot">
              <button type="button" className="btn btn-secondary" onClick={() => setAddUserModalOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={addUserBusy}>
                {addUserBusy ? 'Creating...' : 'Create user'}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </PortalShell>
  );
}
