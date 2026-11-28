import React from 'react';
import { Screen } from '../types';
import { Icon } from './hf/Primitives';

const TITLES: Record<Screen, string> = {
  [Screen.CHANGE_LENS]: 'Operations overview',
  [Screen.EVIDENCE_REDLINE]: 'Evidence review',
  [Screen.REVIEW_PACKAGE]: 'Review package',
  [Screen.DECISION_HISTORY]: 'Decision history',
  [Screen.SITE_REGISTRY]: 'Site registry',
  [Screen.ADMINISTRATION]: 'Settings',
};

export const PageHeader: React.FC<{ currentScreen: Screen; onSelectScreen: (screen: Screen) => void; global?: boolean }> = ({ currentScreen, onSelectScreen, global }) => {
  const items: [Screen, string][] = global
    ? [[Screen.CHANGE_LENS, 'Facility overview'], [Screen.DECISION_HISTORY, 'History'], [Screen.ADMINISTRATION, 'Settings']]
    : [[Screen.CHANGE_LENS, 'Overview'], [Screen.EVIDENCE_REDLINE, 'Evidence'], [Screen.REVIEW_PACKAGE, 'Review'], [Screen.DECISION_HISTORY, 'History'], [Screen.SITE_REGISTRY, 'Registry'], [Screen.ADMINISTRATION, 'Settings']];
  return (
    <header className="hf-topbar">
      <div className="hf-topbar__title">
        <span className="hf-topbar__brand">ANDON</span>
        <span className="hf-topbar__sep">/</span>
        <strong>{global && currentScreen === Screen.CHANGE_LENS ? 'Facility overview' : TITLES[currentScreen]}</strong>
      </div>
      <nav aria-label="Workspace navigation" className="hf-topbar__nav">
        {items.map(([screen, label]) => (
          <button key={screen} type="button" aria-current={currentScreen === screen ? 'page' : undefined} onClick={() => onSelectScreen(screen)}>{label}</button>
        ))}
      </nav>
      <span className="hf-topbar__status" title="ANDON reviews documented evidence; it does not read robot telemetry."><Icon name="wifiOff" size={14} />Telemetry not connected</span>
    </header>
  );
};
