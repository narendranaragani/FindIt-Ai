import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { agentsApi } from '../../api/agents.api';
import { Badge, Button, Select, type Tone } from '../../components/common/ui';
import { Pagination } from '../../components/common/Pagination';
import { PageHeader } from '../../components/common/States';
import { DataTable } from '../../components/admin/DataTable';
import { retryTransient } from '../../hooks/queries';
import type { AgentLog, AgentLogStatus, AgentType } from '../../types/api';
import { formatDateTime, titleCase } from '../../utils/format';

const tone: Record<AgentLogStatus, Tone> = { STARTED: 'info', COMPLETED: 'success', FAILED: 'danger' };

export default function AdminAgents() {
  const [agentType, setAgentType] = useState<'' | AgentType>('');
  const [status, setStatus] = useState<'' | AgentLogStatus>('');
  const [page, setPage] = useState(1);
  const params = { page, limit: 20, ...(agentType ? { agentType } : {}), ...(status ? { status } : {}) };
  const list = useQuery({ queryKey: ['admin', 'agent-logs', params], queryFn: () => agentsApi.logs(params), placeholderData: keepPreviousData, retry: retryTransient });

  return (
    <div>
      <PageHeader title="Agent activity" description="Operational log of the vision, matching, verification and recovery agents. Private answers and credentials are never recorded." actions={<Button variant="secondary" loading={list.isFetching} icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => void list.refetch()}>Refresh</Button>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Select aria-label="Filter by agent" className="sm:w-48" value={agentType} onChange={(e) => { setAgentType(e.target.value as typeof agentType); setPage(1); }}>
          <option value="">All agents</option><option value="VISION">Vision</option><option value="MATCHING">Matching</option><option value="VERIFICATION">Verification</option><option value="RECOVERY">Recovery</option>
        </Select>
        <Select aria-label="Filter by status" className="sm:w-44" value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setPage(1); }}>
          <option value="">All statuses</option><option value="STARTED">Started</option><option value="COMPLETED">Completed</option><option value="FAILED">Failed</option>
        </Select>
      </div>
      <DataTable<AgentLog>
        caption="Agent activity"
        rows={list.data?.logs}
        rowKey={(l) => l.id}
        loading={list.isLoading}
        error={list.error}
        onRetry={() => void list.refetch()}
        emptyTitle="No activity recorded"
        dimmed={list.isPlaceholderData}
        columns={[
          { header: 'Time', cell: (l) => <span className="whitespace-nowrap text-ink-600">{formatDateTime(l.createdAt)}</span> },
          { header: 'Agent', cell: (l) => <span className="font-medium text-ink-900">{titleCase(l.agentType)}</span> },
          { header: 'Action', cell: (l) => <span className="font-mono text-xs text-ink-700">{l.action}</span> },
          { header: 'Status', cell: (l) => <Badge tone={tone[l.status]}>{titleCase(l.status)}</Badge> },
          { header: 'Duration', cell: (l) => <span className="text-ink-600">{l.status === 'STARTED' ? '—' : `${l.durationMs} ms`}</span> },
          { header: 'Error code', cell: (l) => l.errorCode ? <span className="font-mono text-xs text-red-700">{l.errorCode}</span> : <span className="text-ink-300">—</span> },
        ]}
        footer={list.data && <Pagination meta={list.data.pagination} onPage={setPage} label="log entries" />}
      />
    </div>
  );
}
