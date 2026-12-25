/**
 * Environment loader - loads .env and starts the application
 *
 * The bot is imported dynamically so that .env is loaded before any module
 * reads process.env (static imports would be evaluated first).
 */
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

await import('./src/index.js');
