import React from 'react';
import { Icon } from './hf/Primitives';
import { ReviewerVerdictModel } from '../lib/reviewerViewModel';

interface ReviewerVerdictCardProps {
  model: ReviewerVerdictModel;
  onInspect: () => void;
  onRetry: () => void;
  busy?: boolean;
}

export const ReviewerVerdictCard: React.FC<ReviewerVerdictCardProps> = ({ model, onInspect, onRetry, busy = false }) => {
  const onAction = model.action === 'inspect' ? onInspect : model.action === 'retry' ? onRetry : undefined;

  return (
    <article className={`hf-verdict-card hf-verdict-card--${model.tone}`} aria-live="polite" aria-labelledby="reviewer-verdict-title">
      <div className="hf-verdict-card__topline">
        <span className="hf-eyebrow"><Icon name="target" size={13} /> {model.eyebrow}</span>
        <span className="hf-verdict-card__state">{model.state}</span>
      </div>
      <div className="hf-verdict-card__body">
        <div className="hf-verdict-card__copy">
          <h3 id="reviewer-verdict-title">{model.title}</h3>
          <p>{model.summary}</p>
        </div>
        {onAction && (
          <button type="button" className="hf-btn hf-btn--primary hf-verdict-card__action" onClick={onAction} disabled={busy}>
            {model.actionLabel}<Icon name="arrowUpRight" size={14} />
          </button>
        )}
      </div>
      <div className="hf-verdict-card__delta" aria-label="Before and after condition comparison">
        <div className="hf-verdict-card__value">
          <small>Before · registered baseline</small>
          <strong>{model.beforeValue}</strong>
        </div>
        <span className="hf-verdict-card__arrow" aria-hidden="true">→</span>
        <div className="hf-verdict-card__value hf-verdict-card__value--after">
          <small>After · requested work</small>
          <strong>{model.afterValue}</strong>
        </div>
      </div>
      <footer className="hf-verdict-card__footer">
        <span><Icon name="evidence" size={13} /> {model.sourceLabel}</span>
        <span>Human review required · no safety clearance</span>
      </footer>
    </article>
  );
};
