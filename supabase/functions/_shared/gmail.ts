export const base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const base64url = (text: string) => base64(text).replace(/\+/g, "-").replace(/\//g, "_");
const oneLine = (text: string) => text.replace(/[\r\n]+/g, " ");

/** Gmail "raw" message. Header values are flattened so they cannot inject headers. */
export function rawMessage(to: string, subject: string, body: string) {
  return base64url([
    `To: ${oneLine(to)}`,
    `Subject: =?UTF-8?B?${base64(oneLine(subject))}?=`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64(body),
  ].join("\r\n"));
}

export type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[] };

export function plainText(part: Part): string {
  if (part.mimeType === "text/plain" && part.body?.data) {
    const binary = atob(part.body.data.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  }
  return (part.parts ?? []).map(plainText).filter(Boolean).join("\n");
}

export const senderAddress = (from: string) => (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
