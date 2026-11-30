import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);

export function SessionProvider({ children }) {
  const [merchant, setMerchant] = useState(undefined); // undefined = loading, null = logged out
  const [config, setConfig] = useState({ trialDays: 14, priceCents: 2000 });

  useEffect(() => {
    api('/auth/me').then((d) => setMerchant(d.merchant || null)).catch(() => setMerchant(null));
    api('/public/config').then(setConfig).catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setMerchant(null);
  }, []);

  return <Ctx.Provider value={{ merchant, setMerchant, logout, config }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);

export function subscriptionInfo(merchant) {
  const s = merchant?.subscription || {};
  const daysLeft = s.trialEndsAt ? Math.max(0, Math.ceil((new Date(s.trialEndsAt) - Date.now()) / 86400_000)) : 0;
  const live = s.status === 'active' || s.status === 'past_due' || (s.status === 'trialing' && daysLeft > 0);
  // Payment method saved on a Stripe subscription (or demo): Stripe charges automatically each month
  const subscribed = (!!s.stripeSubscriptionId || !!s.demo) && ['active', 'trialing', 'past_due'].includes(s.status);
  return { ...s, daysLeft, live, subscribed };
}
