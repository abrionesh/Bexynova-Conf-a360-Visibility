import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  ScanSearch,
  ListChecks,
  Star,
  Inbox,
  CalendarDays,
  Layers,
  Plus,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';
import { BusinessWorkspace, NavSection } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeCount?: number;
}

interface NavigationProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  workspaces: BusinessWorkspace[];
  activeWorkspaceId: string;
  onSelectWorkspace: (id: string) => void;
  onStartNewDiagnosis: () => void;
  pendingLeadsCount: number;
  pendingReviewsCount: number;
}

export const NavigationShell: React.FC<
  NavigationProps & { children: React.ReactNode }
> = ({
  activeSection,
  onSelectSection,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onStartNewDiagnosis,
  pendingLeadsCount,
  pendingReviewsCount,
  children,
}) => {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const activeWorkspace =
    workspaces.find((w) => w.profile.id === activeWorkspaceId) ?? workspaces[0];

  const navItems: NavItem[] = [
    { id: 'resultados', label: 'Panel de resultados', shortLabel: 'Resultados', icon: BarChart3 },
    { id: 'diagnostico', label: 'Diagnóstico 360', shortLabel: 'Escáner', icon: ScanSearch },
    { id: 'conexiones', label: 'Google e Instagram', shortLabel: 'Fichas', icon: Building2 },
    { id: 'plan', label: 'Plan 30 / 60 / 90', shortLabel: 'Plan', icon: ListChecks },
    {
      id: 'reputacion',
      label: 'Reputación asistida',
      shortLabel: 'Reseñas',
      icon: Star,
      badgeCount: pendingReviewsCount,
    },
    {
      id: 'bandeja',
      label: 'Bandeja única',
      shortLabel: 'Bandeja',
      icon: Inbox,
      badgeCount: pendingLeadsCount,
    },
    { id: 'contenido', label: 'Contenido y calendario', shortLabel: 'Calendario', icon: CalendarDays },
    { id: 'planes', label: 'Planes y ecosistema', shortLabel: 'Planes', icon: Layers },
  ];

  const mobileBottomItems = [
    navItems[0], // Resultados
    navItems[1], // Escáner
    navItems[2], // Fichas (Google & IG)
    navItems[4], // Reseñas
    navItems[6], // Calendario
  ];

  const activeNav = navItems.find((i) => i.id === activeSection) ?? navItems[0];

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    setMobileDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-blue-700 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none" aria-hidden="true">
              <circle
                cx="16"
                cy="16"
                r="10"
                stroke="#FFFFFF"
                strokeWidth="2.5"
                strokeDasharray="46 14"
                strokeLinecap="round"
              />
              <circle cx="16" cy="16" r="3" fill="#FFFFFF" />
            </svg>
          </div>
          <div className="min-w-0">
            <span className="block font-display text-sm font-bold tracking-tight text-slate-900 truncate">
              Bexynova Confía360
            </span>
            <span className="block text-[11px] font-medium text-slate-500 truncate">
              Visibility
            </span>
          </div>
        </div>

        {/* Business Switcher */}
        <div className="px-4 py-4 border-b border-slate-100">
          <label htmlFor="workspace-select" className="block text-[11px] font-medium text-slate-500 mb-1.5">
            Negocio activo
          </label>
          <div className="relative">
            <select
              id="workspace-select"
              value={activeWorkspace.profile.id}
              onChange={(e) => {
                setAvatarFailed(false);
                onSelectWorkspace(e.target.value);
              }}
              className="w-full appearance-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 pr-8 text-xs font-semibold text-slate-900 focus:border-blue-700 focus:bg-white focus:outline-none cursor-pointer"
            >
              {workspaces.map((w) => (
                <option key={w.profile.id} value={w.profile.id}>
                  {w.profile.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <p className="mt-1.5 text-xs text-slate-500 truncate">
            {activeWorkspace.profile.city} · {activeWorkspace.profile.sector}
          </p>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Navegación principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 min-h-[42px] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-50 text-blue-800 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-700' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badgeCount && item.badgeCount > 0 ? (
                  <span className="font-mono-tabular text-xs font-semibold text-blue-700 shrink-0">
                    {item.badgeCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Owner Footer */}
        <div className="p-4 border-t border-slate-200 flex items-center gap-3">
          {activeWorkspace.profile.ownerAvatarUrl && !avatarFailed ? (
            <img
              src={activeWorkspace.profile.ownerAvatarUrl}
              alt={activeWorkspace.profile.ownerName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center text-xs font-semibold shrink-0">
              {activeWorkspace.profile.ownerName
                .split(' ')
                .slice(0, 2)
                .map((n) => n[0])
                .join('')}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {activeWorkspace.profile.ownerName}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Puntuación {activeWorkspace.diagnosis.overallScore}/100
            </p>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Bar Contract: 3 clean zones */}
        <header className="no-print sticky top-0 z-20 h-14 lg:h-16 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 lg:gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0 flex items-center gap-2 text-sm">
              <span className="font-display font-bold text-slate-900 whitespace-nowrap truncate lg:hidden">
                Bexynova Confía360 Visibility
              </span>
              <span className="hidden lg:inline text-slate-500 whitespace-nowrap">
                Bexynova Confía360 Visibility
              </span>
              <span className="hidden lg:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="hidden lg:inline font-semibold text-slate-900 whitespace-nowrap">
                {activeNav.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onStartNewDiagnosis}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3.5 lg:px-4 py-2 min-h-[40px] text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nuevo diagnóstico</span>
              <span className="sm:hidden">Escáner</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (5 thumb-zone items) */}
      <nav
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
        aria-label="Navegación móvil"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`relative flex flex-col items-center justify-center min-h-[44px] py-1 cursor-pointer ${
                isActive ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium tracking-tight mt-0.5 whitespace-nowrap">
                {item.shortLabel}
              </span>
              {item.badgeCount && item.badgeCount > 0 ? (
                <span className="absolute top-1 right-3 text-[10px] font-mono-tabular font-bold text-blue-700">
                  {item.badgeCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Mobile Drawer for switching business & accessing Content/Plans */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white h-full shadow-xl flex flex-col z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-sm font-bold text-slate-900">
                Bexynova Confía360 Visibility
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Cerrar menú"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-100">
              <label htmlFor="mobile-workspace-select" className="block text-xs font-medium text-slate-500 mb-1.5">
                Negocio activo
              </label>
              <select
                id="mobile-workspace-select"
                value={activeWorkspace.profile.id}
                onChange={(e) => {
                  onSelectWorkspace(e.target.value);
                  setMobileDrawerOpen(false);
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-900"
              >
                {workspaces.map((w) => (
                  <option key={w.profile.id} value={w.profile.id}>
                    {w.profile.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center justify-between rounded-lg px-3 py-3 min-h-[44px] text-sm font-medium cursor-pointer ${
                      isActive ? 'bg-blue-50 text-blue-800 font-semibold' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badgeCount && item.badgeCount > 0 ? (
                      <span className="font-mono-tabular text-xs font-semibold text-blue-700">
                        {item.badgeCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
