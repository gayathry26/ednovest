import { useEffect, useState } from 'react';
import api from '../api.js';

/**
 * Small data hook: fetches `url` (with params) and exposes { data, loading, error, reload }.
 * Pass url = null to skip.
 */
export function useFetch(url, params, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!url) {
      setData(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError('');
    api
      .get(url, { params })
      .then((res) => alive && setData(res.data))
      .catch((err) => alive && setError(err?.response?.data?.error || err.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, JSON.stringify(params || {}), tick, ...deps]);

  return { data, loading, error, reload: () => setTick((t) => t + 1) };
}
