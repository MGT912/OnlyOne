// backend/config/printful.js
/**
 * Configurazione Printful API
 * Centralizza tutte le configurazioni relative a Printful
 */

module.exports = {
  // API Configuration
  baseURL: process.env.PRINTFUL_BASE_URL || 'https://api.printful.com',
  apiToken: process.env.PRINTFUL_API_TOKEN,
  storeId: process.env.PRINTFUL_STORE_ID,
  
  // Rate Limiting
  rateLimit: {
    maxRequests: 120,      // max requests per window
    windowMs: 60000,       // 1 minute in milliseconds
    warningThreshold: 100  // warn when reaching this
  },
  
  // Request Configuration
  request: {
    timeout: 30000,        // 30 seconds
    retries: 3,            // retry failed requests
    retryDelay: 1000       // 1 second between retries
  },
  
  // Cache Configuration
  cache: {
    catalogTTL: 3600,      // 1 hour in seconds
    productTTL: 1800,      // 30 minutes
    variantTTL: 1800,      // 30 minutes
    shippingTTL: 1800      // 30 minutes
  },
  
  // Webhook Configuration
  webhook: {
    secret: process.env.PRINTFUL_WEBHOOK_SECRET,
    events: [
      'package_shipped',
      'package_returned',
      'order_failed',
      'order_canceled',
      'product_synced'
    ]
  },
  
  // Product Configuration
  products: {
    defaultLimit: 50,      // default products per page
    maxLimit: 100,         // max products per request
    searchLimit: 20        // default search results
  },
  
  // Order Configuration
  orders: {
    confirmBeforeCreate: true,
    autoRetry: true,
    maxRetries: 3
  },
  
  // Feature Flags
  features: {
    cacheEnabled: true,
    rateLimitEnabled: true,
    webhooksEnabled: true,
    mockupGenerator: false  // future feature
  },
  
  // Validation
  validate() {
    const errors = [];
    
    if (!this.apiToken) {
      errors.push('PRINTFUL_API_TOKEN is required');
    }
    
    if (!this.storeId) {
      errors.push('PRINTFUL_STORE_ID is required');
    }
    
    if (this.features.webhooksEnabled && !this.webhook.secret) {
      errors.push('PRINTFUL_WEBHOOK_SECRET is required when webhooks are enabled');
    }
    
    if (errors.length > 0) {
      throw new Error(`Printful configuration errors:\n${errors.join('\n')}`);
    }
    
    return true;
  }
};