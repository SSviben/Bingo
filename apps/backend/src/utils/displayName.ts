import { getUserByDisplayName } from '../services/database.service';

export const generateUniqueDisplayName = async (
  firstName: string,
  lastName: string,
  email: string
): Promise<string> => {
  // Clean and format names
  const cleanFirstName = firstName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanLastName = lastName.toLowerCase().replace(/[^a-z0-9]/g, '');
  const emailPrefix = email.split('@')[0]?.toLowerCase().replace(/[^a-z0-9]/g, '') || '';

  const candidates = [
    `${cleanFirstName}${cleanLastName}`,
    `${cleanFirstName}.${cleanLastName}`,
    `${cleanFirstName}_${cleanLastName}`,
    `${emailPrefix}`,
    `${cleanFirstName}${cleanLastName}${Math.floor(Math.random() * 100)}`,
    `${cleanFirstName}${cleanLastName}${Math.floor(Math.random() * 1000)}`,
    `${emailPrefix}${Math.floor(Math.random() * 100)}`,
    `${emailPrefix}${Math.floor(Math.random() * 1000)}`,
  ];

  for (const candidate of candidates) {
    if (candidate.length >= 3) {
      const existingUser = await getUserByDisplayName(candidate);
      if (!existingUser) {
        return candidate;
      }
    }
  }

  const randomSuffix = Math.floor(Math.random() * 10000);
  return `user${randomSuffix}`;
};
