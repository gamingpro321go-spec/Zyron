import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Wrench,
  LayoutDashboard,
  Video,
  IndianRupee,
  RefreshCw,
  Calendar,
  SlidersHorizontal,
  Lock,
} from 'lucide-react';
import { api } from './api';
import WorkerPortal from './components/WorkerPortal';
import AdminDashboard from './components/AdminDashboard';
import CameraBroadcastHub from './components/CameraBroadcastHub';
import FinanceAuditPage from './components/FinanceAuditPage';
import ManagePage from './components/ManagePage';
import ReviewTodayPage from './components/ReviewTodayPage';
import AssignWorkPage from './components/AssignWorkPage';
import OwnerSignIn from './components/OwnerSignIn';
import { useI18n, LanguageSwitcher } from './i18n';

const ALL_TABS = [
  { id: 'worker', labelKey: 'worker', icon: Wrench },
  { id: 'admin', labelKey: 'tab_overview', icon: LayoutDashboard },
  { id: 'cameras', labelKey: 'tab_cameras', icon: Video },
  { id: 'finance', labelKey: 'tab_finance', icon: IndianRupee },
  { id: 'manage', labelKey: 'tab_manage', icon: SlidersHorizontal },
];

const ADMIN_TABS = [
  { id: 'admin', labelKey: 'tab_overview', icon: LayoutDashboard },
  { id: 'cameras', labelKey: 'tab_cameras', icon: Video },
  { id: 'finance', labelKey: 'tab_finance', icon: IndianRupee },
  { id: 'manage', labelKey: 'tab_manage', icon: SlidersHorizontal },
];

export default function App() {
  const { t } = useI18n();
  // Lock app mode if launched from ?tab=worker / ?mode=worker or ?tab=admin / ?mode=admin
  const appMode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode') || params.get('tab');
    if (mode === 'worker') return 'worker';
    if (mode === 'admin' || mode === 'cameras' || mode === 'finance' || mode === 'manage' || mode === 'review' || mode === 'assign') return 'admin';
    return 'full';
  }, []);

  const visibleTabs = useMemo(() => {
    if (appMode === 'worker') return [];
    if (appMode === 'admin') return ADMIN_TABS;
    return ALL_TABS;
  }, [appMode]);

  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const param = params.get('tab');
    if (appMode === 'worker') return 'worker';
    if (appMode === 'admin') {
      if (param === 'review' || param === 'assign') return param;
      return ADMIN_TABS.some((t) => t.id === param) ? param : 'admin';
    }
    return ALL_TABS.some((t) => t.id === param) ? param : 'admin';
  });

  function selectTab(tabId) {
    if (appMode === 'worker') return;
    setActiveTab(tabId);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tabId);
    window.history.replaceState({}, '', url);
  }

  const [selectedDate, setSelectedDate] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [adminUnlocked, setAdminUnlocked] = useState(() => localStorage.getItem('zyron_admin_auth') === '1');

  // Thumb swipe navigation for Admin tabs (1:1 live finger tracking + GPU translate3d)
  const touchStartRef = useRef(null);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const activeTabIndex = useMemo(() => {
    const idx = visibleTabs.findIndex((t) => t.id === activeTab);
    return idx >= 0 ? idx : 0;
  }, [visibleTabs, activeTab]);

  function handleTouchStart(e) {
    if (visibleTabs.length <= 1 || activeTab === 'review' || activeTab === 'assign') return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'AUDIO') return;
    if (e.target?.closest?.('.overflow-x-auto')) return;
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, locked: null };
  }

  function handleTouchMove(e) {
    if (!touchStartRef.current || visibleTabs.length <= 1 || activeTab === 'review' || activeTab === 'assign') return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;

    if (touchStartRef.current.locked === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      touchStartRef.current.locked = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'h' : 'v';
    }
    if (touchStartRef.current.locked !== 'h') return;

    // Gentle rubber-band resistance at the first/last edge
    const atStart = activeTabIndex === 0 && dx > 0;
    const atEnd = activeTabIndex === visibleTabs.length - 1 && dx < 0;
    const damped = atStart || atEnd ? dx * 0.25 : dx;
    setIsDragging(true);
    setDragX(damped);
  }

  function handleTouchEnd(e) {
    if (!touchStartRef.current || visibleTabs.length <= 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    const wasHorizontal = touchStartRef.current.locked === 'h';
    touchStartRef.current = null;
    setIsDragging(false);
    setDragX(0);

    if ((activeTab === 'review' || activeTab === 'assign') && dx > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      selectTab('admin');
      return;
    }

    if (!wasHorizontal) return;
    const threshold = Math.min(80, window.innerWidth * 0.2);
    if (dx < -threshold && activeTabIndex < visibleTabs.length - 1) {
      selectTab(visibleTabs[activeTabIndex + 1].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (dx > threshold && activeTabIndex > 0) {
      selectTab(visibleTabs[activeTabIndex - 1].id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const loadData = useCallback(
    async (dateOverride) => {
      try {
        const res = await api.bootstrap(dateOverride ?? selectedDate);
        setData(res);
        if (!selectedDate && !dateOverride) {
          setSelectedDate(res.today);
        }
      } catch (err) {
        notify(err.message || 'Failed to connect to Zyron server', 'error');
      } finally {
        setLoading(false);
      }
    },
    [selectedDate, notify]
  );

  useEffect(() => {
    loadData();
    const iv = setInterval(() => {
      loadData();
    }, 10000);
    return () => clearInterval(iv);
  }, [loadData]);

  const maxAllowedDate = useMemo(() => {
    const baseStr = data?.today || new Date().toISOString().slice(0, 10);
    if (appMode === 'worker') return baseStr;
    const [y, m, d] = baseStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + 1);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }, [data?.today, appMode]);

  function handleDateChange(newDate) {
    if (!newDate) return;
    if (newDate > maxAllowedDate) {
      notify(
        appMode === 'worker'
          ? 'Future dates are blocked for workers'
          : 'Admin can only view up to 1 day ahead',
        'error'
      );
      setSelectedDate(maxAllowedDate);
      loadData(maxAllowedDate);
      return;
    }
    setSelectedDate(newDate);
    loadData(newDate);
  }

  if (appMode === 'admin' && !adminUnlocked) {
    return <OwnerSignIn onSuccess={() => setAdminUnlocked(true)} />;
  }

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#F5F5F7] text-[#1D1D1F]">
      {/* Frosted Apple-style Top Bar */}
      <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-white/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 px-3.5 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          {/* Minimal Brand + Role Badge + Mobile Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 w-full lg:w-auto">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${
                  appMode === 'worker' ? 'bg-blue-600' : 'bg-slate-900'
                }`}
              >
                <span className="text-sm font-bold tracking-tight">Z</span>
              </div>
              <span className="text-base sm:text-lg font-semibold tracking-tight text-slate-900">{t('brand')}</span>
              {appMode === 'worker' && (
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  {t('worker')}
                </span>
              )}
              {appMode === 'admin' && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                  {t('owner')}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {t('live')}
              </span>
            </div>

            {/* Mobile Language + Date & Refresh (wraps cleanly inside phone width) */}
            <div className="flex items-center gap-1.5 lg:hidden ml-auto">
              <LanguageSwitcher compact />
              <input
                type="date"
                max={maxAllowedDate}
                value={selectedDate || ''}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-[108px] rounded-full border border-black/[0.08] bg-slate-100/80 px-2 py-1 text-[10px] font-medium text-slate-700 focus:outline-none"
              />
              <button
                onClick={() => loadData()}
                className="rounded-full border border-black/[0.08] bg-white p-1.5 text-slate-600 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              {appMode === 'admin' && (
                <button
                  onClick={() => {
                    localStorage.removeItem('zyron_admin_auth');
                    setAdminUnlocked(false);
                  }}
                  title="Lock Admin"
                  className="rounded-full border border-black/[0.08] bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Segmented Pill Navigation (Hidden in Worker-only app) */}
          {visibleTabs.length > 0 && (
            <nav
              className={`grid w-full gap-1 rounded-full bg-slate-200/70 p-1 lg:w-auto lg:inline-flex ${
                visibleTabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
              }`}
            >
              {visibleTabs.map((tItem) => {
                const Icon = tItem.icon;
                const active = activeTab === tItem.id;
                return (
                  <button
                    key={tItem.id}
                    onClick={() => selectTab(tItem.id)}
                    className={`inline-flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-full px-1.5 py-1.5 text-[10px] leading-tight font-semibold transition-all sm:px-4 sm:text-xs ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate max-w-full">{t(tItem.labelKey)}</span>
                  </button>
                );
              })}
            </nav>
          )}

          {/* Desktop Language, Date Picker & Refresh */}
          <div className="hidden lg:flex items-center gap-2">
            <LanguageSwitcher />
            <div className="flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 shadow-2xs">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                max={maxAllowedDate}
                value={selectedDate || ''}
                onChange={(e) => handleDateChange(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              />
            </div>
            <button
              onClick={() => loadData()}
              title="Refresh"
              className="rounded-full border border-black/[0.08] bg-white p-2 text-slate-600 shadow-2xs hover:bg-slate-50 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            {appMode === 'admin' && (
              <button
                onClick={() => {
                  localStorage.removeItem('zyron_admin_auth');
                  setAdminUnlocked(false);
                }}
                title="Lock Admin"
                className="rounded-full border border-black/[0.08] bg-white p-2 text-slate-600 shadow-2xs hover:bg-slate-50 transition"
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content (60fps GPU-accelerated swipe track for Admin) */}
      <main
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 min-h-[calc(100vh-80px)] overflow-x-hidden"
      >
        {loading || !data ? (
          <div className="flex h-72 items-center justify-center">
            <div className="flex items-center gap-2.5 rounded-2xl bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-sm border border-black/[0.06]">
              <RefreshCw className="h-4 w-4 animate-spin text-blue-600" /> {t('loading')}
            </div>
          </div>
        ) : appMode === 'worker' ? (
          <WorkerPortal data={data} onRefresh={() => loadData()} notify={notify} />
        ) : activeTab === 'review' ? (
          <ReviewTodayPage data={data} onBack={() => selectTab('admin')} />
        ) : activeTab === 'assign' ? (
          <AssignWorkPage
            data={data}
            onRefresh={() => loadData()}
            notify={notify}
            onBack={() => selectTab('admin')}
          />
        ) : (
          <div className="overflow-hidden">
            <div
              className="flex items-start will-change-transform"
              style={{
                transform: `translate3d(calc(-${activeTabIndex * 100}% + ${dragX}px), 0, 0)`,
                transition: isDragging
                  ? 'none'
                  : 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {visibleTabs.map((tab) => (
                <div key={tab.id} className="w-full shrink-0">
                  {tab.id === 'worker' && (
                    <WorkerPortal data={data} onRefresh={() => loadData()} notify={notify} />
                  )}
                  {tab.id === 'admin' && (
                    <AdminDashboard
                      data={data}
                      onRefresh={() => loadData()}
                      notify={notify}
                      onOpenCameras={() => selectTab('cameras')}
                      onOpenReview={() => selectTab('review')}
                      onOpenAssign={() => selectTab('assign')}
                    />
                  )}
                  {tab.id === 'cameras' && (
                    <CameraBroadcastHub data={data} onRefresh={() => loadData()} notify={notify} />
                  )}
                  {tab.id === 'finance' && (
                    <FinanceAuditPage data={data} onRefresh={() => loadData()} notify={notify} />
                  )}
                  {tab.id === 'manage' && (
                    <ManagePage data={data} onRefresh={() => loadData()} notify={notify} />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Clean Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-2xl px-4 py-3 text-xs font-semibold shadow-lg backdrop-blur-xl transition ${
            toast.type === 'error'
              ? 'bg-rose-600 text-white'
              : 'bg-slate-900 text-white'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
