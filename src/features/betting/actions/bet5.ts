'use server';

import type { Bet5Selection } from '@/entities/bet/lib/bet5-event';
import { Bet5SelectionSchema, placeBet5Bet } from '@/entities/bet/lib/bet5-event';
import { db } from '@/shared/db';
import { bet5Tickets } from '@/shared/db/schema';
import { ActionError, ADMIN_ERRORS, requireAdmin, requireUser, runAction } from '@/shared/utils/admin';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const Bet5UnitAmountSchema = z
  .number()
  .int()
  .min(100)
  .refine((value) => value % 100 === 0, { message: 'unitAmount must be a multiple of 100' });

// BET5 の投票を行う。本番では throw のメッセージがマスクされるため、
// 締切済み・残高不足などの想定内エラーは throw せず { success: false, error } で返す。
// 同じ requestId の投票が記録済みなら何も書き込まず、isDuplicate を true にして成功を返す。
export async function placeBet5BetAction({
  requestId,
  bet5EventId,
  eventId,
  unitAmount,
  selections,
}: {
  requestId: string;
  bet5EventId: string;
  eventId: string;
  unitAmount: number;
  selections: Bet5Selection;
}) {
  return runAction(async () => {
    const session = await requireUser();

    const requestIdValidation = z.uuid().safeParse(requestId);
    if (!requestIdValidation.success) {
      throw new ActionError(ADMIN_ERRORS.INVALID_INPUT);
    }

    const validation = Bet5SelectionSchema.safeParse(selections);
    if (!validation.success) {
      throw new ActionError('選択内容が正しくありません');
    }

    const amountValidation = Bet5UnitAmountSchema.safeParse(unitAmount);
    if (!amountValidation.success) {
      throw new ActionError('投票金額が正しくありません');
    }

    const result = await placeBet5Bet({
      requestId: requestIdValidation.data,
      userId: session.user.id,
      bet5EventId,
      unitAmount: amountValidation.data,
      selections: validation.data,
    });

    revalidatePath(`/events/${eventId}/bet5`);
    return result;
  });
}

export async function getBet5TicketsAction(bet5EventId: string) {
  await requireAdmin();

  const tickets = await db.query.bet5Tickets.findMany({
    where: eq(bet5Tickets.bet5EventId, bet5EventId),
    with: {
      user: {
        columns: {
          name: true,
        },
      },
    },
    orderBy: (bet5Tickets, { desc }) => [desc(bet5Tickets.createdAt)],
  });

  return tickets;
}
