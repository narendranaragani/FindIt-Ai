import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ShieldCheck, HandHeart } from 'lucide-react';
import { ThemeToggle } from '../../context/ThemeContext';
import { Logo } from '../common/Logo';

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <div className="flex items-center justify-between"><Logo /><ThemeToggle /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">{title}</h1>
          <p className="mt-1.5 text-sm text-ink-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-center text-sm text-ink-500">{footer}</p>
        </div>
        <p className="text-center text-xs text-ink-400"><Link to="/" className="hover:text-ink-600">← Back to FindIt AI</Link></p>
      </div>
      <div className="hidden night-scope bg-night p-12 text-white lg:flex lg:flex-col lg:justify-center">
        <div className="mx-auto max-w-md space-y-8">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">Reunite belongings with their owners — safely.</h2>
          <ul className="space-y-5 text-sm text-ink-200">
            {[
              [Sparkles, 'AI-assisted reports', 'Upload a photo and review the details our vision agent extracts.'],
              [ShieldCheck, 'Ownership verification', 'Claimants answer questions only the real owner can answer.'],
              [HandHeart, 'Coordinated handover', 'Agree on a place and time; both sides confirm the return.'],
            ].map(([Icon, head, body]) => {
              const I = Icon as typeof Sparkles;
              return (
                <li key={head as string} className="flex gap-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10"><I className="size-[18px] text-brand-300" aria-hidden /></span>
                  <span><span className="block font-medium text-white">{head as string}</span>{body as string}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
