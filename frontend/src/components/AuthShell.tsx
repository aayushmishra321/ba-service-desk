import type { ReactNode } from 'react';
import { BrandLockup, SMART_HOME_IMAGE } from '@/components/brand';
import { Icon, type IconName } from '@/components/icons';

const SERVICES: { label: string; icon: IconName }[] = [
  { label: 'Lighting automation', icon: 'bulb' },
  { label: 'Home theatres', icon: 'monitorPlay' },
  { label: 'Audio systems', icon: 'speaker' },
  { label: 'Motorised curtains', icon: 'curtains' },
];

/** Input and primary-button styles shared by the sign-in, forgot and reset pages. */
export const AUTH_FIELD_CLASS = 'h-[54px] rounded-xl border-line bg-white/75 pl-11 text-[15px] placeholder:text-slate-400 focus:bg-white';
export const AUTH_BUTTON_CLASS =
  'ba-transition flex h-[54px] w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-b from-[#4f6ff0] to-[#3451d1] text-[16px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(52,81,209,0.75),inset_0_1px_0_rgba(255,255,255,0.18)] hover:from-[#4565ea] hover:to-[#2d47c2] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-70';

/**
 * Shared frame for the sign-in, forgot-password and reset-password pages: navy brand panel with the
 * smart-home photo, curved glass seam, and a frosted card on the right.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,55fr)_minmax(0,45fr)]">
      {/* ---------- Brand and architecture ---------- */}
      <aside className="premium-sidebar relative isolate flex flex-col overflow-hidden px-6 pb-16 pt-8 text-white sm:px-10 lg:min-h-dvh lg:px-14 lg:pb-12 lg:pt-12 xl:px-16">
        <div className="pointer-events-none absolute -left-24 -top-32 -z-10 size-[460px] rounded-full bg-[#4263eb]/20 blur-3xl" aria-hidden />
        {/* Photo, blended in from the top so it has no hard edge */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[62%] lg:h-[58%]"
          style={{ maskImage: 'linear-gradient(to bottom, transparent 0%, #000 42%)', WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 42%)' }}
          aria-hidden
        >
          <img src={SMART_HOME_IMAGE} alt="" className="size-full object-cover object-[50%_72%] brightness-[0.92]" decoding="async" fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0b1428]/55 via-transparent to-transparent" />
        </div>

        <BrandLockup className="relative" />

        <div className="relative mt-10 max-w-[560px] lg:mt-[clamp(40px,8vh,96px)]">
          <h1 className="text-[clamp(30px,3.3vw,52px)] font-bold leading-[1.12] tracking-[-0.025em]">
            Every service request, tracked from first call to <span className="text-[#a5b4fc]">confirmed fix.</span>
          </h1>
          <p className="mt-4 max-w-[460px] text-[15px] leading-7 text-[#c6d1e6]">
            A unified service platform for lighting, home theatre, audio and motorised curtains, from complaint to resolution.
          </p>
          <ul className="mt-7 grid max-w-[520px] grid-cols-4 gap-2.5 sm:gap-3" aria-label="Services covered">
            {SERVICES.map((s) => (
              <li key={s.label} className="ba-transition flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-white/[0.07] px-1.5 py-3 text-center backdrop-blur-md hover:bg-white/[0.11] sm:py-3.5">
                <span className="grid size-10 place-items-center rounded-xl bg-white/10 text-[#dbe3ff] ring-1 ring-white/15">
                  <Icon name={s.icon} className="size-5" />
                </span>
                <span className="text-[11px] font-medium leading-4 text-[#dbe3ff] sm:text-[12px]">{s.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Curved glass seam between the two halves (desktop) */}
      <svg
        className="pointer-events-none absolute inset-y-0 left-[calc(55%-150px)] z-0 hidden h-full w-[300px] lg:block"
        viewBox="0 0 300 1000"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path d="M110 0C10 260 10 740 110 1000H300V0Z" fill="#ffffff" fillOpacity="0.07" />
        <path d="M130 0C50 280 50 720 130 1000" fill="none" stroke="#ffffff" strokeOpacity="0.28" vectorEffect="non-scaling-stroke" />
        <path d="M150 0C80 300 80 700 150 1000H300V0Z" fill="#ffffff" fillOpacity="0.12" />
        <path d="M170 0C110 320 110 680 170 1000H300V0Z" fill="#eef2f9" />
      </svg>

      {/* ---------- Sign-in ---------- */}
      <main className="relative z-10 -mt-8 flex items-center justify-center rounded-t-[28px] bg-canvas px-4 pb-10 pt-8 sm:px-8 lg:mt-0 lg:rounded-none lg:bg-transparent lg:py-10 lg:pl-4 lg:pr-12">
        <div className="pointer-events-none absolute right-[8%] top-[12%] size-72 rounded-full bg-[#a5b4fc]/30 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute bottom-[10%] left-[18%] size-64 rounded-full bg-teal/10 blur-3xl" aria-hidden />

        <div className="login-glass-card animate-in relative w-full max-w-[500px] p-7 sm:p-10 xl:p-12">
          {children}
        </div>
      </main>
    </div>
  );
}
