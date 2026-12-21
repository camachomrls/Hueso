import type { WhatsappHandoffDto } from '@hueso/shared';

export interface BuildWhatsappHandoffParams {
  direction: 'ORGANIZER_TO_APPLICANT' | 'APPLICANT_TO_ORGANIZER';
  organizerName: string;
  applicantName: string;
  targetPhoneDigits: string;
  gigTitle: string;
  instrumentName: string;
  eventDate: string;
  startTime: string;
  municipalityName: string;
}

export function buildWhatsappHandoff(params: BuildWhatsappHandoffParams): WhatsappHandoffDto {
  const targetName =
    params.direction === 'ORGANIZER_TO_APPLICANT' ? params.applicantName : params.organizerName;

  const message =
    params.direction === 'ORGANIZER_TO_APPLICANT'
      ? `Hola ${params.applicantName}, te escribo desde Hueso. ¡Quedaste confirmado para el hueso "${params.gigTitle}" (${params.instrumentName}) el ${params.eventDate} a las ${params.startTime} en ${params.municipalityName}! ¿Coordinamos detalles por aquí?`
      : `Hola ${params.organizerName}, soy ${params.applicantName} de Hueso. ¡Gracias por aceptarme para "${params.gigTitle}" (${params.instrumentName}) el ${params.eventDate} a las ${params.startTime} en ${params.municipalityName}! Quedo al pendiente para coordinar.`;

  return {
    targetName,
    phoneDigits: params.targetPhoneDigits,
    url: `https://wa.me/${params.targetPhoneDigits}?text=${encodeURIComponent(message)}`,
  };
}

export interface BuildDirectRequestWhatsappHandoffParams {
  direction: 'MUSICIAN_TO_REQUESTER' | 'REQUESTER_TO_MUSICIAN';
  requesterName: string;
  musicianName: string;
  targetPhoneDigits: string;
  title: string;
  instrumentName: string;
  eventDate: string;
  startTime: string;
  municipalityName: string;
}

export function buildDirectRequestWhatsappHandoff(
  params: BuildDirectRequestWhatsappHandoffParams,
): WhatsappHandoffDto {
  const targetName =
    params.direction === 'MUSICIAN_TO_REQUESTER' ? params.requesterName : params.musicianName;

  const message =
    params.direction === 'MUSICIAN_TO_REQUESTER'
      ? `Hola ${params.requesterName}, soy ${params.musicianName} de Hueso. ¡Acepté tu solicitud directa "${params.title}" (${params.instrumentName}) para el ${params.eventDate} a las ${params.startTime} en ${params.municipalityName}! ¿Coordinamos detalles por aquí?`
      : `Hola ${params.musicianName}, soy ${params.requesterName} de Hueso. ¡Gracias por aceptar mi solicitud directa "${params.title}" (${params.instrumentName}) para el ${params.eventDate} a las ${params.startTime} en ${params.municipalityName}! Quedo atento para coordinar.`;

  return {
    targetName,
    phoneDigits: params.targetPhoneDigits,
    url: `https://wa.me/${params.targetPhoneDigits}?text=${encodeURIComponent(message)}`,
  };
}
