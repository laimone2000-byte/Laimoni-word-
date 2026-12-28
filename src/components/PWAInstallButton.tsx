import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

type DeviceTab = 'android' | 'ios' | 'desktop';

function detectInitialTab(isIOS: boolean): DeviceTab {
  if (isIOS) return 'ios';
  if (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) return 'android';
  return 'desktop';
}

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeDevice, setActiveDevice] = useState<DeviceTab>(() => detectInitialTab(isIOS));

  // Hide automatically when already running as an installed standalone app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setActiveDevice(detectInitialTab(isIOS));
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-paper bg-transparent px-3 text-xs font-medium hover:bg-[var(--paper-subtle)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="تثبيت التطبيق على الهاتف أو الحاسوب"
      >
        <Download className="w-3.5 h-3.5 text-accent shrink-0" />
        <span>تثبيت</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4 backdrop-blur-[2px]"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="surface-paper w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-6 pb-safe shadow-2xl animate-sheet-up sm:animate-panel-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold">تثبيت TapWord على جهازك</h3>
                <p className="text-xs text-muted mt-0.5">
                  يعمل كتطبيق مستقل بنافذة خاصة وأيقونة على الشاشة الرئيسية.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--paper-subtle)] text-muted shrink-0 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl p-1 surface-subtle border border-paper">
              <button
                type="button"
                onClick={() => setActiveDevice('android')}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeDevice === 'android'
                    ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
                    : 'text-muted hover:text-[var(--app-fg)]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>أندرويد</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDevice('ios')}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeDevice === 'ios'
                    ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
                    : 'text-muted hover:text-[var(--app-fg)]'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>آيفون</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveDevice('desktop')}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  activeDevice === 'desktop'
                    ? 'bg-[var(--paper-bg)] text-[var(--app-fg)] shadow-sm'
                    : 'text-muted hover:text-[var(--app-fg)]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>حاسوب</span>
              </button>
            </div>

            <div className="mt-5 text-sm leading-relaxed text-muted">
              {activeDevice === 'android' && (
                <div className="space-y-4">
                  <ol className="space-y-3">
                    <li className="flex items-start gap-2.5">
                      <span className="font-semibold text-[var(--app-fg)] tabular-nums">1.</span>
                      <span>افتح التطبيق في متصفح <strong className="text-[var(--app-fg)]">Chrome</strong> واضغط على القائمة (⋮) بالأعلى.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-semibold text-[var(--app-fg)] tabular-nums">2.</span>
                      <span>اختر <strong className="text-[var(--app-fg)]">تثبيت التطبيق</strong> أو <strong className="text-[var(--app-fg)]">إضافة إلى الشاشة الرئيسية</strong>.</span>
                    </li>
                  </ol>
                  <p className="text-xs leading-relaxed rounded-xl bg-[var(--paper-subtle)] px-3.5 py-2.5">
                    مجهز أيضاً لمتجر Google Play مستقبلاً: بعد نشر التطبيق برابط مباشر يمكنك تحويله إلى حزمة متجر عبر PWABuilder دون إعادة بنائه.
                  </p>
                </div>
              )}

              {activeDevice === 'ios' && (
                <ol className="space-y-3">
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-[var(--app-fg)] tabular-nums">1.</span>
                    <span>
                      اضغط على زر <strong className="text-[var(--app-fg)]">المشاركة</strong>{' '}
                      <Share className="inline w-3.5 h-3.5 mx-0.5 align-text-bottom text-accent" /> في شريط <strong className="text-[var(--app-fg)]">Safari</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-[var(--app-fg)] tabular-nums">2.</span>
                    <span>مرّر للأسفل واضغط على <strong className="text-[var(--app-fg)]">إضافة إلى الشاشة الرئيسية</strong>.</span>
                  </li>
                </ol>
              )}

              {activeDevice === 'desktop' && (
                <ol className="space-y-3">
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-[var(--app-fg)] tabular-nums">1.</span>
                    <span>افتح الرابط في متصفح <strong className="text-[var(--app-fg)]">Chrome</strong> أو <strong className="text-[var(--app-fg)]">Edge</strong>.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-semibold text-[var(--app-fg)] tabular-nums">2.</span>
                    <span>اضغط على أيقونة التثبيت داخل شريط العنوان أعلى اليمين/اليسار (أو من القائمة: <strong className="text-[var(--app-fg)]">تثبيت TapWord</strong>) ليظهر كتطبيق مستقل على سطح المكتب.</span>
                  </li>
                </ol>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-accent text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              حسناً
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>دون اتصال — يمكنك قراءة النصوص والكلمات المحفوظة</span>
    </div>
  );
};
