'use server';

import { revalidatePath } from 'next/cache';
import { getCurrentUser } from '@/server/session';
import { createReview } from '@/server/social';
import { num, safely, str, type ActionState } from '@/lib/actions';

export async function reviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return safely(async () => {
    const id = str(fd, 'bookingId');
    await createReview(await getCurrentUser(), id, { rating: num(fd, 'rating'), comment: str(fd, 'comment') });
    revalidatePath(`/bookings/${id}`);
    return 'Thanks! Your review is posted.'; // translated by safely()
  });
}
