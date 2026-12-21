import { relations } from 'drizzle-orm';
import { passwordResetTokens, refreshTokens, users } from './auth.js';
import { genres, instruments, municipalities, states } from './catalogs.js';
import { directRequests } from './direct-requests.js';
import { gigApplications, gigGenres, gigInstruments, gigs } from './gigs.js';
import { reviews } from './reviews.js';
import {
  musicianProfiles,
  profileBlockedDates,
  profileGenres,
  profileInstruments,
  profilePortfolioLinks,
  profileWeeklyAvailability,
} from './profiles.js';
import { localSponsors } from './sponsors.js';

export const usersRelations = relations(users, ({ one, many }) => ({
  refreshTokens: many(refreshTokens),
  passwordResetTokens: many(passwordResetTokens),
  profile: one(musicianProfiles, {
    fields: [users.id],
    references: [musicianProfiles.userId],
  }),
  organizedGigs: many(gigs),
  applications: many(gigApplications),
  sentDirectRequests: many(directRequests, { relationName: 'directRequestRequester' }),
  receivedDirectRequests: many(directRequests, { relationName: 'directRequestMusician' }),
  authoredReviews: many(reviews, { relationName: 'reviewAuthor' }),
  receivedReviews: many(reviews, { relationName: 'reviewRecipient' }),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  user: one(users, {
    fields: [refreshTokens.userId],
    references: [users.id],
  }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, {
    fields: [passwordResetTokens.userId],
    references: [users.id],
  }),
}));

export const statesRelations = relations(states, ({ many }) => ({
  municipalities: many(municipalities),
  localSponsors: many(localSponsors),
  directRequests: many(directRequests),
}));

export const municipalitiesRelations = relations(municipalities, ({ one, many }) => ({
  state: one(states, {
    fields: [municipalities.stateId],
    references: [states.id],
  }),
  profiles: many(musicianProfiles),
  gigs: many(gigs),
  localSponsors: many(localSponsors),
  directRequests: many(directRequests),
}));

export const instrumentsRelations = relations(instruments, ({ many }) => ({
  profileInstruments: many(profileInstruments),
  gigInstruments: many(gigInstruments),
  matchedApplications: many(gigApplications),
  directRequests: many(directRequests),
}));

export const genresRelations = relations(genres, ({ many }) => ({
  profileGenres: many(profileGenres),
  gigGenres: many(gigGenres),
  directRequests: many(directRequests),
}));

export const musicianProfilesRelations = relations(musicianProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [musicianProfiles.userId],
    references: [users.id],
  }),
  municipality: one(municipalities, {
    fields: [musicianProfiles.municipalityId],
    references: [municipalities.id],
  }),
  instruments: many(profileInstruments),
  genres: many(profileGenres),
  portfolioLinks: many(profilePortfolioLinks),
  weeklyAvailability: many(profileWeeklyAvailability),
  blockedDates: many(profileBlockedDates),
  reviews: many(reviews),
}));

export const profileInstrumentsRelations = relations(profileInstruments, ({ one }) => ({
  profile: one(musicianProfiles, {
    fields: [profileInstruments.profileId],
    references: [musicianProfiles.id],
  }),
  instrument: one(instruments, {
    fields: [profileInstruments.instrumentId],
    references: [instruments.id],
  }),
}));

export const profileGenresRelations = relations(profileGenres, ({ one }) => ({
  profile: one(musicianProfiles, {
    fields: [profileGenres.profileId],
    references: [musicianProfiles.id],
  }),
  genre: one(genres, {
    fields: [profileGenres.genreId],
    references: [genres.id],
  }),
}));

export const profilePortfolioLinksRelations = relations(profilePortfolioLinks, ({ one }) => ({
  profile: one(musicianProfiles, {
    fields: [profilePortfolioLinks.profileId],
    references: [musicianProfiles.id],
  }),
}));

export const profileWeeklyAvailabilityRelations = relations(
  profileWeeklyAvailability,
  ({ one }) => ({
    profile: one(musicianProfiles, {
      fields: [profileWeeklyAvailability.profileId],
      references: [musicianProfiles.id],
    }),
  }),
);

export const profileBlockedDatesRelations = relations(profileBlockedDates, ({ one }) => ({
  profile: one(musicianProfiles, {
    fields: [profileBlockedDates.profileId],
    references: [musicianProfiles.id],
  }),
  gig: one(gigs, {
    fields: [profileBlockedDates.gigId],
    references: [gigs.id],
  }),
}));

export const gigsRelations = relations(gigs, ({ one, many }) => ({
  organizer: one(users, {
    fields: [gigs.organizerUserId],
    references: [users.id],
  }),
  municipality: one(municipalities, {
    fields: [gigs.municipalityId],
    references: [municipalities.id],
  }),
  instruments: many(gigInstruments),
  genres: many(gigGenres),
  applications: many(gigApplications),
  blockedDates: many(profileBlockedDates),
  reviews: many(reviews),
}));

export const gigInstrumentsRelations = relations(gigInstruments, ({ one }) => ({
  gig: one(gigs, {
    fields: [gigInstruments.gigId],
    references: [gigs.id],
  }),
  instrument: one(instruments, {
    fields: [gigInstruments.instrumentId],
    references: [instruments.id],
  }),
}));

export const gigGenresRelations = relations(gigGenres, ({ one }) => ({
  gig: one(gigs, {
    fields: [gigGenres.gigId],
    references: [gigs.id],
  }),
  genre: one(genres, {
    fields: [gigGenres.genreId],
    references: [genres.id],
  }),
}));

export const gigApplicationsRelations = relations(gigApplications, ({ one }) => ({
  gig: one(gigs, {
    fields: [gigApplications.gigId],
    references: [gigs.id],
  }),
  applicant: one(users, {
    fields: [gigApplications.applicantUserId],
    references: [users.id],
  }),
  matchedInstrument: one(instruments, {
    fields: [gigApplications.matchedInstrumentId],
    references: [instruments.id],
  }),
}));

export const localSponsorsRelations = relations(localSponsors, ({ one }) => ({
  state: one(states, {
    fields: [localSponsors.stateId],
    references: [states.id],
  }),
  municipality: one(municipalities, {
    fields: [localSponsors.municipalityId],
    references: [municipalities.id],
  }),
}));

export const directRequestsRelations = relations(directRequests, ({ one, many }) => ({
  requester: one(users, {
    fields: [directRequests.requesterId],
    references: [users.id],
    relationName: 'directRequestRequester',
  }),
  musician: one(users, {
    fields: [directRequests.musicianId],
    references: [users.id],
    relationName: 'directRequestMusician',
  }),
  municipality: one(municipalities, {
    fields: [directRequests.municipalityId],
    references: [municipalities.id],
  }),
  instrument: one(instruments, {
    fields: [directRequests.instrumentId],
    references: [instruments.id],
  }),
  genre: one(genres, {
    fields: [directRequests.genreId],
    references: [genres.id],
  }),
  reviews: many(reviews),
}));

export const reviewsRelations = relations(reviews, ({ one }) => ({
  gig: one(gigs, {
    fields: [reviews.gigId],
    references: [gigs.id],
  }),
  directRequest: one(directRequests, {
    fields: [reviews.directRequestId],
    references: [directRequests.id],
  }),
  reviewer: one(users, {
    fields: [reviews.reviewerId],
    references: [users.id],
    relationName: 'reviewAuthor',
  }),
  reviewee: one(users, {
    fields: [reviews.revieweeId],
    references: [users.id],
    relationName: 'reviewRecipient',
  }),
}));
