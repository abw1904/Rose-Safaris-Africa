export function headerValue(headers: Record<string, string | string[]> | undefined, name: string) {
  if (!headers) return undefined;
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name.toLowerCase());
  const value = key ? headers[key] : undefined;
  return Array.isArray(value) ? value.join(" ") : value;
}

export function parseMessageIds(value: string | undefined) {
  if (!value) return [];
  return value.match(/<[^<>\s]+>/g) ?? [];
}

export function resolveThreadRoot(messageId: string | null | undefined, headers: Record<string, string | string[]> | undefined) {
  const references = parseMessageIds(headerValue(headers, "references"));
  if (references.length) return references[0];
  const inReplyTo = parseMessageIds(headerValue(headers, "in-reply-to"))[0];
  return inReplyTo ?? messageId ?? null;
}
