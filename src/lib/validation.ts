import { z } from 'zod';

export const workloadInputSchema = z.object({
  name: z
    .string()
    .trim()
    .max(120, 'Scenario name must be 120 characters or fewer')
    .optional()
    .default('Untitled Scenario'),
  users: z.coerce
    .number({ invalid_type_error: 'Users must be a valid number' })
    .int('Users must be a whole number')
    .min(1, 'Users must be at least 1')
    .max(10_000_000, 'Users cannot exceed 10,000,000'),
  hourlyTraffic: z
    .array(
      z.coerce
        .number({ invalid_type_error: 'Each hourly traffic value must be a number' })
        .finite('Traffic values must be finite numbers')
        .min(0, 'Traffic (req/s) cannot be negative')
        .max(100_000, 'Traffic (req/s) cannot exceed 100,000')
    )
    .length(24, 'Exactly 24 hourly traffic values (hours 0–23) are required'),
  storageGb: z.coerce
    .number({ invalid_type_error: 'Storage must be a valid number' })
    .finite('Storage must be a finite number')
    .min(0, 'Storage cannot be negative')
    .max(10_000_000, 'Storage cannot exceed 10,000,000 GB'),
  dataOutGb: z.coerce
    .number({ invalid_type_error: 'Data transfer out must be a valid number' })
    .finite('Data transfer out must be a finite number')
    .min(0, 'Data transfer out cannot be negative')
    .max(10_000_000, 'Data transfer out cannot exceed 10,000,000 GB'),
  needsOsControl: z.boolean().default(false),
  dataOnCampus: z.boolean().default(false),
  sharedCommunity: z.boolean().optional().default(false),
  preferredVmSize: z
    .enum(['auto', 'small', 'medium', 'large'])
    .optional()
    .default('auto'),
});

export type ValidatedWorkloadInput = z.infer<typeof workloadInputSchema>;

export const saveScenarioSchema = workloadInputSchema.extend({
  name: z
    .string()
    .trim()
    .min(1, 'Please enter a scenario name before saving')
    .max(120, 'Scenario name must be 120 characters or fewer'),
});

export const parseWorkloadPromptSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, 'Please describe your workload in at least 10 characters')
    .max(1500, 'Description must be 1,500 characters or fewer'),
});

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
      return `${path}${issue.message}`;
    })
    .join('; ');
}
