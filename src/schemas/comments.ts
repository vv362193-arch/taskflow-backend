import { z } from "zod";

const mentionEntry = z.object({
  userId: z.string(),
  name: z.string(),
});

export const createCommentSchema = z.object({
  params: z.object({
    taskId: z.string().uuid(),
  }),
  body: z.object({
    text: z.string().min(1).max(5000),
    mentions: z.array(mentionEntry).default([]),
    user_id: z.string().optional(),
    user_name: z.string().optional(),
  }),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>["body"];
