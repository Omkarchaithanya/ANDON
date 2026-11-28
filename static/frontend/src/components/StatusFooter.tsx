import React from 'react';

export const StatusFooter: React.FC = () => {
  return (
    <footer className="andon-status-footer" role="contentinfo">
      <div className="footer-left">
        <span className="footer-powered">
          ANDON • Evidence based change review <span className="footer-separator">·</span> Physical telemetry is not connected
        </span>
      </div>
    </footer>
  );
};
