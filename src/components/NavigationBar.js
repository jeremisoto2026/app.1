import React from "react";
import {
  ChartBarIcon,
  ArrowsRightLeftIcon,
  BoltIcon,
  DocumentTextIcon,
  ClockIcon,
  UserCircleIcon,
  ChevronDoubleLeftIcon,
  ShieldCheckIcon,
  SunIcon,
  MoonIcon,
} from "@heroicons/react/24/outline";
import {
  ChartBarIcon as ChartBarSolidIcon,
  ArrowsRightLeftIcon as ArrowsRightLeftSolidIcon,
  BoltIcon as BoltSolidIcon,
  DocumentTextIcon as DocumentTextSolidIcon,
  ClockIcon as ClockSolidIcon,
  UserCircleIcon as UserCircleSolidIcon,
} from "@heroicons/react/24/solid";

const tabs = [
  { id: "dashboard", icon: ChartBarIcon, activeIcon: ChartBarSolidIcon, label: "Resumen", mobileLabel: "Inicio" },
  { id: "operations", icon: DocumentTextIcon, activeIcon: DocumentTextSolidIcon, label: "Registrar", mobileLabel: "Registrar" },
  { id: "history", icon: ClockIcon, activeIcon: ClockSolidIcon, label: "Historial", mobileLabel: "Historial" },
  { id: "sessions", icon: BoltIcon, activeIcon: BoltSolidIcon, label: "Arbitrajes", mobileLabel: "Arbitrajes" },
  { id: "simulator", icon: ArrowsRightLeftIcon, activeIcon: ArrowsRightLeftSolidIcon, label: "Simulador", mobileLabel: "Simular" },
  { id: "profile", icon: UserCircleIcon, activeIcon: UserCircleSolidIcon, label: "Perfil", mobileLabel: "Perfil" },
];

const NavigationBar = ({ activeTab, onTabChange, collapsed = false, onToggleCollapsed, theme, onToggleTheme }) => {
  const themeLabel = theme === "dark" ? "Tema claro" : "Tema oscuro";
  const ThemeIcon = theme === "dark" ? SunIcon : MoonIcon;
  const activeIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTab));

  return (
    <nav
      aria-label="Navegación principal"
      className={"jjx-nav" + (collapsed ? " is-collapsed" : "")}
      style={{ "--nav-index": activeIndex, "--nav-count": tabs.length }}
    >
      <div className="jjx-nav-inner">
        <span className="jjx-nav-brand" aria-hidden="true">
          <span className="jjx-nav-brand-mark">
            <img src={`${process.env.PUBLIC_URL}/jjxcapital-mark.svg`} alt="" />
          </span>
          <span className="jjx-nav-brand-name">JJX<span className="jjx-brand-dim">CAPITAL</span></span>
        </span>

        <span className="jjx-nav-section" aria-hidden="true">Menú</span>

        <div className="jjx-nav-tabs">
          <span className="jjx-nav-indicator" aria-hidden="true" />
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = isActive ? tab.activeIcon : tab.icon;

            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? "page" : undefined}
                aria-label={tab.label}
                title={collapsed ? tab.label : undefined}
                onClick={() => onTabChange(tab.id)}
                className={"jjx-nav-tab" + (isActive ? " is-active" : "")}
              >
                <Icon className="jjx-nav-icon" aria-hidden="true" />
                <span className="jjx-nav-label jjx-nav-label-mobile">{tab.mobileLabel}</span>
                <span className="jjx-nav-label jjx-nav-label-desktop">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="jjx-nav-foot">
          <span className="jjx-nav-status" aria-hidden="true">
            <ShieldCheckIcon />
            <span>
              <strong>APIs en solo lectura</strong>
              <small>Sin acceso a tus fondos</small>
            </span>
          </span>
          {onToggleTheme && (
            <button type="button" className="jjx-nav-collapse jjx-nav-theme" onClick={onToggleTheme} aria-label={themeLabel} title={themeLabel}>
              <ThemeIcon aria-hidden="true" />
              <span>{themeLabel}</span>
            </button>
          )}
          {onToggleCollapsed && (
            <button
              type="button"
              className="jjx-nav-collapse"
              onClick={onToggleCollapsed}
              aria-expanded={!collapsed}
              title={collapsed ? "Expandir menú" : "Contraer menú"}
            >
              <ChevronDoubleLeftIcon aria-hidden="true" />
              <span>{collapsed ? "Expandir menú" : "Contraer menú"}</span>
            </button>
          )}
        </div>
      </div>
    </nav>
  );
};

export default NavigationBar;
