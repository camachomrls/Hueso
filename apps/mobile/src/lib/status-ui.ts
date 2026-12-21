import type { Ionicons } from '@expo/vector-icons';
import type {
  ApplicationStatus,
  DirectRequestStatus,
  GigStatus,
  PortfolioPlatform,
} from '@hueso/shared';
import type { BadgeTone } from '../components/ui/Badge';

export interface StatusPresentation {
  label: string;
  tone: BadgeTone;
  showDot?: boolean;
}

export function getGigStatusPresentation(status: GigStatus): StatusPresentation {
  switch (status) {
    case 'OPEN':
      return { label: 'ABIERTO', tone: 'success', showDot: true };
    case 'FILLED':
      return { label: 'CUBIERTO', tone: 'neutral' };
    case 'EXPIRED':
      return { label: 'VENCIDO', tone: 'neutral' };
    case 'CANCELLED':
      return { label: 'CANCELADO', tone: 'danger' };
  }
}

export function getApplicationStatusPresentation(status: ApplicationStatus): StatusPresentation {
  switch (status) {
    case 'ACCEPTED':
      return { label: 'ACEPTADA', tone: 'success', showDot: true };
    case 'PENDING':
      return { label: 'PENDIENTE', tone: 'accent' };
    case 'REJECTED':
      return { label: 'NO SELECCIONADO', tone: 'neutral' };
    case 'WITHDRAWN':
      return { label: 'RETIRADA', tone: 'neutral' };
    case 'REVOKED':
      return { label: 'BAJA / CANCELADA', tone: 'danger' };
  }
}

export function getDirectRequestStatusPresentation(
  status: DirectRequestStatus,
): StatusPresentation {
  switch (status) {
    case 'ACCEPTED':
      return { label: 'ACEPTADA', tone: 'success', showDot: true };
    case 'PENDING':
      return { label: 'PENDIENTE', tone: 'accent' };
    case 'REJECTED':
      return { label: 'RECHAZADA', tone: 'neutral' };
    case 'CANCELLED':
      return { label: 'CANCELADA', tone: 'danger' };
  }
}

export function getPlatformIcon(platform: PortfolioPlatform): keyof typeof Ionicons.glyphMap {
  switch (platform) {
    case 'INSTAGRAM':
      return 'logo-instagram';
    case 'YOUTUBE':
      return 'logo-youtube';
    case 'TIKTOK':
      return 'logo-tiktok';
    case 'SPOTIFY':
      return 'musical-notes-outline';
    case 'FACEBOOK':
      return 'logo-facebook';
    case 'WEBSITE':
      return 'globe-outline';
    case 'SOUNDCLOUD':
      return 'cloud-outline';
    case 'OTHER':
    default:
      return 'link-outline';
  }
}
