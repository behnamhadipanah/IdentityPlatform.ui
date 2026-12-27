export { Action } from '@ip/shared';

/** One value per non-empty line, trimmed. Used for URI and scope lists. */
export function lines(text: string): string[] {
  return text
    .split(/\r?\n|[,،]/)
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}
