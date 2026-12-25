/**
 * Express middleware collection
 */
import errorHandler from './errorHandler.js';
import apiKeyAuth from './apiKeyAuth.js';
import requestLogger from './requestLogger.js';

export { errorHandler, apiKeyAuth, requestLogger };

export default { errorHandler, apiKeyAuth, requestLogger };