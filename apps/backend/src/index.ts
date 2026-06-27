import compression from 'compression';
import cors from 'cors';
import dotenv from 'dotenv';
import express, { RequestHandler } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { setupDatabase } from './database';
import { startJobScheduler } from './jobs';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFoundHandler';
import { rateLimiter } from './middleware/rateLimiter';
import routes from './routes';

dotenv.config();

const app = express();
const port = process.env['PORT'] || 3000;

// Security middleware
app.use(helmet());
app.use(cors());
app.options('*', cors());

// Request parsing middleware
app.use(compression() as unknown as RequestHandler);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
app.use(morgan('combined'));

// Rate limiting
app.use(rateLimiter);

// Setup routes
app.use('/api', routes);

// Error handling middleware
app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    await setupDatabase();

    app.listen(Number(port), '0.0.0.0', () => {
      console.log(
        `Server running on port ${port} in ${process.env['NODE_ENV']} mode`
      );
      startJobScheduler();
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

// Your Firebase project configuration
const firebaseConfig = {
  apiKey: 'AIzaSyAkYgHZhm4X7fCu5X-CanULffK8evPvGW0',
  authDomain: 'my-project-1513518480392.firebaseapp.com',
  databaseURL: 'https://my-project-1513518480392.firebaseio.com',
  projectId: 'my-project-1513518480392',
  storageBucket: 'my-project-1513518480392.firebasestorage.app',
  messagingSenderId: '436979126012',
  appId: '1:436979126012:web:642b2ecd70d18580d61179',
};

const firebaseApp = initializeApp(firebaseConfig);
export const firebaseDb = getFirestore(firebaseApp);

export default app;
