import { pricingTierService } from '@/services/pricingTierService';
import {
  CreateGrantRequest,
  GrantStatus,
  PricingTierGrant,
  UpdateGrantRequest,
} from '@/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

const GRANTS_KEY = ['pricing-tier-grants'];

export const grantStatus = (
  grant: PricingTierGrant,
  now: Date = new Date()
): GrantStatus => {
  if (new Date(grant.starts_at) > now) return 'scheduled';
  if (grant.ends_at && new Date(grant.ends_at) <= now) return 'ended';
  return 'active';
};

export const usePricingTiers = () => {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: GRANTS_KEY });

  const grantsQuery = useQuery({
    queryKey: GRANTS_KEY,
    queryFn: () => pricingTierService.getGrants(),
  });

  const createGrant = useMutation({
    mutationFn: (grant: CreateGrantRequest) =>
      pricingTierService.createGrant(grant),
    onSuccess: refresh,
  });

  const updateGrant = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: UpdateGrantRequest }) =>
      pricingTierService.updateGrant(id, changes),
    onSuccess: refresh,
  });

  const deleteGrant = useMutation({
    mutationFn: (id: string) => pricingTierService.deleteGrant(id),
    onSuccess: refresh,
  });

  const failure =
    grantsQuery.error ||
    createGrant.error ||
    updateGrant.error ||
    deleteGrant.error;

  return {
    grants: grantsQuery.data ?? [],
    isLoading: grantsQuery.isLoading,
    isSaving: createGrant.isPending || updateGrant.isPending,
    error: failure instanceof Error ? failure.message : null,
    createGrant: createGrant.mutateAsync,
    updateGrant: updateGrant.mutateAsync,
    deleteGrant: deleteGrant.mutateAsync,
  };
};
