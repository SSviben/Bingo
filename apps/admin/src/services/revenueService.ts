import { apiRequest } from '@/lib/apiClient';
import {
  TotalRevenue,
  DailyRevenue,
  WeeklyRevenue,
  MonthlyRevenue,
  DateRangeRevenue,
} from '@/types';

class RevenueService {
  async getTotalRevenue(): Promise<TotalRevenue> {
    return apiRequest<TotalRevenue>('/api/payment/revenue/total');
  }

  async getDailyRevenue(): Promise<{ dailyRevenue: DailyRevenue[] }> {
    return apiRequest<{ dailyRevenue: DailyRevenue[] }>(
      '/api/payment/revenue/daily'
    );
  }

  async getWeeklyRevenue(): Promise<{ weeklyRevenue: WeeklyRevenue[] }> {
    return apiRequest<{ weeklyRevenue: WeeklyRevenue[] }>(
      '/api/payment/revenue/weekly'
    );
  }

  async getMonthlyRevenue(): Promise<{ monthlyRevenue: MonthlyRevenue[] }> {
    return apiRequest<{ monthlyRevenue: MonthlyRevenue[] }>(
      '/api/payment/revenue/monthly'
    );
  }

  async getRevenueByDateRange(
    startDate: string,
    endDate: string
  ): Promise<DateRangeRevenue> {
    const params = new URLSearchParams({
      startDate,
      endDate,
    });
    return apiRequest<DateRangeRevenue>(
      `/api/payment/revenue/range?${params.toString()}`
    );
  }
}

export const revenueService = new RevenueService();

