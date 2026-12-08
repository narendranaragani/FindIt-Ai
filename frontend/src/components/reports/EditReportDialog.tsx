import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { foundItemsApi } from '../../api/foundItems.api';
import { lostItemsApi } from '../../api/lostItems.api';
import { useToast } from '../../context/ToastContext';
import type { Report } from '../../types/api';
import { errorMessage } from '../../utils/errors';
import { fromLocalInput, toLocalInputValue } from '../../utils/format';
import { Dialog } from '../common/Dialog';
import { Button, Field, Input, Textarea } from '../common/ui';

const schema = z.object({
  title: z.string().trim().min(3, 'At least 3 characters').max(120),
  category: z.string().trim().min(2, 'At least 2 characters').max(50),
  brand: z.string().trim().max(80).optional().or(z.literal('')),
  color: z.string().trim().min(2, 'At least 2 characters').max(50),
  description: z.string().trim().min(10, 'At least 10 characters').max(2000),
  distinctiveFeatures: z.string().trim().max(500).optional().or(z.literal('')),
  location: z.string().trim().min(2, 'At least 2 characters').max(200),
  dateTime: z.string().min(1, 'Choose a date and time').refine((v) => new Date(v).getTime() <= Date.now() + 3600_000, 'The date cannot be in the future'),
});
type Values = z.infer<typeof schema>;

export function EditReportDialog({ report, open, onClose }: { report: Report; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: report.title, category: report.category, brand: report.brand ?? '', color: report.color, description: report.description,
      distinctiveFeatures: report.distinctiveFeatures ?? '', location: report.location, dateTime: toLocalInputValue(new Date(report.date)),
    },
  });

  const save = useMutation({
    mutationFn: async (v: Values): Promise<unknown> => {
      const common = {
        title: v.title, category: v.category, brand: v.brand?.trim() ? v.brand.trim() : null, color: v.color,
        description: v.description, distinctiveFeatures: v.distinctiveFeatures?.trim() ? v.distinctiveFeatures.trim() : null,
      };
      return report.kind === 'lost'
        ? lostItemsApi.update(report.id, { ...common, lastSeenLocation: v.location, lastSeenDate: fromLocalInput(v.dateTime) })
        : foundItemsApi.update(report.id, { ...common, foundLocation: v.location, foundDate: fromLocalInput(v.dateTime) });
    },
    onSuccess: () => {
      toast.success('Report updated.');
      void queryClient.invalidateQueries({ queryKey: ['report', report.kind, report.id] });
      void queryClient.invalidateQueries({ queryKey: [report.kind === 'lost' ? 'lost-items' : 'found-items'] });
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit report"
      description="Changes apply immediately. Matching is not re-run automatically."
      size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="edit-report" loading={save.isPending}>Save changes</Button></>}
    >
      <form id="edit-report" onSubmit={handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field className="sm:col-span-2" label="Title" error={formState.errors.title?.message} required>{(p) => <Input {...p} {...register('title')} />}</Field>
        <Field label="Category" error={formState.errors.category?.message} required>{(p) => <Input {...p} {...register('category')} />}</Field>
        <Field label="Brand" error={formState.errors.brand?.message}>{(p) => <Input {...p} {...register('brand')} />}</Field>
        <Field label="Colour" error={formState.errors.color?.message} required>{(p) => <Input {...p} {...register('color')} />}</Field>
        <Field label={report.kind === 'lost' ? 'Last seen location' : 'Found location'} error={formState.errors.location?.message} required>{(p) => <Input {...p} {...register('location')} />}</Field>
        <Field className="sm:col-span-2" label={report.kind === 'lost' ? 'Last seen date and time' : 'Found date and time'} error={formState.errors.dateTime?.message} required>{(p) => <Input {...p} type="datetime-local" {...register('dateTime')} />}</Field>
        <Field className="sm:col-span-2" label="Description" error={formState.errors.description?.message} required>{(p) => <Textarea {...p} rows={4} {...register('description')} />}</Field>
        <Field className="sm:col-span-2" label="Distinctive features" error={formState.errors.distinctiveFeatures?.message}>{(p) => <Textarea {...p} rows={2} {...register('distinctiveFeatures')} />}</Field>
      </form>
    </Dialog>
  );
}
