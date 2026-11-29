'use client';

import { useEffect, useRef, useCallback } from 'react';

export interface ModuleActionHandlers {
  onAction?: (action: string) => void;
  onTab?: (tab: string) => void;
  onFilter?: (filter: string) => void;
  onView?: (view: string) => void;
  onMetric?: (metric: string) => void;
}

/**
 * Universal hook that synchronizes URL search params (e.g. ?action=new, ?tab=leaves)
 * and feature card clicks with the component's internal state.
 */
export function useModuleAction(handlers: ModuleActionHandlers) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const evaluate = useCallback(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const tab = params.get('tab');
    const filter = params.get('filter');
    const view = params.get('view');
    const metric = params.get('metric');

    if (action && handlersRef.current.onAction) handlersRef.current.onAction(action);
    if (tab && handlersRef.current.onTab) handlersRef.current.onTab(tab);
    if (filter && handlersRef.current.onFilter) handlersRef.current.onFilter(filter);
    if (view && handlersRef.current.onView) handlersRef.current.onView(view);
    if (metric && handlersRef.current.onMetric) handlersRef.current.onMetric(metric);
  }, []);

  useEffect(() => {
    // Run on initial mount
    evaluate();

    // Listen to browser navigation (back/forward)
    window.addEventListener('popstate', evaluate);

    // Listen to direct feature card clicks
    const handleCustomEvent = (e: any) => {
      const detail = e.detail || {};
      if (detail.action && handlersRef.current.onAction) handlersRef.current.onAction(detail.action);
      if (detail.tab && handlersRef.current.onTab) handlersRef.current.onTab(detail.tab);
      if (detail.filter && handlersRef.current.onFilter) handlersRef.current.onFilter(detail.filter);
      if (detail.view && handlersRef.current.onView) handlersRef.current.onView(detail.view);
      if (detail.metric && handlersRef.current.onMetric) handlersRef.current.onMetric(detail.metric);
    };

    window.addEventListener('edvonest:module-action' as any, handleCustomEvent);

    return () => {
      window.removeEventListener('popstate', evaluate);
      window.removeEventListener('edvonest:module-action' as any, handleCustomEvent);
    };
  }, [evaluate]);
}
