import { Op, Order } from 'sequelize';
import { User } from '../../database/models';
import { Role, UserAttributes, UserCreationAttributes } from '../../interfaces';

export interface UserFilterParams {
  search?: string;
  role?: Role;
  marketing_consent?: boolean;
}

export interface GetUsersQueryParams extends UserFilterParams {
  sort?: string;
  desc?: boolean;
  pageNumber?: number;
  pageSize?: number;
}

export interface GetUsersResult {
  users: UserAttributes[];
  total: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

const ADMIN_HIDDEN_USER_FIELDS = ['password', 'fcm_token'];

const EMAIL_LIST_FIELDS = [
  'email',
  'first_name',
  'last_name',
  'activated',
  'marketing_consent',
  'marketing_consent_at',
];

const buildUserWhere = ({ search, role, marketing_consent }: UserFilterParams) => {
  const pattern = search?.trim() ? `%${search.trim()}%` : null;
  return {
    ...(pattern && {
      [Op.or]: [
        { email: { [Op.iLike]: pattern } },
        { first_name: { [Op.iLike]: pattern } },
        { last_name: { [Op.iLike]: pattern } },
        { display_name: { [Op.iLike]: pattern } },
      ],
    }),
    ...(role && { role }),
    ...(marketing_consent !== undefined && { marketing_consent }),
  };
};

export const getUserById = async (id: string) => {
  const user = await User.findByPk(id, { raw: true, nest: true });

  if (!user) {
    return null;
  }

  return user;
};

export const getUserByEmailAndRole = async (email: string, role: Role) => {
  const user = await User.findOne<User>({
    where: { email, role },
    raw: true,
    nest: true,
  });

  if (!user) {
    return null;
  }

  return user;
};

export const getUserByDisplayName = async (displayName: string) => {
  const user = await User.findOne({
    where: { display_name: displayName },
    raw: true,
    nest: true,
  });

  if (!user) {
    return null;
  }

  return user;
};

export const getUsers = async (params?: GetUsersQueryParams): Promise<GetUsersResult> => {
  const {
    sort = 'created_at',
    desc = true,
    pageNumber = 1,
    pageSize = 10,
    ...filters
  } = params || {};

  const validSortFields = [
    'email',
    'role',
    'country',
    'display_name',
    'timezone',
    'activated',
    'marketing_consent',
  ];
  const sortField = validSortFields.includes(sort) ? sort : 'created_at';
  const order: Order = [[sortField, desc ? 'DESC' : 'ASC']];

  const page = Math.max(1, pageNumber);
  const limit = Math.max(1, Math.min(100, pageSize));

  const { count, rows } = await User.findAndCountAll({
    where: buildUserWhere(filters),
    order,
    limit,
    offset: (page - 1) * limit,
    raw: true,
    nest: true,
    attributes: { exclude: ADMIN_HIDDEN_USER_FIELDS },
  } as never);

  return {
    users: rows as UserAttributes[],
    total: count,
    pageNumber: page,
    pageSize: limit,
    totalPages: Math.ceil(count / limit),
  };
};

export const getUserEmailList = async (filters: UserFilterParams) =>
  User.findAll({
    where: buildUserWhere(filters),
    attributes: EMAIL_LIST_FIELDS,
    order: [['email', 'ASC']],
    raw: true,
  } as never);

export const createUser = async (user: UserCreationAttributes) => {
  const newUser = await User.create(user, { raw: true, nest: true });
  return newUser.dataValues;
};

export const findOrCreateUser = async (
  email: string,
  role: Role,
  defaults: UserCreationAttributes
) => {
  const [user, created] = await User.findOrCreate({
    where: { email, role },
    defaults,
  });

  return { user, created: created };
};

export const updateUser = async (id: string, user: Partial<UserAttributes>) => {
  const [affectedCount] = await User.update(user, { where: { id } });

  if (affectedCount === 0) {
    return null;
  }

  const updatedUser = await User.findByPk<User>(id, {
    attributes: { exclude: ['password'] },
  });

  return updatedUser?.dataValues;
};

export const withdrawMarketingConsent = async (id: string) => {
  const withdrawnAt = new Date();
  const [affectedCount] = await User.update(
    { marketing_consent: false, marketing_consent_at: withdrawnAt },
    { where: { id, marketing_consent: true } }
  );

  return affectedCount > 0 ? withdrawnAt : null;
};

export const deleteUser = async (id: string) => {
  const deletedUser = await User.destroy({ where: { id } });

  return deletedUser;
};
