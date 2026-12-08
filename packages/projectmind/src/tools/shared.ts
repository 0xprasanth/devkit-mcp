import { ErrorCode, McpError, type CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { errorPayload } from "../errors.ts";
import { z } from "zod";

export const text = z.string().trim().min(1);
export const optionalModule = text.optional();
export const id = z.number().int().positive();

/** Wrap a value in one MCP text content item. Strings pass through and structured values become indented JSON. */
export function result(value: unknown) {
  return {
    content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
  };
}

/** Return application failures in the MCP tool result while preserving successful responses. */
export function withToolErrors<Args extends unknown[]>(
  handler: (...args: Args) => CallToolResult | Promise<CallToolResult>,
) {
  return async (...args: Args): Promise<CallToolResult> => {
    try {
      return await handler(...args);
    } catch (cause) {
      const structuredContent = errorPayload(cause);
      return {
        content: [{ type: "text", text: structuredContent.error.message }],
        structuredContent,
        isError: true,
      };
    }
  };
}

/** Keep resource and prompt errors on the MCP protocol and redact internal diagnostics. */
export function withProtocolErrors<Args extends unknown[], Output>(
  handler: (...args: Args) => Output | Promise<Output>,
) {
  return async (...args: Args): Promise<Output> => {
    try {
      return await handler(...args);
    } catch (cause) {
      const data = errorPayload(cause);
      throw new McpError(ErrorCode.InternalError, data.error.message, data);
    }
  };
}
