import dotenv from 'dotenv';
import { Sequelize } from 'sequelize';
// @ts-expect-error config.js has no type declarations
import config from './config.js';

dotenv.config();

const env = process.env['NODE_ENV'] || 'development';
const dbConfig = config[env as keyof typeof config];

const databaseUrl = process.env[dbConfig.use_env_variable];
if (!databaseUrl) {
  throw new Error(
    `Database URL not found for environment: ${env}. Please set ${dbConfig.use_env_variable} environment variable.`
  );
}

const sequelize = new Sequelize(databaseUrl, {
  dialect: dbConfig.dialect,
  ...(dbConfig.dialectOptions && { dialectOptions: dbConfig.dialectOptions }),
  logging: false,
});

export async function setupDatabase(): Promise<void> {
  try {
    await sequelize.authenticate();
    console.log('Database connection established successfully.');

    if (env === 'development') {
      // await sequelize.sync({ alter: true });
      console.log('Database synchronized.');
    }
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    throw error;
  }
}

export { sequelize };
