import { Sequelize } from 'sequelize';
import { env } from '../config';

const isDev = env.nodeEnv === 'development';

if (!env.databaseUrl) {
  throw new Error(
    `DATABASE_URL is not set (NODE_ENV=${env.nodeEnv}). Please set the DATABASE_URL environment variable.`
  );
}

const sequelize = new Sequelize(env.databaseUrl, {
  dialect: 'postgres',
  ...(!isDev && {
    dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
  }),
  logging: false,
});

export async function setupDatabase(): Promise<void> {
  try {
    await sequelize.authenticate();
    console.log('Database connection established successfully.');
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    throw error;
  }
}

export { sequelize };
