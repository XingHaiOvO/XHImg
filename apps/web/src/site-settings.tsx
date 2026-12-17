import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useData } from './api';

type SiteSettings = {
  title: string;
  description: string;
  logoUrl: string;
  homeBackgroundUrl: string;
  loginBackgroundEnabled: boolean;
  loginBackgroundUrl: string;
};

const SiteSettingsContext = createContext<SiteSettings | undefined>(undefined);

export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const { data, reload } = useData<SiteSettings>('public/settings');
  useEffect(() => {
    const changed = () => void reload();
    window.addEventListener('site-settings', changed);
    return () => window.removeEventListener('site-settings', changed);
  }, [reload]);
  return <SiteSettingsContext.Provider value={data}>{children}</SiteSettingsContext.Provider>;
}

export function useSiteSettings() {
  return useContext(SiteSettingsContext);
}

export function SiteIllustration({ url, preview }: { url?: string; preview?: string }) {
  const [failed, setFailed] = useState(false);
  const custom = url && !failed;
  return (
    <>
      <img
        className="site-illustration"
        src={custom ? url : '/coast.webp'}
        alt={preview ? preview + '预览' : ''}
        onError={custom ? () => setFailed(true) : undefined}
      />
      {preview && failed && (
        <small role="status">暂时无法预览，已显示默认图。新域名需保存后刷新页面。</small>
      )}
    </>
  );
}
