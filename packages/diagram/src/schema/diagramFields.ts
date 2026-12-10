import * as z from "zod";

export const diagramIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-zA-Z0-9_-]+$/);
export const diagramLabelSchema = z.string().min(1).max(120);
