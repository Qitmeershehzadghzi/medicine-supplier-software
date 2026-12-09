import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const ProfileContext = createContext(null);
export const defaultLogo = '/pharmadistro.svg';

export function BusinessProfileProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('loading');

  async function refresh(signal) {
    try {
      const { data } = await api.get('/business-profile', { signal });
      setProfile(data.data);
      setStatus('ready');
    } catch {
      if (!signal?.aborted) setStatus('error');
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    return () => controller.abort();
  }, []);

  async function save(values) {
    const { data } = await api.put('/business-profile', values);
    setProfile(data.data);
    setStatus('ready');
  }

  return <ProfileContext.Provider value={{ profile, status, save, refresh }}>{children}</ProfileContext.Provider>;
}

export function useBusinessProfile() {
  return useContext(ProfileContext);
}
