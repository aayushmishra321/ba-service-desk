// Brand assets: an original typographic mark for the prototype (not an official Beyond Alliance logo),
// a line drawing for light surfaces, and the path of the local smart-home photo.
import { cn } from '@/lib/utils';

/**
 * "BA" monogram: a white B and a muted-blue A with a shared baseline rule.
 * Original prototype mark, not an official Beyond Alliance logo.
 */
export function BrandMark({ className = 'h-10 w-11', tone = 'dark' }: { className?: string; tone?: 'dark' | 'light' }) {
  const b = tone === 'dark' ? '#ffffff' : '#14243d';
  const a = tone === 'dark' ? '#a5b4fc' : '#4263eb';
  return (
    <svg viewBox="0 0 44 40" className={cn('shrink-0', className)} aria-hidden>
      {/* B: stem plus two bowls */}
      <path d="M4 6h8.6a6.2 6.2 0 0 1 4.3 10.7A6.6 6.6 0 0 1 13.8 30H4V6Zm4.4 4v5.6h3.9a2.8 2.8 0 0 0 0-5.6H8.4Zm0 9.5V26h4.4a3.25 3.25 0 0 0 0-6.5H8.4Z" fill={b} />
      {/* A: geometric legs and crossbar */}
      <path d="M23.5 30 29.7 6h3.6L39.5 30" fill="none" stroke={a} strokeWidth="3.8" strokeLinejoin="round" />
      <path d="M27 22.4h9" stroke={a} strokeWidth="3.2" />
      {/* baseline rule */}
      <rect x="4" y="34" width="37.5" height="1.4" rx="0.7" fill={a} opacity="0.55" />
    </svg>
  );
}

/**
 * Monogram, thin vertical divider and wordmark. Shared by the sidebar and the login page.
 * `wordmarkClassName` lets the caller hide the words (e.g. `lg:hidden` when the sidebar is collapsed).
 */
export function BrandLockup({ className, wordmarkClassName, tone = 'dark' }: { className?: string; wordmarkClassName?: string; tone?: 'dark' | 'light' }) {
  const dark = tone === 'dark';
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <BrandMark tone={tone} />
      <div className={cn('flex min-w-0 items-center gap-3', wordmarkClassName)}>
        <span className={cn('h-8 w-px', dark ? 'bg-white/25' : 'bg-navy/20')} aria-hidden />
        <div className="min-w-0 leading-none">
          <p className={cn('truncate text-[16px] font-semibold tracking-[-0.01em]', dark ? 'text-white' : 'text-ink')}>Beyond Alliance</p>
          <p className={cn('mt-1.5 text-[10px] font-semibold uppercase tracking-[0.28em]', dark ? 'text-[#a5b4fc]' : 'text-primary-strong')}>Service Desk</p>
        </div>
      </div>
    </div>
  );
}

/** Local photo of a contemporary smart home at blue hour (frontend/public/images). Decorative. */
export const SMART_HOME_IMAGE = '/images/luxury-smart-home.webp';
export const SMART_HOME_IMAGE_SMALL = '/images/luxury-smart-home-sm.webp';
/** Panoramic crop of the same photo for the profile cover (1600×526 and 800×263). */
export const PROFILE_COVER_IMAGE = '/images/profile-cover.webp';
export const PROFILE_COVER_IMAGE_SMALL = '/images/profile-cover-sm.webp';

/** Line-drawn version of the residence for light surfaces (uses currentColor). Decorative only. */
export function ResidenceLines({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 130" preserveAspectRatio="xMaxYMin meet" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" className={className} aria-hidden>
      <path d="M104 26h212M112 26v40h196V26M56 72h226M62 72v48h214V72M40 120h270" />
      <path d="M122 32h54v28h-54zM180 32h54v28h-54zM238 32h62v28h-62zM149 32v28M207 32v28M269 32v28" opacity="0.7" />
      <path d="M72 80h70v40H72zM146 80h78v40h-78zM107 80v40M185 80v40M228 76h44v44h-44zM228 87h44M228 98h44M228 109h44" opacity="0.7" />
      <path d="M31 120c-9 0-12-15-9-28s7-30 10-30 8 18 10 30-1 28-11 28ZM31 120v0" opacity="0.6" />
      <path d="M84 126h200" strokeDasharray="2 5" opacity="0.5" />
    </svg>
  );
}
