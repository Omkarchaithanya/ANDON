import React from 'react';
import { Screen } from '../types';

export const PageHeader: React.FC<{ currentScreen: Screen; onSelectScreen: (screen: Screen) => void; global?: boolean }> = ({ currentScreen, onSelectScreen, global }) => {
  const items: [Screen, string][] = global ? [[Screen.CHANGE_LENS, 'Facility overview'], [Screen.ADMINISTRATION, 'Administration']] : [
    [Screen.CHANGE_LENS, 'Overview'], [Screen.EVIDENCE_REDLINE, 'Evidence'], [Screen.REVIEW_PACKAGE, 'Review'], [Screen.DECISION_HISTORY, 'History'], [Screen.SITE_REGISTRY, 'Registry'], [Screen.ADMINISTRATION, 'Settings'],
  ];
  return <header className="rc-topbar"><strong>ANDON / OPERATIONS</strong><nav aria-label="Workspace navigation">{items.map(([screen, label]) => <button key={screen} aria-current={currentScreen === screen ? 'page' : undefined} onClick={() => onSelectScreen(screen)}>{label}</button>)}</nav></header>;
};
