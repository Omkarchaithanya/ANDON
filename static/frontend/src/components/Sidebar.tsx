import React from 'react';
import { Screen } from '../types';
import { Icon, IconName } from './hf/Primitives';

interface SidebarProps {
  currentScreen: Screen;
  onNavigate: (screen: Screen) => void;
}

const NAV: Array<[Screen, string, IconName]> = [
  [Screen.CHANGE_LENS, 'Overview', 'overview'],
  [Screen.EVIDENCE_REDLINE, 'Evidence review', 'evidence'],
  [Screen.REVIEW_PACKAGE, 'Review package', 'review'],
  [Screen.DECISION_HISTORY, 'Decision history', 'history'],
  [Screen.SITE_REGISTRY, 'Site registry', 'registry'],
  [Screen.ADMINISTRATION, 'Settings', 'settings'],
];

/** Slim vertical icon rail in the Hyperfab console style. */
export const Sidebar: React.FC<SidebarProps> = ({ currentScreen, onNavigate }) => (
  <aside className="hf-rail-nav" aria-label="Main navigation">
    <div className="hf-logo" aria-label="ANDON">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <path d="M3 27 13 3h5L8 27z" fill="#6ee04a" />
        <path d="M15 27l5-12 5 12z" fill="#6ee04a" opacity=".75" />
      </svg>
    </div>
    <nav>
      {NAV.map(([screen, label, icon]) => (
        <button key={screen} type="button" className={`hf-rail-nav__btn ${currentScreen === screen ? 'is-active' : ''}`}
          onClick={() => onNavigate(screen)} aria-current={currentScreen === screen ? 'page' : undefined} aria-label={label} title={label}>
          <Icon name={icon} size={19} />
          <span className="hf-rail-nav__tip">{label}</span>
        </button>
      ))}
    </nav>
    <span className="hf-rail-nav__ver">v1.0</span>
  </aside>
);
