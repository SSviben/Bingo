import {
  GetUsersParams,
  UserFilterParams,
  userService,
} from '@/services/userService';
import { useUserStore } from '@/stores/userStore';
import { User } from '@/types';
import { downloadCsv } from '@/utils/csv';

const currentFilters = (): UserFilterParams => {
  const { searchTerm, consentFilter } = useUserStore.getState();
  return {
    ...(searchTerm && { search: searchTerm }),
    ...(consentFilter !== null && { marketing_consent: consentFilter }),
  };
};

export const useUsers = () => {
  const {
    users,
    currentPage,
    pageSize,
    searchTerm,
    sortColumn,
    sortDesc,
    consentFilter,
    total,
    totalPages,
    isLoading,
    error,
    setConsentFilter,
    setUsers,
    setPagination,
    addUser,
    removeUser,
    setCurrentPage,
    setPageSize,
    setSearchTerm,
    setSort,
    setLoading,
    setError,
  } = useUserStore();

  const fetchUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const state = useUserStore.getState();
      const params: GetUsersParams = {
        ...currentFilters(),
        pageNumber: state.currentPage,
        pageSize: state.pageSize,
      };

      if (state.sortColumn) {
        params.sort = state.sortColumn;
        params.desc = state.sortDesc;
      }

      const response = await userService.getUsers(params);
      setUsers(response.users);
      setPagination(response.pagination);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to fetch users';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const downloadEmailList = async () => {
    try {
      setError(null);
      const rows = await userService.getEmailList(currentFilters());
      downloadCsv(`healthbingo-emails-${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Email', 'First name', 'Last name', 'Marketing consent', 'Consent updated', 'Email verified'],
        ...rows.map(row => [
          row.email,
          row.first_name ?? '',
          row.last_name ?? '',
          row.marketing_consent ? 'Yes' : 'No',
          row.marketing_consent_at ?? '',
          row.activated ? 'Yes' : 'No',
        ]),
      ]);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Failed to download email list'
      );
    }
  };

  const createAdmin = async (userData: Partial<User>) => {
    try {
      setLoading(true);
      setError(null);
      const newUser = await userService.createAdmin(userData);
      addUser(newUser);
      return newUser;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to create user';
      setError(errorMessage);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const optOutOfMarketing = async (id: string) => {
    try {
      setError(null);
      await userService.optOutOfMarketing(id);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : 'Failed to opt the user out'
      );
    }
    await fetchUsers();
  };

  const deleteUser = async (id: string) => {
    try {
      setLoading(true);
      setError(null);
      await userService.deleteUser(id);
      removeUser(id);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to delete user';
      setError(errorMessage);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  return {
    users,
    currentPage,
    pageSize,
    searchTerm,
    sortColumn,
    sortDesc,
    consentFilter,
    total,
    totalPages,
    isLoading,
    error,
    fetchUsers,
    downloadEmailList,
    setConsentFilter,
    createAdmin,
    optOutOfMarketing,
    deleteUser,
    setCurrentPage,
    setPageSize,
    setSearchTerm,
    setSort,
  };
};
