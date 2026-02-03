import { getTradingAccounts } from '@/src/modules/trading/actions';
import { TradingDashboard } from '@/src/modules/trading/components/trading-dashboard';

export default async function Page() {
    const accounts = await getTradingAccounts();

    return <TradingDashboard accounts={accounts} />;
}
