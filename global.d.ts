// global.d.ts
export {};

import type { OfflineDirectSigner, OfflineSigner } from "@cosmjs/proto-signing";

declare global {
  interface Window {
    keplr?: {
      experimentalSuggestChain: (config: any) => Promise<void>;
      enable: (chainId: string | string[]) => Promise<void>;
      getOfflineSignerAuto: (
        chainId: string
      ) => Promise<OfflineSigner & OfflineDirectSigner>;
    };
  }
}
