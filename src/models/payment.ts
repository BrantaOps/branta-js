import { Destination } from './destination.js';
import { Platform } from './platform.js';

export interface Payment {
  description?: string;
  destinations: Destination[];
  createdDate?: string;
  /** Time to live in seconds. */
  ttl?: number;
  metadata?: string;
  /** On a lookup, the name to show: the brand name, or the platform's own name when no brand was sent. */
  platform?: string;
  /** Branta-hosted logo. Absent until hosting finishes, or when it failed. */
  platformLogoUrl?: string;
  platformLogoLightUrl?: string;
  parentPlatform?: Platform;
  /** What a shared-key platform sends with `setBrand`. A lookup does not return it, so read `platform` there. Wins over `childPlatform` when both are set. */
  brand?: Platform;
  /** @deprecated Use `brand`. */
  childPlatform?: Platform;
  isMetadataDecrypted?: boolean;
}
