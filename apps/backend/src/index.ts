import compression from 'compression';
import cors from 'cors';
import express, { RequestHandler } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config';
import { setupDatabase } from './database';
import { startJobScheduler } from './jobs';
import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFoundHandler';
import { rateLimiter } from './middleware/rateLimiter';
import routes from './routes';

const app = express();
const port = env.port;

// Security middleware
app.use(helmet());
app.use(cors());
app.options('*', cors());

// Request parsing middleware
app.use(compression() as unknown as RequestHandler);

// Stripe signs the raw bytes, so this route must see them before express.json
// consumes the stream. express.raw marks the body as parsed, so the JSON parser
// below skips it.
app.use('/api/payment/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
app.use(morgan('combined'));

// Rate limiting
app.set('trust proxy', 1);
app.use(rateLimiter);

// Setup routes
app.use('/api', routes);

// Error handling middleware
app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    await setupDatabase();

    app.listen(port, '0.0.0.0', () => {
      console.log(
        `Server running on port ${port} in ${env.nodeEnv} mode`
      );
      startJobScheduler();
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

process.on('unhandledRejection', reason => {
  console.error('Unhandled promise rejection:', reason);
});

startServer();

export default app;
