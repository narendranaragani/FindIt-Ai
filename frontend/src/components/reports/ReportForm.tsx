import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Lock, Plus, ScanSearch, Sparkles, Trash2 } from 'lucide-react';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { visionApi } from '../../api/vision.api';
import { useToast } from '../../context/ToastContext';
import type { CreateReportResult, FoundItem, LostItem, UploadedImage, VisionAnalysis } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { fromLocalInput, toLocalInputValue } from '../../utils/format';
import { CATEGORIES, COLORS, foundToReport, lostToReport } from '../../utils/reports';
import { foundItemSchema, joinColors, lostItemSchema, type FoundItemFormValues } from '../../utils/schemas';
import { Button, Card, CardHeader, Field, Input, Textarea } from '../common/ui';
import { Notice, PageHeader } from '../common/States';
import { MatchCard } from '../matches/MatchCard';
import { ImageDropzone } from './ImageDropzone';
import { ReportCard } from './ReportCard';
import { VisionPanel, suggestionsFrom, type VisionField } from './VisionPanel';

type Kind = 'lost' | 'found';
type Values = FoundItemFormValues; // lost form is the same minus privateDetails

const COPY = {
  lost: {
    title: 'Report a lost item',
    description: 'Tell us what you lost. We will search found reports straight away and keep looking as new ones arrive.',
    place: 'Last seen location',
    time: 'Last seen date and time',
    placePlaceholder: 'e.g. Central Library, 2nd floor',
    submit: 'Submit lost report',
  },
  found: {
    title: 'Report a found item',
    description: 'Thanks for helping! Describe what you found and where. We will look for owners who reported it missing.',
    place: 'Found location',
    time: 'Found date and time',
    placePlaceholder: 'e.g. Bus stop outside Block C',
    submit: 'Submit found report',
  },
} as const;

export function ReportForm({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  const toast = useToast();
  const queryClient = useQueryClient();
  const [image, setImage] = useState<UploadedImage | null>(null);
  const [analysis, setAnalysis] = useState<VisionAnalysis | null>(null);
  const [result, setResult] = useState<CreateReportResult<LostItem | FoundItem> | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(kind === 'found' ? foundItemSchema : lostItemSchema) as never,
    defaultValues: {
      title: '', category: '', brand: '', primaryColor: '', secondaryColors: '', description: '', distinctiveFeatures: '',
      location: '', dateTime: toLocalInputValue(new Date()), privateDetails: [],
    },
  });
  const { register, handleSubmit, formState, setValue, getValues, control, reset } = form;
  const details = useFieldArray({ control, name: 'privateDetails' });

  const analyze = useMutation({
    mutationFn: (path: string) => visionApi.analyze(path, kind),
    onSuccess: (data) => {
      setAnalysis(data);
      toast.success('Analysis complete. Review the suggestions below.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const create = useMutation({
    mutationFn: async (values: Values) => {
      const base = {
        title: values.title,
        description: values.description,
        category: values.category,
        brand: values.brand?.trim() ? values.brand.trim() : null,
        color: joinColors(values.primaryColor, values.secondaryColors),
        distinctiveFeatures: values.distinctiveFeatures?.trim() ? values.distinctiveFeatures.trim() : null,
        // The backend analyses the image itself only when we did not already do it here (avoids a second AI call).
        ...(image && !analysis ? { imagePath: image.storagePath } : {}),
      };
      if (kind === 'lost') return lostItemsApi.create({ ...base, lastSeenLocation: values.location, lastSeenDate: fromLocalInput(values.dateTime) });
      return foundItemsApi.create({
        ...base,
        foundLocation: values.location,
        foundDate: fromLocalInput(values.dateTime),
        ...(values.privateDetails.length ? { privateDetails: values.privateDetails } : {}),
      });
    },
    onSuccess: (data) => {
      setResult(data);
      void queryClient.invalidateQueries({ queryKey: [kind === 'lost' ? 'lost-items' : 'found-items'] });
      void queryClient.invalidateQueries({ queryKey: ['matches'] });
      toast.success('Report submitted.');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const fieldValue = (f: VisionField): string => {
    const v = getValues(f as keyof Values);
    return typeof v === 'string' ? v : '';
  };
  const apply = (f: VisionField, value: string) => setValue(f as keyof Values, value as never, { shouldDirty: true, shouldValidate: true });
  const applyEmpty = () => {
    if (!analysis) return;
    for (const s of suggestionsFrom(analysis)) if (!fieldValue(s.field).trim()) apply(s.field, s.value);
  };

  const categoryOptions = useMemo(() => CATEGORIES, []);

  if (result) {
    const report = kind === 'lost' ? lostToReport(result.item as LostItem) : foundToReport(result.item as FoundItem);
    const shownAnalysis = result.visionAnalysis ?? analysis;
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <Card className="p-6 text-center">
          <CheckCircle2 className="mx-auto size-10 text-emerald-600" aria-hidden />
          <h1 className="mt-3 text-xl font-semibold text-ink-900">Your {kind} report is live</h1>
          <p className="mt-1 text-sm text-ink-500">
            {result.matches.length > 0
              ? `We found ${result.matches.length} potential match${result.matches.length === 1 ? '' : 'es'}.`
              : 'No matches yet. We will keep looking and show new matches under Discover matches.'}
          </p>
        </Card>
        <ReportCard report={report} />
        {result.visionAnalysis && !analysis && (
          <Notice tone="info" title="AI image analysis">
            The AI described this item as “{result.visionAnalysis.itemName}” ({Math.round(result.visionAnalysis.confidence * 100)}% confidence). Your original entries were not changed.
          </Notice>
        )}
        {shownAnalysis === null && image && (
          <Notice tone="warning">The photo could not be analysed right now. Your report was saved without AI suggestions.</Notice>
        )}
        {result.matches.length > 0 && (
          <section aria-labelledby="pm" className="space-y-3">
            <h2 id="pm" className="text-base font-semibold text-ink-900">Potential matches</h2>
            {result.matches.map((m) => <MatchCard key={m.id} match={m} />)}
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          <Link to="/app/reports" className="inline-flex h-10 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-hover">View my reports</Link>
          <Button variant="secondary" onClick={() => { setResult(null); setImage(null); setAnalysis(null); reset(); }}>Report another item</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={copy.title} description={copy.description} />
      <form onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-6" noValidate>
        <Card>
          <CardHeader step={1} title="Photo" description="Optional, but a clear photo improves matching. Let AI suggest details for you to review." />
          <div className="space-y-4 p-5">
            <ImageDropzone purpose={kind === 'lost' ? 'lost-item' : 'found-item'} value={image} onChange={(i) => { setImage(i); if (!i) setAnalysis(null); }} disabled={create.isPending} />
            {image && (
              <Button variant="secondary" icon={<ScanSearch className="size-4" aria-hidden />} loading={analyze.isPending} onClick={() => analyze.mutate(image.storagePath)}>
                {analysis ? 'Analyze again' : 'Analyze with AI'}
              </Button>
            )}
            {analysis && <VisionPanel analysis={analysis} current={fieldValue} onApply={apply} onApplyEmpty={applyEmpty} />}
          </div>
        </Card>

        <Card>
          <CardHeader step={2} title="Item details" description="The more specific you are, the better the AI can match." />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field className="sm:col-span-2" label="Item title" error={formState.errors.title?.message} required>
              {(p) => <Input {...p} placeholder="e.g. Black Nike backpack" {...register('title')} />}
            </Field>
            <Field label="Category" error={formState.errors.category?.message} required hint="Pick one or type your own.">
              {(p) => (<><Input {...p} list="category-options" autoComplete="off" {...register('category')} /><datalist id="category-options">{categoryOptions.map((c) => <option key={c} value={c} />)}</datalist></>)}
            </Field>
            <Field label="Brand" error={formState.errors.brand?.message} hint={kind === 'found' ? 'Only if clearly visible.' : 'Leave blank if unknown.'}>
              {(p) => <Input {...p} {...register('brand')} />}
            </Field>
            <Field label="Primary colour" error={formState.errors.primaryColor?.message} required>
              {(p) => (<><Input {...p} list="color-options" autoComplete="off" {...register('primaryColor')} /><datalist id="color-options">{COLORS.map((c) => <option key={c} value={c} />)}</datalist></>)}
            </Field>
            <Field label="Secondary colours" error={formState.errors.secondaryColors?.message} hint="Comma-separated, optional.">
              {(p) => <Input {...p} placeholder="e.g. silver, red" {...register('secondaryColors')} />}
            </Field>
            <Field className="sm:col-span-2" label="Description" error={formState.errors.description?.message} required>
              {(p) => <Textarea {...p} rows={4} placeholder="Size, material, condition, anything that helps identify it." {...register('description')} />}
            </Field>
            <Field className="sm:col-span-2" label="Distinctive features" error={formState.errors.distinctiveFeatures?.message} hint={kind === 'found' ? 'Shown publicly. Keep the detail that proves ownership in the private section below.' : 'Stickers, scratches, engravings, keychains…'}>
              {(p) => <Textarea {...p} rows={2} {...register('distinctiveFeatures')} />}
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader step={3} title="Where and when" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label={copy.place} error={formState.errors.location?.message} required>
              {(p) => <Input {...p} placeholder={copy.placePlaceholder} {...register('location')} />}
            </Field>
            <Field label={copy.time} error={formState.errors.dateTime?.message} required>
              {(p) => <Input {...p} type="datetime-local" max={toLocalInputValue(new Date())} {...register('dateTime')} />}
            </Field>
          </div>
        </Card>

        {kind === 'found' && (
          <Card className="border-brand-200">
            <CardHeader step={4} title="Private ownership details" description="Optional but strongly recommended." />
            <div className="space-y-4 p-5">
              <Notice tone="info" title="Why add private details?">
                <span className="flex items-start gap-1.5"><Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  Add up to three questions only the real owner could answer (for example, “What is written inside the front pocket?”). They are never shown on public cards or to claimants — the claimant sees only your questions, and answers are checked on the server. Without them, owners cannot be verified.
                </span>
              </Notice>
              {formState.errors.privateDetails?.message && <p role="alert" className="text-sm font-medium text-red-600">{formState.errors.privateDetails.message}</p>}
              {details.fields.map((f, i) => (
                <fieldset key={f.id} className="rounded-lg border border-ink-200 p-4">
                  <legend className="px-1 text-xs font-semibold text-ink-500">Private detail {i + 1}</legend>
                  <div className="grid gap-3">
                    <Field label="Question" error={formState.errors.privateDetails?.[i]?.question?.message} required>
                      {(p) => <Input {...p} {...register(`privateDetails.${i}.question` as const)} />}
                    </Field>
                    <Field label="Correct answer" error={formState.errors.privateDetails?.[i]?.answer?.message} required>
                      {(p) => <Input {...p} autoComplete="off" {...register(`privateDetails.${i}.answer` as const)} />}
                    </Field>
                    <div><Button variant="ghost" size="sm" onClick={() => details.remove(i)} icon={<Trash2 className="size-4" aria-hidden />}>Remove</Button></div>
                  </div>
                </fieldset>
              ))}
              {details.fields.length < 3 && (
                <Button variant="secondary" size="sm" icon={<Plus className="size-4" aria-hidden />} onClick={() => details.append({ question: '', answer: '' })}>
                  Add private detail
                </Button>
              )}
            </div>
          </Card>
        )}

        <div className="sticky bottom-0 z-10 -mx-4 flex flex-row-reverse items-center gap-3 border-t border-ink-200 bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:justify-start sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none sm:flex-row sm:justify-end">
          <Link to="/app" className="inline-flex h-12 items-center justify-center rounded-lg px-5 text-sm font-medium text-ink-700 hover:bg-ink-100">Cancel</Link>
          <Button type="submit" size="lg" loading={create.isPending} icon={<Sparkles className="size-4" aria-hidden />}>{copy.submit}</Button>
        </div>
      </form>
    </div>
  );
}
