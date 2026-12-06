import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';

export interface AuthUser {
  id: number;
  full_name: string;
  phone: string;
  email: string | null;
  role: 'donor' | 'patient' | 'admin';
  account_mode?: 'donor' | 'finder' | 'donor_finder' | 'admin';
}

export interface DonorProfile {
  id: number;
  user_id: number;
  full_name: string;
  blood_group: string;
  phone: string;
  whatsapp: string;
  facebook_url: string | null;
  division: string;
  district: string;
  upazila: string;
  area: string;
  full_address_private: string;
  latitude: number;
  longitude: number;
  last_donation_date: string | null;
  donation_type: 'free' | 'compensated';
  availability: 'available' | 'unavailable';
  public_consent: number;
  is_verified: number;
}

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  donor: DonorProfile | null;
  loading: boolean;
  setSession: (token: string, user: AuthUser, donor?: DonorProfile | null) => void;
  refreshMe: () => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem('bloodlink_token')
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [donor, setDonor] = useState<DonorProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(token));

  const setSession = (
    nextToken: string,
    nextUser: AuthUser,
    nextDonor: DonorProfile | null = null
  ) => {
    localStorage.setItem('bloodlink_token', nextToken);
    setToken(nextToken);
    setUser(nextUser);
    setDonor(nextDonor);
  };

  const logout = () => {
    localStorage.removeItem('bloodlink_token');
    setToken(null);
    setUser(null);
    setDonor(null);
  };

  const refreshMe = async () => {
    const activeToken = localStorage.getItem('bloodlink_token');
    if (!activeToken) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: AuthUser; donor: DonorProfile | null }>(
        '/auth/me'
      );
      setUser(data.user);
      setDonor(data.donor ?? null);
    } catch {
      logout();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshMe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider
      value={{ token, user, donor, loading, setSession, refreshMe, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
