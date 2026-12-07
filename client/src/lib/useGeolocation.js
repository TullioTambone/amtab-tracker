import { useState, useCallback } from 'react';

/** Posizione dell'utente, richiesta solo su azione esplicita. */
export function useGeolocation() {
  const [position, setPosition] = useState(null);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  const locate = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setError('Geolocalizzazione non disponibile');
      return;
    }
    setPending(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setPosition({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy });
        setError(null);
        setPending(false);
      },
      (e) => {
        setError(e.code === 1 ? 'Permesso di posizione negato' : 'Posizione non disponibile');
        setPending(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }, []);

  return { position, error, pending, locate };
}
