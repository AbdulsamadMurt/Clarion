import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckSquare,
  Database,
  LayoutDashboard,
  Menu,
  Moon,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import { HitlReviewWorkspace } from './components/HitlReviewWorkspace';
import { IngestWorkspace } from './components/IngestWorkspace';
import { InsightsReportsWorkspace } from './components/InsightsReportsWorkspace';
import { OverviewDashboard } from './components/OverviewDashboard';
import type { DataFormat, DatasetDetail, DatasetSummary, OverviewAnalytics } from './types/data';

type NavTab = 'overview' | 'ingest' | 'review' | 'insights';
type ThemeMode = 'light' | 'dark';

interface SampleMeta {
  key: string;
  title: string;
  subtitle: string;
  format: DataFormat;
  filename: string;
  rowCount: number;
  columnCount: number;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ingest', label: 'Ingest & Profile', icon: Upload },
  { id: 'review', label: 'Clean & HITL Review', icon: CheckSquare },
  { id: 'insights', label: 'Insights & Reports', icon: BarChart3 },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('clarion_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    }
    return 'light';
  });

  const [overview, setOverview] = useState<OverviewAnalytics | null>(null);
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [samples, setSamples] = useState<SampleMeta[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string | null>(null);
  const [activeDataset, setActiveDataset] = useState<DatasetDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('clarion_theme', theme);
  }, [theme]);

  const refreshWorkspace = useCallback(
    async (preferredId?: string) => {
      try {
        const [ovRes, dsRes, smpRes] = await Promise.all([
          fetch('/api/overview'),
          fetch('/api/datasets'),
          fetch('/api/samples'),
        ]);

        if (ovRes.ok) {
          setOverview(await ovRes.json());
        }
        if (smpRes.ok) {
          setSamples(await smpRes.json());
        }
        if (dsRes.ok) {
          const list = (await dsRes.json()) as DatasetSummary[];
          setDatasets(list);
          const targetId =
            preferredId ??
            (list.some((d) => d.id === activeDatasetId) ? activeDatasetId : list[0]?.id ?? null);
          if (targetId) {
            setActiveDatasetId(targetId);
            const detailRes = await fetch(`/api/datasets/${targetId}`);
            if (detailRes.ok) {
              setActiveDataset(await detailRes.json());
            }
          } else {
            setActiveDatasetId(null);
            setActiveDataset(null);
          }
        }
      } finally {
        setLoading(false);
      }
    },
    [activeDatasetId]
  );

  useEffect(() => {
    void refreshWorkspace();
  }, []);

  const handleSelectDataset = async (id: string, targetTab?: NavTab) => {
    setActiveDatasetId(id);
    if (targetTab) setActiveTab(targetTab);
    const res = await fetch(`/api/datasets/${id}`);
    if (res.ok) {
      setActiveDataset(await res.json());
    }
  };

  const handleDeleteDataset = async (id: string) => {
    const res = await fetch(`/api/datasets/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await refreshWorkspace(activeDatasetId === id ? undefined : activeDatasetId ?? undefined);
    }
  };

  const handleDatasetUpdated = async (updated: DatasetDetail) => {
    setActiveDataset(updated);
    setActiveDatasetId(updated.id);
    const [ovRes, dsRes] = await Promise.all([fetch('/api/overview'), fetch('/api/datasets')]);
    if (ovRes.ok) setOverview(await ovRes.json());
    if (dsRes.ok) setDatasets(await dsRes.json());
  };

  const handleIngestSuccess = async (dataset: DatasetDetail) => {
    await handleDatasetUpdated(dataset);
    setActiveTab('review');
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
        <span className="text-lg font-display font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0">
          Clarion
        </span>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full px-3.5 py-2.5 rounded-md text-xs font-medium flex items-center justify-between transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                  : 'text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'review' && (overview?.pendingHitlTotal ?? 0) > 0 && (
                <span
                  className={`font-mono tabular-nums text-[11px] font-semibold ${
                    isActive
                      ? 'text-amber-300 dark:text-amber-600'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {overview?.pendingHitlTotal}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Dataset & Theme Switcher */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            <span>Active Dataset</span>
          </div>
          <select
            value={activeDatasetId ?? ''}
            onChange={(e) => {
              if (e.target.value) void handleSelectDataset(e.target.value);
            }}
            className="w-full px-2.5 py-2 text-xs text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded focus:outline-none focus:border-slate-900 dark:focus:border-white"
          >
            {datasets.length === 0 ? (
              <option value="">No datasets loaded</option>
            ) : (
              datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Appearance Theme
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>White</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`py-1.5 px-2 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                theme === 'dark'
                  ? 'bg-slate-950 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-white flex transition-colors">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 shrink-0">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 z-10">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation"
              className="absolute top-4 right-4 p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 truncate">
              <span className="font-medium text-slate-600 dark:text-slate-400">Workspace</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-950 dark:text-white">{activeNavLabel}</span>
              {activeDataset && (activeTab === 'review' || activeTab === 'insights') && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="truncate max-w-[220px] text-slate-900 dark:text-white font-semibold">
                    {activeDataset.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ingest')}
              className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ingest Dataset
            </button>
          </div>
        </header>

        <main className="flex-1 px-6 py-8 max-w-[1240px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewDashboard
              overview={overview}
              datasets={datasets}
              loading={loading}
              onSelectDataset={(id, target) => void handleSelectDataset(id, target)}
              onDeleteDataset={(id) => void handleDeleteDataset(id)}
              onNavigateIngest={() => setActiveTab('ingest')}
            />
          )}

          {activeTab === 'ingest' && (
            <IngestWorkspace
              samples={samples}
              onIngestSuccess={(ds) => void handleIngestSuccess(ds)}
            />
          )}

          {activeTab === 'review' && (
            <HitlReviewWorkspace
              dataset={activeDataset}
              onDatasetUpdated={(ds) => void handleDatasetUpdated(ds)}
              onNavigateInsights={() => setActiveTab('insights')}
            />
          )}

          {activeTab === 'insights' && (
            <InsightsReportsWorkspace
              dataset={activeDataset}
              onDatasetUpdated={(ds) => void handleDatasetUpdated(ds)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
