import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import type { AppSettings, ReminderCounts } from '../types';
import { useAuth } from './AuthContext';

const DEFAULT_SETTINGS: AppSettings = {
  organizationName: 'LoanFlow Finance',
  currencySymbol: '₹',
  currencyCode: 'INR',
  reminderDaysBefore: 2,
  defaultInterestRate: 10,
  defaultInterestMethod: 'flat',
  defaultRateBasis: 'per_cycle',
  defaultCycleUnit: 'week',
  defaultCycleInterval: 1,
  defaultInstallmentCount: 10,
};

interface SettingsContextValue {
  settings: AppSettings;
  reminderCounts: ReminderCounts;
  refreshSettings: () => Promise<void>;
  refreshReminderCounts: () => Promise<void>;
  setSettings: (s: AppSettings) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { admin } = useAuth();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [reminderCounts, setReminderCounts] = useState<ReminderCounts>({
    overdue: 0,
    dueToday: 0,
    dueSoon: 0,
    total: 0,
  });

  const refreshSettings = useCallback(async () => {
    try {
      const data = await api.get<{ settings: AppSettings }>('/settings');
      setSettings(data.settings);
    } catch {
      // ignore if logged out
    }
  }, []);

  const refreshReminderCounts = useCallback(async () => {
    try {
      const data = await api.get<{ counts: ReminderCounts }>('/reminders?status=active');
      setReminderCounts(data.counts);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (admin) {
      void refreshSettings();
      void refreshReminderCounts();
    }
  }, [admin, refreshSettings, refreshReminderCounts]);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        reminderCounts,
        refreshSettings,
        refreshReminderCounts,
        setSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
