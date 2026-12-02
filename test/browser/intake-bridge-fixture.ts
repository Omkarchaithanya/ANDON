export async function invoke<T = unknown>(_functionKey: string, _payload?: unknown): Promise<T> {
  throw new Error('The intake fixture supplies explicit reader/source-open props; Forge invoke is not used.');
}

export const router = {
  open: async (_location: unknown): Promise<void> => undefined,
  navigate: async (_location: unknown): Promise<void> => undefined,
  reload: async (): Promise<void> => undefined,
};
