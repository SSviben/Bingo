import { Op, Sequelize, WhereOptions } from 'sequelize';
import { REVENUE_PAYMENT_TYPES } from '../../constants/payment';
import { Payment } from '../../database/models';

export interface CurrencyRevenue {
  currency: string;
  revenue: number;
}

const CURRENCY = Sequelize.fn('UPPER', Sequelize.col('currency'));
const REVENUE = Sequelize.fn('SUM', Sequelize.col('amount'));

const REVENUE_ROWS = {
  status: 'succeeded',
  type: { [Op.in]: REVENUE_PAYMENT_TYPES },
};

const sumByCurrency = async (
  extraWhere: WhereOptions = {}
): Promise<CurrencyRevenue[]> => {
  const rows = (await Payment.findAll({
    attributes: [
      [CURRENCY, 'currency'],
      [REVENUE, 'revenue'],
    ],
    where: { ...REVENUE_ROWS, ...extraWhere },
    group: [CURRENCY],
    order: [[CURRENCY, 'ASC']],
    raw: true,
  })) as unknown as { currency: string; revenue: string | null }[];

  return rows.map(({ currency, revenue }) => ({
    currency,
    revenue: Number(revenue) || 0,
  }));
};

const sumByPeriod = async (unit: 'day' | 'week' | 'month') => {
  const period = Sequelize.fn('DATE_TRUNC', unit, Sequelize.col('created_at'));
  const day = Sequelize.fn('DATE', period);

  const rows = (await Payment.findAll({
    attributes: [
      [day, 'period'],
      [CURRENCY, 'currency'],
      [REVENUE, 'revenue'],
    ],
    where: REVENUE_ROWS,
    group: [day, CURRENCY] as never,
    order: [[day, 'ASC']],
    raw: true,
  })) as unknown as {
    period: string | null;
    currency: string;
    revenue: string | null;
  }[];

  return rows
    .filter(row => row.period && row.revenue)
    .map(row => ({
      period: new Date(row.period || 0).toISOString().slice(0, 10),
      currency: row.currency,
      revenue: Number(row.revenue) || 0,
    }));
};

export const getTotalRevenue = async () => sumByCurrency();

export const getRevenueByDateRange = async (startDate: Date, endDate: Date) =>
  sumByCurrency({ created_at: { [Op.between]: [startDate, endDate] } });

export const getDailyRevenue = async () =>
  (await sumByPeriod('day')).map(({ period, ...rest }) => ({
    date: period,
    ...rest,
  }));

export const getWeeklyRevenue = async () =>
  (await sumByPeriod('week')).map(({ period, ...rest }) => ({
    week: period,
    ...rest,
  }));

export const getMonthlyRevenue = async () =>
  (await sumByPeriod('month')).map(({ period, ...rest }) => ({
    month: period,
    ...rest,
  }));
