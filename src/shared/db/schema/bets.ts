import { type BetDetail } from '@/entities/bet/constants';
import {
  bigint,
  boolean,
  index,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { betTypeEnum } from './bet-type';
import { events } from './events';
import { raceInstances, raceStatusEnum } from './races';
import { wallets } from './wallets';

export const betStatusEnum = pgEnum('bet_status', ['PENDING', 'HIT', 'LOST', 'REFUNDED']);

export const betGroups = pgTable(
  'bet_group',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    raceId: uuid('race_id')
      .notNull()
      .references(() => raceInstances.id, { onDelete: 'cascade' }),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => wallets.id, { onDelete: 'cascade' }),
    type: betTypeEnum('type').notNull(),
    totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
    // 応援馬券として同時に買った単勝と複勝の 2 行を結ぶ番号。2 行に同じ値が入り、ほかの買い方では null
    supportId: uuid('support_id'),
    // 購入 1 回ごとに画面側が振る番号。応答が途切れて同じ購入が再送されたときに二重の記録を防ぐ。
    // 応援の 2 行には同じ値が入る。この列を足す前の購入では null
    requestId: uuid('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // 利用者の照会は常に userId と raceId の組なので複合 1 本に集約する。
    // 管理画面の馬券タブは raceId 単独で引くが、最大 30 人の運用では表が小さく索引を足していない
    index('bet_group_user_race_idx').on(table.userId, table.raceId),
    // ユーザー削除時のカスケードが betGroups を walletId で辿るため残す
    index('bet_group_wallet_idx').on(table.walletId),
    uniqueIndex('bet_group_request_unique_idx').on(table.userId, table.requestId, table.type),
  ]
);

export const bets = pgTable(
  'bet',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    raceId: uuid('race_id')
      .notNull()
      .references(() => raceInstances.id, { onDelete: 'cascade' }),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => wallets.id, { onDelete: 'cascade' }),
    betGroupId: uuid('bet_group_id')
      .notNull()
      .references(() => betGroups.id, { onDelete: 'cascade' }),
    details: jsonb('details').$type<BetDetail>().notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    odds: numeric('odds'),
    payout: bigint('payout', { mode: 'number' }),
    status: betStatusEnum('status').default('PENDING').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('bet_race_idx').on(table.raceId),
    index('bet_user_idx').on(table.userId),
    index('bet_group_idx').on(table.betGroupId),
    index('bet_wallet_idx').on(table.walletId),
  ]
);

export const bet5Events = pgTable(
  'bet5_event',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventId: uuid('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    race1Id: uuid('race1_id')
      .notNull()
      .references(() => raceInstances.id),
    race2Id: uuid('race2_id')
      .notNull()
      .references(() => raceInstances.id),
    race3Id: uuid('race3_id')
      .notNull()
      .references(() => raceInstances.id),
    race4Id: uuid('race4_id')
      .notNull()
      .references(() => raceInstances.id),
    race5Id: uuid('race5_id')
      .notNull()
      .references(() => raceInstances.id),
    initialPot: bigint('initial_pot', { mode: 'number' }).default(0).notNull(),
    status: raceStatusEnum('status').default('SCHEDULED').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [uniqueIndex('bet5_event_event_id_unique_idx').on(table.eventId)]
);

export const bet5Tickets = pgTable(
  'bet5_ticket',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bet5EventId: uuid('bet5_event_id')
      .notNull()
      .references(() => bet5Events.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    walletId: uuid('wallet_id')
      .notNull()
      .references(() => wallets.id, { onDelete: 'cascade' }),
    race1HorseIds: jsonb('race1_horse_ids').$type<string[]>().notNull(),
    race2HorseIds: jsonb('race2_horse_ids').$type<string[]>().notNull(),
    race3HorseIds: jsonb('race3_horse_ids').$type<string[]>().notNull(),
    race4HorseIds: jsonb('race4_horse_ids').$type<string[]>().notNull(),
    race5HorseIds: jsonb('race5_horse_ids').$type<string[]>().notNull(),
    amount: bigint('amount', { mode: 'number' }).notNull(),
    isWin: boolean('is_win'),
    payout: bigint('payout', { mode: 'number' }),
    // bet_group の request_id と同じく、再送による二重の投票を防ぐ番号
    requestId: uuid('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('bet5_ticket_event_idx').on(table.bet5EventId),
    index('bet5_ticket_user_idx').on(table.userId),
    uniqueIndex('bet5_ticket_request_unique_idx').on(table.userId, table.requestId),
  ]
);
