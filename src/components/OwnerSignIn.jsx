import React, { useState, useEffect } from 'react';
import { ShieldCheck, Delete, Fingerprint } from 'lucide-react';
import { useI18n, LanguageSwitcher } from '../i18n';

const OWNER_PIN = '0000';

export default function OwnerSignIn({ onSuccess }) {
  const { t } = useI18n();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const bioEnabled = localStorage.getItem('zyron_admin_bio') !== '0';
  const hasNativeBio = Boolean(
    typeof window !== 'undefined' &&
      window.ZyronBio &&
      (typeof window.ZyronBio.isAvailable !== 'function' || window.ZyronBio.isAvailable())
  );

  function triggerBiometric() {
    if (!window.ZyronBio) {
      setError('Fingerprint available in Zyron Android app');
      return;
    }
    window.__onZyronBioResult = (ok) => {
      if (ok) {
        localStorage.setItem('zyron_admin_auth', '1');
        onSuccess();
      } else {
        setError('Fingerprint not recognized');
      }
    };
    window.ZyronBio.authenticate('Zyron Owner Access', 'Verify fingerprint to unlock Admin');
  }

  useEffect(() => {
    if (bioEnabled && hasNativeBio) {
      const t = setTimeout(() => triggerBiometric(), 250);
      return () => clearTimeout(t);
    }
  }, []);

  function handleDigit(d) {
    if (pin.length >= 4) return;
    const next = pin + d;
    setPin(next);
    setError('');
    if (next.length === 4) {
      if (next === OWNER_PIN) {
        localStorage.setItem('zyron_admin_auth', '1');
        onSuccess();
      } else {
        setTimeout(() => {
          setPin('');
          setError(t('invalid_passcode'));
        }, 180);
      }
    }
  }

  function handleBackspace() {
    setPin((p) => p.slice(0, -1));
    setError('');
  }

  return (
    <div className="min-h-screen w-full bg-gradient-to-b from-[#FFFFFF] via-[#F9F9FB] to-[#F0F1F5] flex items-center justify-center px-5 py-8">
      <div className="w-full max-w-sm rounded-[36px] border border-black/[0.06] bg-white/90 p-7 shadow-[0_24px_64px_rgba(0,0,0,0.06)] backdrop-blur-2xl space-y-6">
        <div className="flex justify-center">
          <LanguageSwitcher compact />
        </div>

        {/* Luxury Crest */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 text-white shadow-lg shadow-slate-900/15 ring-1 ring-amber-400/30">
            <span className="text-xl font-semibold tracking-tight">Z</span>
          </div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-600">
            {t('exec_label')}
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t('owner_access')}</h1>
          <p className="text-xs text-slate-500 leading-relaxed">{t('owner_sub')}</p>
        </div>

        {/* 4-Dot Passcode Indicator */}
        <div className="space-y-2">
          <div className="flex items-center justify-center gap-4">
            {[0, 1, 2, 3].map((i) => {
              const filled = i < pin.length;
              return (
                <div
                  key={i}
                  className={`h-3.5 w-3.5 rounded-full transition-all duration-150 ${
                    error
                      ? 'bg-rose-500 scale-110'
                      : filled
                      ? 'bg-slate-900 scale-110'
                      : 'bg-slate-200'
                  }`}
                />
              );
            })}
          </div>
          <div className="h-4 text-center text-[11px] font-medium text-rose-600">{error}</div>
        </div>

        {/* Tactile Luxury Keypad + Fingerprint */}
        <div className="grid grid-cols-3 gap-3 px-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F5F5F7] text-xl font-medium text-slate-900 transition active:scale-95 active:bg-slate-200 hover:bg-slate-200/70"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={triggerBiometric}
            title="Unlock with Fingerprint"
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full transition active:scale-95 ${
              bioEnabled
                ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                : 'bg-[#F5F5F7] text-slate-400'
            }`}
          >
            <Fingerprint className="h-6 w-6" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F5F5F7] text-xl font-medium text-slate-900 transition active:scale-95 active:bg-slate-200 hover:bg-slate-200/70"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-slate-500 transition active:scale-95 hover:bg-[#F5F5F7]"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-center gap-1.5 pt-1 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>{t('protected_access')}</span>
        </div>
      </div>
    </div>
  );
}
