import { z } from "zod";

export const createLabelSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(50),
    color: z.string().min(1),
    bgClass: z.string().optional(),
    textClass: z.string().optional(),
  }),
});

export type CreateLabelInput = z.infer<typeof createLabelSchema>["body"];
