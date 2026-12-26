import { CurrentUser as AuthCurrentUser } from '@nestjs/authentication';

/**
 * The authenticated Supabase identity (`SupabaseIdentity`) for this request.
 * `@CurrentUser('id')` gives just the user's UUID. Only use on routes that
 * require authentication (the default).
 */
export const CurrentUser = AuthCurrentUser;

/** The authenticated user's UUID (Supabase `sub`, equal to `users.id`). */
export const CurrentUserId = () => AuthCurrentUser('id');
