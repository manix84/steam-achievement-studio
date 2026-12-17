import koffi from 'koffi';

export interface LibraryProbeResult {
  status: 'loaded' | 'failed';
  error: string | null;
}

export const probeNativeLibrary = (libraryPath: string): LibraryProbeResult => {
  try {
    const library = koffi.load(libraryPath);
    library.unload();
    return { status: 'loaded', error: null };
  } catch (error: unknown) {
    return {
      status: 'failed',
      error: error instanceof Error ? error.message : 'Unknown native library loading error',
    };
  }
};
