import { describe, expect, it } from 'vitest';
import {
  APPLICATION_STATUSES,
  DIRECT_REQUEST_STATUSES,
  createDirectRequestSchema,
  createGigRequestSchema,
  createReviewRequestSchema,
  hasStrictTimeOverlap,
  listDirectRequestsQuerySchema,
  listMusiciansQuerySchema,
  musicianCalendarQuerySchema,
  normalizeMexicanWhatsappPhone,
  normalizeProficiencyLevel,
  publicMusicianProfileSchema,
  publicProfileSchema,
  respondDirectRequestSchema,
  revokeApplicationRequestSchema,
  updateMyProfileRequestSchema,
  uploadBannerResponseSchema,
  whatsappPhoneSchema,
} from '../index.js';

describe('@hueso/shared contracts', () => {
  it('normalizes 10-digit and +52 Mexican WhatsApp numbers cleanly', () => {
    expect(normalizeMexicanWhatsappPhone('961-123-4567')).toBe('529611234567');
    expect(normalizeMexicanWhatsappPhone('+52 1 961 123 4567')).toBe('529611234567');
    expect(whatsappPhoneSchema.parse('961 234 5678')).toBe('529612345678');
    expect(() => whatsappPhoneSchema.parse('12345')).toThrow();
  });

  it('uses strict half-open interval overlap so back-to-back gigs are allowed', () => {
    // Back-to-back: 16:00-20:00 and 20:00-00:00 -> NO conflict
    expect(
      hasStrictTimeOverlap(
        '2026-12-20T16:00:00-06:00',
        '2026-12-20T20:00:00-06:00',
        '2026-12-20T20:00:00-06:00',
        '2026-12-21T00:00:00-06:00',
      ),
    ).toBe(false);

    // Adjacent in reverse order -> NO conflict
    expect(
      hasStrictTimeOverlap(
        '2026-12-20T20:00:00-06:00',
        '2026-12-21T00:00:00-06:00',
        '2026-12-20T16:00:00-06:00',
        '2026-12-20T20:00:00-06:00',
      ),
    ).toBe(false);

    // Overlapping by 1 minute -> CONFLICT
    expect(
      hasStrictTimeOverlap(
        '2026-12-20T16:00:00-06:00',
        '2026-12-20T20:01:00-06:00',
        '2026-12-20T20:00:00-06:00',
        '2026-12-21T00:00:00-06:00',
      ),
    ).toBe(true);
  });

  it('enforces single primary instrument and HTTPS portfolio links on profile updates', () => {
    const valid = updateMyProfileRequestSchema.safeParse({
      displayName: 'Carlos Marimba',
      municipalityId: 1,
      bio: 'Marimbista profesional en Tuxtla Gutiérrez.',
      yearsExperience: 8,
      whatsappPhone: '9611112233',
      ownsInstrument: true,
      ownsTransportation: true,
      instruments: [
        { instrumentId: 1, proficiencyLevel: 'PRO', isPrimary: true },
        { instrumentId: 2, proficiencyLevel: 'INTERMEDIATE', isPrimary: false },
      ],
      genreIds: [1, 3],
      portfolioLinks: [
        {
          platform: 'YOUTUBE',
          label: 'En vivo San Cristóbal',
          url: 'https://youtube.com/watch?v=abc123',
        },
      ],
    });
    expect(valid.success).toBe(true);

    const missingPrimary = updateMyProfileRequestSchema.safeParse({
      displayName: 'Carlos Marimba',
      municipalityId: 1,
      yearsExperience: 8,
      ownsInstrument: true,
      ownsTransportation: false,
      instruments: [{ instrumentId: 1, proficiencyLevel: 'PRO', isPrimary: false }],
      genreIds: [1],
      portfolioLinks: [],
    });
    expect(missingPrimary.success).toBe(false);

    const insecureUrl = updateMyProfileRequestSchema.safeParse({
      displayName: 'Carlos Marimba',
      municipalityId: 1,
      yearsExperience: 8,
      ownsInstrument: true,
      ownsTransportation: false,
      instruments: [],
      genreIds: [],
      portfolioLinks: [
        {
          platform: 'INSTAGRAM',
          label: 'IG',
          url: 'http://instagram.com/carlos',
        },
      ],
    });
    expect(insecureUrl.success).toBe(false);
  });

  it('validates gig creation and accepted-musician revoke payloads', () => {
    expect(APPLICATION_STATUSES).toContain('REVOKED');
    expect(revokeApplicationRequestSchema.parse({})).toEqual({ reopenGig: true });

    const validGig = createGigRequestSchema.safeParse({
      title: 'Suplencia urgente de marimba',
      municipalityId: 1,
      eventDate: '2026-12-24',
      startTime: '20:00',
      endTime: '02:00',
      estimatedPayMxn: 2500,
      dressCode: 'REGIONAL',
      isUrgent: true,
      instrumentIds: [1],
      primaryInstrumentId: 1,
      genreIds: [1],
    });
    expect(validGig.success).toBe(true);
  });

  it('validates enriched Phase 6 profile constraints and musician directory query schema', () => {
    const baseProfile = {
      displayName: 'Elena Sax',
      municipalityId: 1,
      yearsExperience: 5,
      ownsInstrument: true,
      ownsTransportation: false,
      instruments: [{ instrumentId: 1, isPrimary: true }],
      genreIds: [1],
      portfolioLinks: [],
    };

    const bio600 = updateMyProfileRequestSchema.safeParse({
      ...baseProfile,
      bio: 'a'.repeat(600),
      portfolioLinks: [
        { platform: 'FACEBOOK', url: 'https://facebook.com/elenasax' },
        { platform: 'WEBSITE', label: 'Portafolio', url: 'https://elenasax.mx' },
      ],
    });
    expect(bio600.success).toBe(true);
    if (bio600.success) {
      expect(bio600.data.instruments[0]?.proficiencyLevel).toBe('INTERMEDIATE');
    }

    const bio601 = updateMyProfileRequestSchema.safeParse({
      ...baseProfile,
      bio: 'a'.repeat(601),
    });
    expect(bio601.success).toBe(false);

    const sevenLinks = updateMyProfileRequestSchema.safeParse({
      ...baseProfile,
      portfolioLinks: Array.from({ length: 7 }, (_, i) => ({
        platform: 'INSTAGRAM' as const,
        url: `https://instagram.com/user${i}`,
      })),
    });
    expect(sevenLinks.success).toBe(false);

    expect(normalizeProficiencyLevel('BEGINNER')).toBe('BASIC');
    expect(normalizeProficiencyLevel('PROFESSIONAL')).toBe('PRO');
    const parsedQuery = listMusiciansQuerySchema.parse({
      q: 'coita',
      instrumentId: '3',
      experienceLevel: 'PROFESSIONAL',
      page: '2',
      pageSize: '12',
    });
    expect(parsedQuery.instrumentId).toBe(3);
    expect(parsedQuery.experienceLevel).toBe('PROFESSIONAL');
    expect(parsedQuery.page).toBe(2);
    expect(parsedQuery.pageSize).toBe(12);
  });

  it('validates Phase 7 calendar query and direct request contracts', () => {
    expect(DIRECT_REQUEST_STATUSES).toEqual(['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED']);
    expect(musicianCalendarQuerySchema.parse({ month: '2026-12' })).toEqual({ month: '2026-12' });
    expect(musicianCalendarQuerySchema.safeParse({ month: '2026-13' }).success).toBe(false);
    expect(musicianCalendarQuerySchema.safeParse({ month: '26-12' }).success).toBe(false);

    const validDirect = createDirectRequestSchema.safeParse({
      musicianId: '11111111-1111-4111-8111-111111111111',
      title: 'Boda en San Cristóbal',
      municipalityId: 78,
      zoneDetail: 'Centro',
      instrumentId: 1,
      genreId: 2,
      eventDate: '2026-12-26',
      startTime: '21:00',
      endTime: '01:00',
      offeredPayMxn: 3200,
      dressCode: 'FORMAL',
      dressCodeNotes: 'Traje negro',
      notes: 'Llegar 30 min antes',
    });
    expect(validDirect.success).toBe(true);

    const invalidDirect = createDirectRequestSchema.safeParse({
      musicianId: 'not-a-uuid',
      title: 'No',
      municipalityId: 0,
      instrumentId: 1,
      eventDate: '26-12-2026',
      startTime: '25:00',
      endTime: '01:00',
      offeredPayMxn: 50,
      dressCode: 'FORMAL',
    });
    expect(invalidDirect.success).toBe(false);

    expect(
      respondDirectRequestSchema.safeParse({ responseNote: 'Con gusto confirmo.' }).success,
    ).toBe(true);
    expect(respondDirectRequestSchema.safeParse({ responseNote: 'x'.repeat(501) }).success).toBe(
      false,
    );
    expect(listDirectRequestsQuerySchema.parse({ status: 'ACCEPTED', page: '2' })).toEqual({
      status: 'ACCEPTED',
      page: 2,
      pageSize: 20,
    });
  });

  it('validates Phase 8 review creation and musician rating filters', () => {
    const validGigReview = createReviewRequestSchema.safeParse({
      sourceType: 'GIG',
      gigId: '11111111-1111-4111-8111-111111111111',
      revieweeId: '22222222-2222-4222-8222-222222222222',
      rating: 5,
      tags: ['PUNTUAL', 'BUEN_NIVEL'],
      comment: 'Excelente ejecución y puntualidad.',
    });
    expect(validGigReview.success).toBe(true);

    const validDirectReview = createReviewRequestSchema.safeParse({
      sourceType: 'DIRECT_REQUEST',
      directRequestId: '33333333-3333-4333-8333-333333333333',
      revieweeId: '22222222-2222-4222-8222-222222222222',
      rating: 4,
    });
    expect(validDirectReview.success).toBe(true);

    // XOR violation: GIG with both IDs
    expect(
      createReviewRequestSchema.safeParse({
        sourceType: 'GIG',
        gigId: '11111111-1111-4111-8111-111111111111',
        directRequestId: '33333333-3333-4333-8333-333333333333',
        revieweeId: '22222222-2222-4222-8222-222222222222',
        rating: 5,
      }).success,
    ).toBe(false);

    // >3 tags, duplicate tags, rating out of range, >500 chars
    expect(
      createReviewRequestSchema.safeParse({
        sourceType: 'GIG',
        gigId: '11111111-1111-4111-8111-111111111111',
        revieweeId: '22222222-2222-4222-8222-222222222222',
        rating: 5,
        tags: ['PUNTUAL', 'BUEN_NIVEL', 'BUENA_ACTITUD', 'PAGO_CUMPLIDO'],
      }).success,
    ).toBe(false);

    expect(
      createReviewRequestSchema.safeParse({
        sourceType: 'GIG',
        gigId: '11111111-1111-4111-8111-111111111111',
        revieweeId: '22222222-2222-4222-8222-222222222222',
        rating: 5,
        tags: ['PUNTUAL', 'PUNTUAL'],
      }).success,
    ).toBe(false);

    expect(
      createReviewRequestSchema.safeParse({
        sourceType: 'GIG',
        gigId: '11111111-1111-4111-8111-111111111111',
        revieweeId: '22222222-2222-4222-8222-222222222222',
        rating: 6,
      }).success,
    ).toBe(false);

    expect(
      createReviewRequestSchema.safeParse({
        sourceType: 'GIG',
        gigId: '11111111-1111-4111-8111-111111111111',
        revieweeId: '22222222-2222-4222-8222-222222222222',
        rating: 5,
        comment: 'a'.repeat(501),
      }).success,
    ).toBe(false);

    expect(listMusiciansQuerySchema.parse({ minRating: '4.5', sort: 'rating' })).toMatchObject({
      minRating: 4.5,
      sort: 'rating',
    });
  });

  it('validates optional cover banner contracts on profile schemas', () => {
    expect(
      uploadBannerResponseSchema.safeParse({
        bannerUrl: 'https://res.cloudinary.com/demo/image/upload/hueso/banners/sample.jpg',
      }).success,
    ).toBe(true);
    expect(uploadBannerResponseSchema.safeParse({ bannerUrl: 'not-a-url' }).success).toBe(false);

    const basePublic = {
      id: '11111111-1111-4111-8111-111111111111',
      userId: '22222222-2222-4222-8222-222222222222',
      displayName: 'Daniel Camacho',
      avatarUrl: null,
      bannerUrl: null,
      location: null,
      bio: null,
      yearsExperience: 0,
      ownsInstrument: true,
      ownsTransportation: false,
      isVerified: false,
      isProfileComplete: false,
      instruments: [],
      genres: [],
      portfolioLinks: [],
      averageRating: null,
      reviewsCount: 0,
    };

    expect(publicProfileSchema.safeParse(basePublic).success).toBe(true);
    expect(
      publicMusicianProfileSchema.safeParse({
        ...basePublic,
        bannerUrl: 'https://res.cloudinary.com/demo/image/upload/hueso/banners/stage.jpg',
        completedGigsCount: 3,
      }).success,
    ).toBe(true);
  });
});
