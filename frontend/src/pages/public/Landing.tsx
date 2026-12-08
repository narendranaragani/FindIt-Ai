import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Backpack, Building2, Camera, Check, GraduationCap, HandHeart, Landmark, Menu, PackageCheck,
  PackageSearch, ScanSearch, ShieldCheck, Sparkles, X, KeyRound, Smartphone,
} from 'lucide-react';
import { ThemeToggle } from '../../context/ThemeContext';
import { Logo } from '../../components/common/Logo';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/cn';

const links = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#features', label: 'Features' },
  { href: '#about', label: 'About' },
];

function Navbar() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 border-b border-ink-200/70 bg-surface/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Primary" className="ml-6 hidden items-center gap-6 md:flex">
          {links.map((l) => <a key={l.href} href={l.href} className="text-sm font-medium text-ink-600 hover:text-ink-900">{l.label}</a>)}
        </nav>
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <ThemeToggle />
          {user ? (
            <Link to={user.role === 'ADMIN' ? '/admin' : '/app'} className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-hover">Open app</Link>
          ) : (
            <>
              <Link to="/login" className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-ink-700 hover:bg-ink-100">Login</Link>
              <Link to="/register" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-card hover:bg-brand-hover">Get started</Link>
            </>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1 md:hidden"><ThemeToggle /></div>
        <button type="button" className="rounded-lg p-2 text-ink-700 hover:bg-ink-100 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </div>
      {open && (
        <div className="border-t border-ink-100 bg-surface px-4 py-3 md:hidden">
          {links.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-ink-100">{l.label}</a>)}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Link to="/login" className="inline-flex h-11 items-center justify-center rounded-lg border border-ink-200 text-sm font-medium">Login</Link>
            <Link to="/register" className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-600 text-sm font-medium text-white">Get started</Link>
          </div>
        </div>
      )}
    </header>
  );
}

/** Illustrative product preview. Values shown are an example, not real data. */
function ProductPreview() {
  const steps = ['Initiated', 'Proposed', 'Accepted', 'Handed over', 'Completed'];
  return (
    <div className="relative mx-auto w-full max-w-xl" aria-label="Illustrative product preview">
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-brand-100/60 to-transparent blur-2xl" aria-hidden />
      <div className="rounded-2xl border border-ink-200 bg-surface p-4 shadow-pop sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">AI match</span>
          <span className="rounded-full bg-ink-100 px-2 py-0.5 text-[11px] text-ink-500">Illustrative example</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <div className="rounded-xl border border-ink-200 p-3">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-lg bg-red-50 text-red-600"><Backpack className="size-5" aria-hidden /></span>
              <div><p className="text-[11px] font-semibold uppercase text-red-600">Lost</p><p className="text-sm font-semibold text-ink-900">Black backpack</p><p className="text-xs text-ink-500">Central library</p></div>
            </div>
          </div>
          <div className="mx-auto grid size-14 place-items-center rounded-full border-4 border-emerald-500 text-sm font-bold text-ink-900">92%</div>
          <div className="rounded-xl border border-ink-200 p-3">
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-lg bg-brand-50 text-brand-700"><Backpack className="size-5" aria-hidden /></span>
              <div><p className="text-[11px] font-semibold uppercase text-brand-700">Found</p><p className="text-sm font-semibold text-ink-900">Dark rucksack</p><p className="text-xs text-ink-500">Library entrance</p></div>
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-ink-50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-700"><Sparkles className="size-3.5 text-brand-600" aria-hidden /> Why these may match</p>
          <p className="mt-1 text-sm text-ink-600">Category and colour agree, and both reports mention a red keychain near the same place.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {['Category', 'Colour', 'Features', 'Location'].map((a) => (
              <span key={a} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800"><Check className="size-3" aria-hidden />{a}</span>
            ))}
          </div>
        </div>
        <ol className="mt-4 flex items-center" aria-label="Recovery status example">
          {steps.map((s, i) => (
            <li key={s} className="flex flex-1 items-center last:flex-none">
              <span className={cn('grid size-5 place-items-center rounded-full text-[10px] font-bold', i < 3 ? 'bg-brand-600 text-white' : 'bg-ink-200 text-ink-500')}>{i < 3 ? <Check className="size-3" aria-hidden /> : i + 1}</span>
              <span className="sr-only">{s}</span>
              {i < steps.length - 1 && <span className={cn('mx-1 h-0.5 flex-1', i < 2 ? 'bg-brand-600' : 'bg-ink-200')} aria-hidden />}
            </li>
          ))}
        </ol>
        <p className="mt-1.5 text-xs text-ink-500">Recovery: handover accepted — awaiting confirmation from both sides</p>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 lg:grid-cols-2 lg:pt-20">
      <div>
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800">
          <Sparkles className="size-3.5" aria-hidden /> AI-powered lost &amp; found
        </p>
        <h1 className="text-4xl font-semibold leading-[1.1] tracking-tight text-ink-900 sm:text-5xl">Lost Something? Let&apos;s Find It.</h1>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-600">
          An intelligent lost and found platform that connects lost belongings with the people who find them using AI-powered image understanding and smart matching.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link to="/app/report-lost" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-600 px-6 text-base font-medium text-white shadow-card hover:bg-brand-hover">
            <PackageSearch className="size-5" aria-hidden /> Report Lost Item
          </Link>
          <Link to="/app/report-found" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-ink-200 bg-surface px-6 text-base font-medium text-ink-800 shadow-card hover:bg-ink-50">
            <PackageCheck className="size-5" aria-hidden /> Report Found Item
          </Link>
        </div>
        <p className="mt-4 text-sm text-ink-500">Free account required. Your private details are never shown publicly.</p>
      </div>
      <ProductPreview />
    </section>
  );
}

const steps = [
  { icon: Camera, title: 'Report', body: 'Describe the item and add a photo. Finders can add private details that only a real owner would know.' },
  { icon: ScanSearch, title: 'Match', body: 'Our agents read the photo, compare reports and rank possible matches with a plain-language explanation.' },
  { icon: ShieldCheck, title: 'Verify', body: 'The claimant answers questions generated from the finder’s private details. The server decides — never the browser.' },
  { icon: HandHeart, title: 'Recover', body: 'Agree a handover place and time. The item is marked returned only after both people confirm.' },
];

const features = [
  { icon: Camera, title: 'Image understanding', body: 'Gemini vision extracts colour, brand, visible text and distinctive features from your photo. You review and edit every suggestion.' },
  { icon: Sparkles, title: 'Smart matching', body: 'Weighted scoring across category, brand, colour, features, description, place and time. It still works if the AI is unavailable.' },
  { icon: ShieldCheck, title: 'Secure ownership checks', body: 'Private questions, limited attempts and cool-downs make guessing impractical. Answers are never shown to anyone.' },
  { icon: KeyRound, title: 'Privacy by design', body: 'No contact details are exposed. Handover is coordinated in the app between verified participants only.' },
];

const audiences = [
  { icon: GraduationCap, title: 'Campuses', body: 'One searchable place for libraries, hostels, labs and sports halls.' },
  { icon: Building2, title: 'Offices & co-working', body: 'Reduce front-desk shelves of unclaimed items and email chains.' },
  { icon: Landmark, title: 'Public organisations', body: 'Transport hubs, venues and events with an auditable recovery trail.' },
];

export default function Landing() {
  return (
    <div className="bg-surface">
      <Navbar />
      <main>
        <Hero />

        <section id="how-it-works" className="scroll-mt-20 border-y border-ink-200 bg-ink-50 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight text-ink-900">How FindIt AI works</h2>
            <p className="mt-3 max-w-2xl text-ink-600">From first report to returned item in four guided steps.</p>
            <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <li key={s.title} className="rounded-xl border border-ink-200 bg-surface p-5 shadow-card">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-lg bg-brand-50 text-brand-700"><s.icon className="size-5" aria-hidden /></span>
                    <span className="text-sm font-semibold text-ink-300">0{i + 1}</span>
                  </div>
                  <h3 className="font-semibold text-ink-900">{s.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="features" className="scroll-mt-20 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight text-ink-900">Built for trust, not just search</h2>
            <p className="mt-3 max-w-2xl text-ink-600">Report and discover, AI-powered matching, secure verification and a safe recovery workflow — in one product.</p>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {features.map((f) => (
                <div key={f.title} className="flex gap-4 rounded-xl border border-ink-200 p-5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-ink-900 text-surface"><f.icon className="size-5" aria-hidden /></span>
                  <div><h3 className="font-semibold text-ink-900">{f.title}</h3><p className="mt-1 text-sm leading-relaxed text-ink-600">{f.body}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="about" className="scroll-mt-20 night-scope bg-night py-20 text-white">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight">Made for places where things get lost</h2>
            <p className="mt-3 max-w-2xl text-ink-300">FindIt AI gives every organisation a consistent, private and auditable lost &amp; found process.</p>
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {audiences.map((a) => (
                <div key={a.title} className="rounded-xl border border-white/10 bg-white/5 p-5">
                  <a.icon className="size-6 text-brand-300" aria-hidden />
                  <h3 className="mt-4 font-semibold">{a.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-300">{a.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="py-20">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
            <Smartphone className="mx-auto size-8 text-brand-600" aria-hidden />
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-ink-900">Ready to find it?</h2>
            <p className="mt-3 text-ink-600">Create a free account and file your first report in a couple of minutes.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to="/register" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-600 px-6 font-medium text-white shadow-card hover:bg-brand-hover">Get started <ArrowRight className="size-4" aria-hidden /></Link>
              <Link to="/login" className="inline-flex h-12 items-center justify-center rounded-lg border border-ink-200 px-6 font-medium text-ink-800 hover:bg-ink-50">I already have an account</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-200 bg-ink-50">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6">
          <div><Logo /><p className="mt-2 text-sm text-ink-500">Intelligent lost &amp; found for campuses and organisations.</p></div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-600">
            {links.map((l) => <a key={l.href} href={l.href} className="hover:text-ink-900">{l.label}</a>)}
            <Link to="/login" className="hover:text-ink-900">Login</Link>
            <Link to="/register" className="hover:text-ink-900">Register</Link>
          </nav>
        </div>
        <p className="border-t border-ink-200 py-4 text-center text-xs text-ink-400">© {new Date().getFullYear()} FindIt AI</p>
      </footer>
    </div>
  );
}
