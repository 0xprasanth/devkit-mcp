import { z } from "zod";

export const text = z.string().trim().min(1);
export const optionalModule = text.optional();
export const id = z.number().int().positive();

export function result(value: unknown) {
  return {
    content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  };
}
