import { tradingAccounts, trades } from './schema';
import { InferSelectModel, InferInsertModel } from 'drizzle-orm';

// Inferred Types from Drizzle
export type TradingAccount = InferSelectModel<typeof tradingAccounts>;
export type NewTradingAccount = InferInsertModel<typeof tradingAccounts>;

export type Trade = InferSelectModel<typeof trades>;
export type NewTrade = InferInsertModel<typeof trades>;

// Custom Types
export type PortfolioBalance = {
    asset: string;
    free: number;
    used: number;
    total: number;
};
