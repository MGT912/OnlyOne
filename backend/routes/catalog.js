// backend/routes/catalog.js - AGGIORNATO PER STORE PRODUCTS
const express = require('express');
const router = express.Router();
const printfulService = require('../services/printfulService');
const printfulMapper = require('../utils/printfulMapper');
const cacheService = require('../services/cacheService');

/**
 * GET /api/catalog/search?q=query&limit=10
 * Ricerca prodotti store per query
 */
router.get('/search', async (req, res) => {
  try {
    const query = req.query.q;
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    
    console.log(`🔍 Store product search: "${query}", limit=${limit}`);
    
    // Validazione
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(400).json({
        error: 'Invalid search query',
        message: 'Query parameter "q" is required',
        timestamp: new Date().toISOString()
      });
    }

    const sanitizedQuery = query.trim().substring(0, 100);

    // Cerca nei prodotti store
    const searchResult = await printfulService.searchStoreProducts(sanitizedQuery, limit);
    
    // Mappa risultati
    const mappedProducts = searchResult.products.map(product => 
      printfulMapper.mapStoreProductToUnified(product)
    ).filter(Boolean);
    
    console.log(`✅ Search found: ${mappedProducts.length} products`);

    res.json({
      products: mappedProducts,
      search: {
        query: sanitizedQuery,
        strategy: 'store_products',
        totalMatches: searchResult.paging?.total || mappedProducts.length,
        resultsReturned: mappedProducts.length,
        fromCache: false
      },
      meta: {
        timestamp: new Date().toISOString(),
        source: 'printful_store',
        endpoint: 'store-search'
      }
    });
    
  } catch (error) {
    console.error('❌ Search error:', error);
    
    res.status(500).json({
      error: 'Search failed',
      message: error.message,
      query: req.query.q,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/catalog?page=1&limit=50
 * Lista prodotti store con paginazione
 */
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    
    console.log(`📦 Store products request - page: ${page}, limit: ${limit}`);
    
    // Fetch da Printful store
    const offset = (page - 1) * limit;
    const storeData = await printfulService.getStoreProducts({ 
      limit, 
      offset,
      status: 'synced' // Solo prodotti pubblicati
    });
    
    // Mappa prodotti
    const mappedProducts = storeData.products.map(product => 
      printfulMapper.mapStoreProductToUnified(product)
    ).filter(Boolean);
    
    const response = {
      products: mappedProducts,
      pagination: {
        currentPage: page,
        lastPage: Math.ceil((storeData.paging.total || 0) / limit),
        total: storeData.paging.total || 0,
        hasMore: (offset + mappedProducts.length) < (storeData.paging.total || 0)
      },
      meta: {
        timestamp: new Date().toISOString(),
        source: 'printful_store',
        count: mappedProducts.length
      }
    };
    
    console.log(`✅ Catalog response: ${mappedProducts.length} products`);
    res.json(response);
    
  } catch (error) {
    console.error('❌ Catalog error:', error);
    res.status(500).json({
      error: 'Failed to fetch catalog',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/catalog/:id
 * Dettaglio prodotto store con tutte le varianti
 */
router.get('/:id', async (req, res) => {
  try {
    const productId = req.params.id;
    console.log(`🔍 Fetching store product detail: ${productId}`);

    // Fetch dettaglio completo da Printful
    const storeProduct = await printfulService.getStoreProduct(productId);
    
    // Mappa a formato unificato
    const productDetail = printfulMapper.mapStoreProductDetailToUnified(storeProduct);

    if (!productDetail) {
      return res.status(404).json({
        error: 'Product not found',
        productId: productId,
        timestamp: new Date().toISOString()
      });
    }

    console.log(`✅ Product detail: ${productDetail.title}`);
    console.log(`   Variants: ${productDetail.variants.length}`);
    console.log(`   Colors: ${productDetail.availableColors.length}`);
    console.log(`   Sizes: ${productDetail.availableSizes.length}`);
    
    res.json({
      product: productDetail,
      meta: {
        timestamp: new Date().toISOString(),
        source: 'printful_store'
      }
    });
    
  } catch (error) {
    console.error(`❌ Product detail error (${req.params.id}):`, error);
    
    if (error.message.includes('404') || error.response?.status === 404) {
      res.status(404).json({
        error: 'Product not found',
        productId: req.params.id,
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(500).json({
        error: 'Failed to fetch product detail',
        message: error.message,
        productId: req.params.id,
        timestamp: new Date().toISOString()
      });
    }
  }
});

/**
 * GET /api/catalog/cache/stats
 * Statistiche cache (mantenuto per compatibilità)
 */
router.get('/cache/stats', (req, res) => {
  const stats = cacheService.getStats();
  
  res.json({
    cache: stats,
    status: 'OK',
    timestamp: new Date().toISOString()
  });
});

/**
 * POST /api/catalog/cache/warmup
 * Warm-up cache (opzionale per store products)
 */
router.post('/cache/warmup', async (req, res) => {
  try {
    console.log('🔥 Manual cache warmup requested');
    
    // Carica primi prodotti in cache
    const storeData = await printfulService.getStoreProducts({ limit: 100 });
    const mappedProducts = storeData.products.map(p => 
      printfulMapper.mapStoreProductToUnified(p)
    ).filter(Boolean);
    
    // Opzionale: salva in cache
    // cacheService.set('store_products', mappedProducts);
    
    res.json({
      message: 'Cache warmup completed',
      productsLoaded: mappedProducts.length,
      status: 'success',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('❌ Warmup error:', error);
    res.status(500).json({
      error: 'Warmup failed',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * DELETE /api/catalog/cache
 * Pulisci cache
 */
router.delete('/cache', (req, res) => {
  cacheService.clear();
  
  res.json({
    message: 'Cache cleared successfully',
    status: 'cleared',
    timestamp: new Date().toISOString()
  });
});

/**
 * GET /api/catalog/health
 * Health check con info Printful
 */
router.get('/health', async (req, res) => {
  try {
    const health = await printfulService.healthCheck();
    const cacheStats = cacheService.getStats();
    const rateLimit = printfulService.getRateLimitStats();
    
    if (health.connected) {
      res.json({
        status: 'OK',
        printful: health,
        cache: cacheStats,
        rateLimit: rateLimit,
        message: 'Service healthy'
      });
    } else {
      res.status(503).json({
        status: 'ERROR',
        printful: health,
        cache: cacheStats,
        message: 'Printful connection failed'
      });
    }
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      error: error.message,
      message: 'Health check failed'
    });
  }
});

module.exports = router;