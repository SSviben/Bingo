export interface RankedItem {
  user_id?: string;
  [key: string]: any;
}

export const buildTopRanking = (
  ranking: RankedItem[],
  user_id: string,
  topCount: number = 3
): RankedItem[] => {
  const topItems = ranking.slice(0, topCount);
  const isUserInTop = topItems.some(item => item.user_id === user_id);

  const result = [...topItems];

  if (!isUserInTop) {
    const userItem = ranking.find(item => item.user_id === user_id);
    if (userItem) {
      result.push(userItem);
    }
  }

  return result;
};
