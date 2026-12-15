/** Minimal Buffer for envelope.ts's size check (Buffer.byteLength) in the browser. */
const enc = new TextEncoder();
export const Buffer = {
  byteLength(text: string): number {
    return enc.encode(text).length;
  },
};
