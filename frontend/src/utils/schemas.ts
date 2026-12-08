import { z } from 'zod';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be ${max} characters or fewer`)
    .optional()
    .or(z.literal(''));

const pastDateTime = z
  .string()
  .min(1, 'Choose a date and time')
  .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Enter a valid date and time')
  .refine((v) => new Date(v).getTime() <= Date.now() + 60 * 60 * 1000, 'The date cannot be in the future');

const itemBase = {
  title: z.string().trim().min(3, 'At least 3 characters').max(120, 'At most 120 characters'),
  category: z.string().trim().min(2, 'Choose or type a category').max(50, 'At most 50 characters'),
  brand: optionalText(80),
  primaryColor: z.string().trim().min(2, 'Enter a colour').max(30, 'At most 30 characters'),
  secondaryColors: optionalText(20),
  description: z.string().trim().min(10, 'Describe the item in at least 10 characters').max(2000, 'At most 2000 characters'),
  distinctiveFeatures: optionalText(500),
};

export const lostItemSchema = z.object({
  ...itemBase,
  location: z.string().trim().min(2, 'Enter a location').max(200, 'At most 200 characters'),
  dateTime: pastDateTime,
});

export const foundItemSchema = z.object({
  ...itemBase,
  location: z.string().trim().min(2, 'Enter a location').max(200, 'At most 200 characters'),
  dateTime: pastDateTime,
  privateDetails: z
    .array(
      z.object({
        question: z.string().trim().min(5, 'At least 5 characters').max(200, 'At most 200 characters'),
        answer: z.string().trim().min(2, 'At least 2 characters').max(200, 'At most 200 characters'),
      })
    )
    .max(3, 'You can add up to 3 private details'),
});

export type LostItemFormValues = z.infer<typeof lostItemSchema>;
export type FoundItemFormValues = z.infer<typeof foundItemSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
});

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(100),
    email: z.string().trim().email('Enter a valid email address'),
    password: z.string().min(8, 'Use at least 8 characters').max(128),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const forgotSchema = z.object({ email: z.string().trim().email('Enter a valid email address') });

export const handoverSchema = z.object({
  location: z.string().trim().min(2, 'Enter a handover location').max(200),
  dateTime: z
    .string()
    .min(1, 'Choose a date and time')
    .refine((v) => new Date(v).getTime() > Date.now(), 'Choose a time in the future'),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name').max(100),
});

/** Combines the primary colour with secondary colours into the single backend `color` field. */
export function joinColors(primary: string, secondary?: string): string {
  const extra = (secondary ?? '')
    .split(/[,/]/)
    .map((c) => c.trim())
    .filter(Boolean);
  return [primary.trim(), ...extra].join(', ').slice(0, 50);
}
