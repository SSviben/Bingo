import { Op, Order } from 'sequelize';
import { User } from '../../database/models';
import { PRIVATE_USER_FIELDS } from '../../database/models/User';
import { Role, UserAttributes, UserCreationAttributes } from '../../interfaces';

export interface GetUsersQueryParams {
  sort?: string;
  desc?: boolean;
  pageNumber?: number;
  pageSize?: number;
  search?: string;
  role?: Role;
}

export interface GetUsersResult {
  users: UserAttributes[];
  total: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
}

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
    search,
    role,
  } = params || {};

  const validSortFields = [
    'email',
    'role',
    'country',
    'display_name',
    'timezone',
    'activated',
  ];
  const sortField = validSortFields.includes(sort) ? sort : 'created_at';
  const order: Order = [[sortField, desc ? 'DESC' : 'ASC']];

  const page = Math.max(1, pageNumber);
  const limit = Math.max(1, Math.min(100, pageSize));
  const offset = (page - 1) * limit;

  const findOptions: {
    where?: {
      [Op.or]: Array<{
        email?: { [Op.iLike]: string };
        first_name?: { [Op.iLike]: string };
        last_name?: { [Op.iLike]: string };
        display_name?: { [Op.iLike]: string };
      }>;
    };
    order: Order;
    limit: number;
    offset: number;
    raw: boolean;
    nest: boolean;
  } = {
    order,
    limit,
    offset,
    raw: true,
    nest: true,
  };

  if (search && search.trim()) {
    const searchPattern = `%${search.trim()}%`;
    findOptions.where = {
      [Op.or]: [
        { email: { [Op.iLike]: searchPattern } },
        { first_name: { [Op.iLike]: searchPattern } },
        { last_name: { [Op.iLike]: searchPattern } },
        { display_name: { [Op.iLike]: searchPattern } },
      ],
    };
  }

  const { count, rows } = await User.findAndCountAll({
    ...findOptions,
    where: { ...findOptions.where, ...(role && { role }) },
    attributes: { exclude: PRIVATE_USER_FIELDS },
  } as never);

  const totalPages = Math.ceil(count / limit);

  return {
    users: rows as UserAttributes[],
    total: count,
    pageNumber: page,
    pageSize: limit,
    totalPages,
  };
};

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

export const deleteUser = async (id: string) => {
  const deletedUser = await User.destroy({ where: { id } });

  return deletedUser;
};
