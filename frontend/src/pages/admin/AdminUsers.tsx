import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, UserCheck, UserX } from 'lucide-react';
import { usersApi } from '../../api/users.api';
import { RoleBadge, UserStatusBadge } from '../../components/common/Badges';
import { ConfirmDialog, Dialog } from '../../components/common/Dialog';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/States';
import { Button, Input, Select, Skeleton } from '../../components/common/ui';
import { DataTable } from '../../components/admin/DataTable';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { retryTransient } from '../../hooks/queries';
import type { User, UserRole, UserStatus } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { formatDateTime, initials } from '../../utils/format';

export default function AdminUsers() {
  const { user: me } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<'' | UserRole>('');
  const [status, setStatus] = useState<'' | UserStatus>('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [toggle, setToggle] = useState<User | null>(null);

  const params = { page, limit: 15, ...(role ? { role } : {}), ...(status ? { status } : {}) };
  const list = useQuery({ queryKey: ['admin', 'users', params], queryFn: () => usersApi.list(params), placeholderData: keepPreviousData, retry: retryTransient });
  const detail = useQuery({ queryKey: ['admin', 'user', selected], enabled: Boolean(selected), queryFn: () => usersApi.get(selected!), retry: retryTransient });

  const setUserStatus = useMutation({
    mutationFn: ({ uid, next }: { uid: string; next: UserStatus }) => usersApi.setStatus(uid, next),
    onSuccess: (u) => {
      toast.success(u.status === 'DISABLED' ? `${u.fullName} was disabled.` : `${u.fullName} was reactivated.`);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'user'] });
      setToggle(null);
    },
    onError: (e) => { toast.error(errorMessage(e)); setToggle(null); },
  });

  const q = search.trim().toLowerCase();
  const rows = (list.data?.users ?? []).filter((u) => !q || u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));

  return (
    <div>
      <PageHeader title="Users" description="Manage accounts. Disabled users can no longer sign in or call the API." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <Input aria-label="Search users on this page" className="pl-9" placeholder="Search name or email on this page…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select aria-label="Filter by role" className="sm:w-40" value={role} onChange={(e) => { setRole(e.target.value as typeof role); setPage(1); }}>
          <option value="">All roles</option><option value="USER">User</option><option value="ADMIN">Admin</option>
        </Select>
        <Select aria-label="Filter by status" className="sm:w-40" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }}>
          <option value="">All statuses</option><option value="ACTIVE">Active</option><option value="DISABLED">Disabled</option>
        </Select>
      </div>
      <DataTable<User>
        caption="Users"
        rows={rows}
        rowKey={(u) => u.uid}
        loading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        emptyTitle="No users match"
        dimmed={list.isPlaceholderData}
        columns={[
          { header: 'User', cell: (u) => (
            <button type="button" onClick={() => setSelected(u.uid)} className="flex items-center gap-3 text-left">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink-100 text-xs font-semibold text-ink-700">{initials(u.fullName)}</span>
              <span><span className="block font-medium text-ink-900 hover:text-brand-700">{u.fullName}</span><span className="block text-xs text-ink-500">{u.email}</span></span>
            </button>) },
          { header: 'Role', cell: (u) => <RoleBadge role={u.role} /> },
          { header: 'Status', cell: (u) => <UserStatusBadge status={u.status} /> },
          { header: 'Joined', cell: (u) => <span className="text-ink-600">{formatDateTime(u.createdAt)}</span> },
          { header: 'Actions', className: 'text-right', cell: (u) => u.uid === me!.uid ? <span className="text-xs text-ink-400">You</span> : u.status === 'ACTIVE'
            ? <Button size="sm" variant="secondary" className="text-red-700" icon={<UserX className="size-4" aria-hidden />} onClick={() => setToggle(u)}>Disable</Button>
            : <Button size="sm" variant="secondary" icon={<UserCheck className="size-4" aria-hidden />} onClick={() => setToggle(u)}>Reactivate</Button> },
        ]}
        footer={list.data && <Pagination meta={list.data.pagination} onPage={setPage} label="users" />}
      />

      <Dialog open={Boolean(selected)} onClose={() => setSelected(null)} title="User details" footer={<Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>}>
        {detail.isLoading ? <Skeleton className="h-32" /> : detail.error ? <p className="text-sm text-red-600">{errorMessage(detail.error)}</p> : detail.data && (
          <dl className="divide-y divide-ink-100 text-sm">
            {[
              ['Name', detail.data.fullName], ['Email', detail.data.email], ['User ID', detail.data.uid],
              ['Created', formatDateTime(detail.data.createdAt)], ['Updated', formatDateTime(detail.data.updatedAt)],
            ].map(([k, v]) => <div key={k} className="grid grid-cols-3 gap-3 py-2.5"><dt className="text-ink-500">{k}</dt><dd className="col-span-2 break-all text-ink-900">{v}</dd></div>)}
            <div className="grid grid-cols-3 gap-3 py-2.5"><dt className="text-ink-500">Role</dt><dd className="col-span-2"><RoleBadge role={detail.data.role} /></dd></div>
            <div className="grid grid-cols-3 gap-3 py-2.5"><dt className="text-ink-500">Status</dt><dd className="col-span-2"><UserStatusBadge status={detail.data.status} /></dd></div>
          </dl>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(toggle)}
        title={toggle?.status === 'ACTIVE' ? `Disable ${toggle?.fullName}?` : `Reactivate ${toggle?.fullName}?`}
        description={toggle?.status === 'ACTIVE' ? 'They will be signed out of API access immediately and cannot use FindIt AI until reactivated.' : 'They will be able to sign in and use FindIt AI again.'}
        confirmLabel={toggle?.status === 'ACTIVE' ? 'Disable user' : 'Reactivate user'}
        destructive={toggle?.status === 'ACTIVE'}
        loading={setUserStatus.isPending}
        onConfirm={() => toggle && setUserStatus.mutate({ uid: toggle.uid, next: toggle.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' })}
        onClose={() => setToggle(null)}
      />
    </div>
  );
}
