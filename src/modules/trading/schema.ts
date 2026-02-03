import { pgTable, serial, text, timestamp, boolean, decimal, pgEnum, integer } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// Enums
export const exchangeEnum = pgEnum('exchange', ['binance', 'bybit']);
export const tradeStatusEnum = pgEnum('trade_status', ['open', 'closed', 'canceled']);
export const tradeSideEnum = pgEnum('trade_side', ['buy', 'sell']);

// Trading Accounts (API Keys)
export const tradingAccounts = pgTable('trading_accounts', {
    id: serial('id').primaryKey(),
    userId: text('user_id').notNull(), // Clerk User ID

    label: text('label').notNull(), // "Main Binance", "Bot Account"
    exchange: exchangeEnum('exchange').notNull(),

    apiKey: text('api_key').notNull(), // ENCRYPTED
    apiSecret: text('api_secret').notNull(), // ENCRYPTED

    isActive: boolean('is_active').default(true),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
});

// Trades History & Active Positions
export const trades = pgTable('trades', {
    id: serial('id').primaryKey(),
    accountId: integer('account_id').references(() => tradingAccounts.id, { onDelete: 'cascade' }),
    userId: text('user_id').notNull(), // Redundancia útil para queries rápidos

    symbol: text('symbol').notNull(), // BTC/USDT
    side: tradeSideEnum('side').notNull(),

    amount: decimal('amount').notNull(),
    price: decimal('price').notNull(),

    // Para cerrar posiciones
    exitPrice: decimal('exit_price'),
    closedAt: timestamp('closed_at'),

    status: tradeStatusEnum('status').default('open'),

    pnl: decimal('pnl'), // Profit and Loss

    // Exchange ID (para evitar duplicados al sincronizar)
    exchangeOrderId: text('exchange_order_id'),

    createdAt: timestamp('created_at').defaultNow(),
});

// Relations
export const tradingAccountsRelations = relations(tradingAccounts, ({ many }) => ({
    trades: many(trades),
}));

export const tradesRelations = relations(trades, ({ one }) => ({
    account: one(tradingAccounts, {
        fields: [trades.accountId],
        references: [tradingAccounts.id],
    }),
}));
