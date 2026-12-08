import { Bell, FileSearch, Gauge, HandHeart, LayoutDashboard, ListChecks, PackageCheck, PackageSearch, Settings, ShieldCheck, Sparkles, Users, Activity } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }

export const userNav: NavItem[] = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/report-lost', label: 'Report lost', icon: PackageSearch },
  { to: '/app/report-found', label: 'Report found', icon: PackageCheck },
  { to: '/app/reports', label: 'My reports', icon: ListChecks },
  { to: '/app/matches', label: 'Discover matches', icon: Sparkles },
  { to: '/app/recoveries', label: 'Recoveries', icon: HandHeart },
  { to: '/app/notifications', label: 'Notifications', icon: Bell },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export const adminNav: NavItem[] = [
  { to: '/admin', label: 'Overview', icon: Gauge, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/reports', label: 'Reports', icon: FileSearch },
  { to: '/admin/matches', label: 'Matches', icon: Sparkles },
  { to: '/admin/recoveries', label: 'Recoveries', icon: ShieldCheck },
  { to: '/admin/agents', label: 'Agent activity', icon: Activity },
];
