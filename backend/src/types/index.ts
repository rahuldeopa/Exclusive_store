import { z } from 'zod';

export const verifyPasscodeSchema = z.object({
  passcode: z.string().trim().min(1, 'Passcode is required'),
});

export type VerifyPasscodeInput = z.infer<typeof verifyPasscodeSchema>;

export const albumStreamsSchema = z.object({
  album: z.enum(['pain']),
  passcode: z.string().trim().min(1, 'Passcode is required'),
});
