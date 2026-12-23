import { CurrencyRevenue } from '@/types';
import { formatMoney } from '@/utils/revenueFormatters';
import React from 'react';

interface CurrencyAmountsProps {
  amounts: CurrencyRevenue[];
}

const CurrencyAmounts: React.FC<CurrencyAmountsProps> = ({ amounts }) => (
  <div className="text-2xl font-bold text-primary-green">
    {amounts.length === 0 && '$0.00'}
    {amounts.map(({ currency, revenue }) => (
      <div key={currency}>{formatMoney(revenue, currency)}</div>
    ))}
  </div>
);

export default CurrencyAmounts;
