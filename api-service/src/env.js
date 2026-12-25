/**
 * Environment loader. Imported first by index.js: ES module imports are
 * evaluated in order, so .env is loaded before commons reads process.env.
 */
import dotenv from 'dotenv';

dotenv.config({ path: '../.env', quiet: true });
