import { AlertTriangle, Sparkles, Wand2 } from 'lucide-react';
import type { VisionAnalysis } from '../../types/api';
import { Badge, Button, Card } from '../common/ui';
import { Notice } from '../common/States';

export type VisionField = 'title' | 'category' | 'brand' | 'primaryColor' | 'secondaryColors' | 'distinctiveFeatures' | 'description';

interface Suggestion { field: VisionField; label: string; value: string }

export function suggestionsFrom(a: VisionAnalysis): Suggestion[] {
  const list: Array<Suggestion | null> = [
    { field: 'title', label: 'Item name', value: a.itemName },
    { field: 'category', label: 'Category', value: a.category },
    a.brand ? { field: 'brand', label: 'Brand', value: a.brand } : null,
    { field: 'primaryColor', label: 'Primary colour', value: a.primaryColor },
    a.secondaryColors.length ? { field: 'secondaryColors', label: 'Secondary colours', value: a.secondaryColors.join(', ') } : null,
    a.distinctiveFeatures.length ? { field: 'distinctiveFeatures', label: 'Distinctive features', value: a.distinctiveFeatures.join('; ') } : null,
    a.aiDescription ? { field: 'description', label: 'Description', value: a.aiDescription } : null,
  ];
  return list.filter((s): s is Suggestion => s !== null);
}

interface Props {
  analysis: VisionAnalysis;
  /** Current form value per field, used to tell the user whether applying would replace their text. */
  current: (field: VisionField) => string;
  onApply: (field: VisionField, value: string) => void;
  onApplyEmpty: () => void;
}

/** Shows what the vision agent saw. Nothing is applied unless the user clicks. */
export function VisionPanel({ analysis, current, onApply, onApplyEmpty }: Props) {
  const confidence = Math.round(analysis.confidence * 100);
  const suggestions = suggestionsFrom(analysis);
  return (
    <Card className="border-brand-200 bg-brand-50/40 p-4 sm:p-5" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-brand-700" aria-hidden />
        <h3 className="text-sm font-semibold text-ink-900">AI suggestions</h3>
        <Badge tone={analysis.isClear ? 'success' : 'warning'}>{analysis.isClear ? 'Clear image' : 'Unclear image'}</Badge>
        <span className="ml-auto text-xs text-ink-500">Model: {analysis.model}</span>
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-xs text-ink-600">
          <span>Confidence</span><span className="font-semibold text-ink-900">{confidence}%</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={confidence} aria-valuemin={0} aria-valuemax={100} aria-label="AI confidence">
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${confidence}%` }} />
        </div>
      </div>

      {analysis.uncertaintyNotes.length > 0 && (
        <div className="mt-3">
          <Notice tone="warning" title="Uncertainty noted by the AI">
            <ul className="list-disc pl-4">{analysis.uncertaintyNotes.map((n) => <li key={n}>{n}</li>)}</ul>
          </Notice>
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-500"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />These are suggestions from an AI and may be wrong. Review each one before using it — your own entries are never changed automatically.</p>

      <ul className="mt-3 divide-y divide-brand-100 rounded-lg border border-brand-100 bg-surface">
        {suggestions.map((s) => {
          const existing = current(s.field).trim();
          const same = existing.toLowerCase() === s.value.trim().toLowerCase();
          return (
            <li key={s.field} className="flex items-start gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-ink-500">{s.label}</p>
                <p className="break-words text-sm text-ink-900">{s.value}</p>
                {existing && !same && <p className="mt-0.5 text-xs text-ink-400">You entered: {existing.length > 60 ? `${existing.slice(0, 60)}…` : existing}</p>}
              </div>
              <Button size="sm" variant="secondary" disabled={same} onClick={() => onApply(s.field, s.value)}>
                {same ? 'Applied' : existing ? 'Replace' : 'Use'}
              </Button>
            </li>
          );
        })}
      </ul>

      {analysis.visibleText.length > 0 && (
        <p className="mt-3 text-xs text-ink-600"><span className="font-medium">Visible text:</span> {analysis.visibleText.join(' · ')}</p>
      )}

      <Button className="mt-4" size="sm" variant="secondary" icon={<Wand2 className="size-4" aria-hidden />} onClick={onApplyEmpty}>Fill empty fields only</Button>
    </Card>
  );
}
