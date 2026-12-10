import React from "react";
import {
  ChartBarIcon,
  ArrowsRightLeftIcon,
  BoltIcon,
  DocumentTextIcon,
  ClockIcon,
  UserCircleIcon,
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
  { id: "simulator", icon: ArrowsRightLeftIcon, activeIcon: ArrowsRightLeftSolidIcon, label: "Simulador", mobileLabel: "Simular" },
  { id: "sessions", icon: BoltIcon, activeIcon: BoltSolidIcon, label: "Arbitrajes", mobileLabel: "Arbitrajes" },
  { id: "operations", icon: DocumentTextIcon, activeIcon: DocumentTextSolidIcon, label: "Operaciones", mobileLabel: "Registrar" },
  { id: "history", icon: ClockIcon, activeIcon: ClockSolidIcon, label: "Historial", mobileLabel: "Historial" },
  { id: "profile", icon: UserCircleIcon, activeIcon: UserCircleSolidIcon, label: "Perfil", mobileLabel: "Perfil" },
];

const NavigationBar = ({ activeTab, onTabChange }) => (
  <nav aria-label="Navegación principal" className="jjx-nav">
    <div className="jjx-nav-inner">
      <span className="jjx-nav-brand" aria-hidden="true">
        <img src={`${process.env.PUBLIC_URL}/jjxcapital-mark.svg`} alt="" />
        <span>JJXCAPITAL</span>
      </span>
      <div className="jjx-nav-tabs">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = isActive ? tab.activeIcon : tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              aria-label={tab.label}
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
      <span className="jjx-nav-status" aria-hidden="true">
        <span className="jjx-nav-status-dot" /> APIs en solo lectura
      </span>
    </div>
  </nav>
);

export default NavigationBar;
