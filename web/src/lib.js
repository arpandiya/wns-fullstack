import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

/** GET a path, with reload(). Ignores responses that arrive out of order. */
export function useApi(path) {
  const [state, setState] = useState({ data: null, error: '' });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true;
    api(path).then(
      (data) => live && setState({ data, error: '' }),
      (err) => live && setState({ data: null, error: err.message }),
    );
    return () => { live = false; };
  }, [path, version]);
  return { ...state, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

/** Runs a save/delete, tracking busy and error state. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function useHashRoute() {
  const read = () => window.location.hash.slice(1) || '/';
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

export const money = (cents, currency) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(cents / 100);

export const formatDate = (iso) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const METHODS = { bank_transfer: 'Bank transfer', cash: 'Cash', card: 'Card', other: 'Other' };
