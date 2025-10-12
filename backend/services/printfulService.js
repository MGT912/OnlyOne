// backend/services/printfulService.js - AGGIORNATO PER STORE PRODUCTS
const axios = require('axios');

class PrintfulService {
  constructor() {
    this.baseURL = process.env.PRINTFUL_BASE_URL || 'https://api.printful.com';
    this.token = process.env.PRINTFUL_API_TOKEN;
    this.storeId = process.env.PRINTFUL_STORE_ID;
    
    if (!this.token) {
      throw new Error('PRINTFUL_API_TOKEN is required');
    }
    
    if (!this.storeId) {
      throw new Error('PRINTFUL_STORE_ID is required');
    }

    // Configura axios con defaults
    this.client = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.token}`,
        'X-PF-Store-Id': this.storeId,
        'Content-Type': 'application/json'
      },
      timeout: 30000
    });

    // Rate limiting
    this.requestCount = 0;
    this.windowStart = Date.now();
    this.MAX_REQUESTS_PER_MINUTE = 120;

    // Interceptors
    this.client.interceptors.request.use(
      (config) => {
        this.checkRateLimit();
        console.log(`📤 Printful API: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        console.error('📤❌ Request Error:', error);
        return Promise.reject(error);
      }
    );

    this.client.interceptors.response.use(
      (response) => {
        console.log(`📥 Printful API: ${response.status} ${response.config.url}`);
        // Printful risponde con {code: 200, result: {...}}
        // Estraiamo automaticamente result
        if (response.data && response.data.result !== undefined) {
          response.data = response.data.result;
        }
        return response;
      },
      (error) => {
        if (error.response?.status === 429) {
          console.warn('⚠️ Rate limit hit');
        }
        console.error(`📥❌ Response Error: ${error.response?.status} ${error.config?.url}`);
        return Promise.reject(error);
      }
    );

    console.log('✅ PrintfulService initialized (STORE MODE)');
    console.log(`   Store ID: ${this.storeId}`);
    console.log(`   Base URL: ${this.baseURL}`);
  }

  // Rate limiting check
  checkRateLimit() {
    const now = Date.now();
    const elapsed = now - this.windowStart;

    if (elapsed >= 60000) {
      this.requestCount = 0;
      this.windowStart = now;
    }

    this.requestCount++;

    if (this.requestCount > this.MAX_REQUESTS_PER_MINUTE) {
      console.warn(`⚠️ Rate limit approaching: ${this.requestCount}/${this.MAX_REQUESTS_PER_MINUTE}`);
    }
  }

  // Health check
  async healthCheck() {
    try {
      const response = await this.client.get('/stores');
      const stores = response.data;
      
      const currentStore = stores.find(s => s.id.toString() === this.storeId);
      
      return {
        connected: true,
        storeFound: !!currentStore,
        storeId: this.storeId,
        storeName: currentStore?.name || 'Store not found',
        storeType: currentStore?.type || 'unknown',
        totalStores: stores.length
      };
    } catch (error) {
      return {
        connected: false,
        error: error.message,
        status: error.response?.status
      };
    }
  }

  // ========================================
  // 🆕 STORE PRODUCTS METHODS
  // ========================================

  /**
   * Lista prodotti dello store (con grafiche custom)
   * Questo sostituisce getProducts() che era per catalog
   */
  async getStoreProducts(options = {}) {
    try {
      const {
        limit = 100,
        offset = 0,
        search = null,
        status = null // draft, synced, ignored
      } = options;

      const params = {
        limit: Math.min(limit, 100),
        offset
      };

      if (search) {
        params.search = search;
      }

      if (status) {
        params.status = status;
      }

      console.log('📦 Fetching store products:', params);

      const response = await this.client.get('/store/products', { params });
      const data = response.data;

      // Formato risposta Printful store products
      return {
        products: Array.isArray(data) ? data : (data.result || []),
        paging: data.paging || {
          total: Array.isArray(data) ? data.length : 0,
          limit,
          offset
        }
      };

    } catch (error) {
      console.error('❌ Error fetching store products:', error.message);
      throw error;
    }
  }

  /**
   * Dettaglio singolo prodotto store con tutte le varianti
   */
  async getStoreProduct(productId) {
    try {
      console.log(`🔍 Fetching store product detail: ${productId}`);
      
      const response = await this.client.get(`/store/products/${productId}`);
      const data = response.data;

      // Printful store product ha struttura:
      // {
      //   sync_product: {...},
      //   sync_variants: [...]
      // }

      return data;

    } catch (error) {
      console.error(`❌ Error fetching store product ${productId}:`, error.message);
      throw error;
    }
  }

  /**
   * Cerca prodotti store per query
   * Questo è il metodo principale per la ricerca
   */
  async searchStoreProducts(query, limit = 20) {
    try {
      if (!query || typeof query !== 'string') {
        throw new Error('Query parameter is required');
      }

      console.log(`🔍 Searching store products: "${query}"`);

      const result = await this.getStoreProducts({
        search: query,
        limit: Math.min(limit, 100),
        status: 'synced' // Solo prodotti pubblicati
      });

      console.log(`✅ Search found ${result.products.length} products`);

      return result;

    } catch (error) {
      console.error('❌ Search error:', error.message);
      throw error;
    }
  }

  // ========================================
  // 🔄 LEGACY COMPATIBILITY (opzionale)
  // ========================================

  /**
   * Alias per compatibilità con vecchio codice
   * Usa store products invece di catalog
   */
  async getProducts(page = 1, limit = 50) {
    const offset = (page - 1) * limit;
    return await this.getStoreProducts({ limit, offset });
  }

  /**
   * Alias per compatibilità
   */
  async getProduct(productId) {
    return await this.getStoreProduct(productId);
  }

  /**
   * Alias per compatibilità
   */
  async searchProducts(query, limit = 20) {
    return await this.searchStoreProducts(query, limit);
  }

  // ========================================
  // 📊 CATALOG METHODS (manteniamo per future uso)
  // ========================================

  /**
   * Get catalog products (prodotti blank Printful)
   * Usato solo se serve catalogo generico
   */
  async getCatalogProducts(categoryId = null) {
    try {
      const params = categoryId ? { category_id: categoryId } : {};
      
      const response = await this.client.get('/products', { params });
      return response.data;

    } catch (error) {
      console.error('❌ Error fetching catalog:', error.message);
      throw error;
    }
  }

  /**
   * Get catalog product detail
   */
  async getCatalogProduct(productId) {
    try {
      const response = await this.client.get(`/products/${productId}`);
      return response.data;
    } catch (error) {
      console.error(`❌ Error fetching catalog product ${productId}:`, error.message);
      throw error;
    }
  }

  // ========================================
  // 📦 ORDERS (mantenuti dal vecchio codice)
  // ========================================

  async createOrder(orderData) {
    try {
      const response = await this.client.post('/orders', orderData);
      return response.data;
    } catch (error) {
      console.error('❌ Error creating order:', error.message);
      throw error;
    }
  }

  async getOrder(orderId) {
    try {
      const response = await this.client.get(`/orders/${orderId}`);
      return response.data;
    } catch (error) {
      console.error(`❌ Error fetching order ${orderId}:`, error.message);
      throw error;
    }
  }

  async estimateShipping(recipient, items) {
    try {
      const response = await this.client.post('/shipping/rates', {
        recipient,
        items
      });
      return response.data;
    } catch (error) {
      console.error('❌ Error estimating shipping:', error.message);
      throw error;
    }
  }

  // ========================================
  // 📊 STATS & UTILITIES
  // ========================================

  getRateLimitStats() {
    const now = Date.now();
    const elapsed = now - this.windowStart;
    const remaining = this.MAX_REQUESTS_PER_MINUTE - this.requestCount;

    return {
      current: this.requestCount,
      max: this.MAX_REQUESTS_PER_MINUTE,
      remaining: Math.max(0, remaining),
      windowElapsed: elapsed,
      windowRemaining: Math.max(0, 60000 - elapsed)
    };
  }
}

// Export singleton
const printfulService = new PrintfulService();
module.exports = printfulService;