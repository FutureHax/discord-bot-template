/**
 * Environment loader - loads .env and starts the application
 */
require('dotenv').config({ quiet: true });
require('./src/index.js');